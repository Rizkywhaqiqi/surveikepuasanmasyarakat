use serde_json::{json, Value};
use std::collections::HashSet;

const LEGACY: &str = include_str!("../fixtures/legacy-config.json");

pub(crate) fn valid_questions(questions: &Value) -> bool {
    let Some(items) = questions.as_array() else { return false; };
    let mut codes = HashSet::new();
    !items.is_empty() && items.len() <= 100 && items.iter().all(|q| {
        let code = q["code"].as_str().unwrap_or("");
        let text = q["text"].as_str().unwrap_or("");
        let group = q["group"].as_str().unwrap_or("");
        !code.is_empty() && code.len() <= 64
            && code.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
            && codes.insert(code) && !text.is_empty() && text.encode_utf16().count() <= 1000
            && !group.is_empty() && group.encode_utf16().count() <= 150
            && matches!(q["type"].as_str(), Some("rating4" | "rating10" | "text"))
    })
}

pub fn decode_config(response: &Value) -> Option<(u32, Value, Value)> {
    let rows = response.get("rows")?.as_array()?;
    if rows.len() != 1 { return None; }
    let row = rows[0].as_array()?;
    if row.len() != 3 { return None; }
    let version: u32 = row[0].as_str()?.parse().ok()?;
    if version == 0 {
        let legacy: Value = serde_json::from_str(LEGACY).ok()?;
        return Some((0,legacy["questions"].clone(),legacy["biodata"].clone()));
    }
    let questions: Value = serde_json::from_str(row[1].as_str()?).ok()?;
    let biodata: Value = if row[2].is_null() { serde_json::from_str::<Value>(LEGACY).ok()?["biodata"].clone() }
        else { serde_json::from_str(row[2].as_str()?).ok()? };
    // Validate modern field definitions before exposing the config.
    // Do not silently substitute the old survey or publish an unchecked form.
    if !valid_questions(&questions) || !crate::modern_submission::validate_fields(&biodata) { return None; }
    Some((version, questions, biodata))
}

pub fn response_body(version:u32, questions:Value, biodata:Value, token:String) -> Value {
    json!({"version":version,"questions":questions,"biodata":biodata,"token":token})
}


// Cache only the validated, token-free serialization of an exact database row.
// Every request still reads the current activation from Neon. No TTL, no stale
// activation, no shared response/token and no credential or respondent caching.
thread_local! {
    static PUBLIC_CONFIG: std::cell::RefCell<Option<(Value, u32, String)>> = const { std::cell::RefCell::new(None) };
}
pub fn public_config_prefix(response: &Value) -> Option<(u32, String)> {
    let rows = response.get("rows")?.as_array()?;
    if rows.len() != 1 { return None; }
    let row = &rows[0];
    let cacheable = row.as_array()?.iter().map(|v|v.as_str().map_or(0,str::len)).sum::<usize>() <= 65536;
    if cacheable {
        if let Some(hit) = PUBLIC_CONFIG.with(|cache| {
            cache.borrow().as_ref().filter(|(cached,_,_)|cached==row).map(|(_,version,prefix)|(*version,prefix.clone()))
        }) { return Some(hit); }
    }
    let (version, questions, biodata) = decode_config(response)?;
    let mut prefix = json!({"version":version,"questions":questions,"biodata":biodata}).to_string();
    if prefix.pop() != Some('}') { return None; }
    if cacheable {
        PUBLIC_CONFIG.with(|cache| *cache.borrow_mut()=Some((row.clone(),version,prefix.clone())));
    }
    Some((version,prefix))
}
pub fn public_config_body(mut prefix: String, token: &str) -> Option<String> {
    prefix.push_str(",\"token\":");
    prefix.push_str(&serde_json::to_string(token).ok()?);
    prefix.push('}');
    Some(prefix)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn legacy_uses_original_questions_and_defaults() {
        let (v,q,b)=decode_config(&json!({"rows":[["0",null,null]]})).unwrap();
        assert_eq!(v,0); assert_eq!(q.as_array().unwrap().len(),10);
        assert_eq!(q[9]["code"],"comment"); assert_eq!(b[0]["key"],"unit");
    }
    #[test] fn invalid_or_missing_config_is_rejected() {
        assert!(decode_config(&json!({"rows":[]})).is_none());
        assert!(decode_config(&json!({"rows":[["2",null,null]]})).is_none());
        assert!(decode_config(&json!({"rows":[["-1",null,null]]})).is_none());
    }
    #[test] fn public_cache_matches_exact_row_and_never_reuses_token() {
        let raw=json!({"rows":[["0",null,null]]});
        let (version,prefix)=public_config_prefix(&raw).unwrap();
        assert_eq!(version,0);
        let a:Value=serde_json::from_str(&public_config_body(prefix.clone(),"first").unwrap()).unwrap();
        let b:Value=serde_json::from_str(&public_config_body(public_config_prefix(&raw).unwrap().1,"second").unwrap()).unwrap();
        assert_eq!(a["questions"],b["questions"]);
        assert_ne!(a["token"],b["token"]);
        assert!(public_config_prefix(&json!({"rows":[["2",null,null]]})).is_none());
        assert!(public_config_prefix(&json!({"rows":[]})).is_none());
    }
    #[test] fn duplicate_questions_rejected() {
        let q=json!([{"code":"X","text":"A","group":"U","type":"rating4"},{"code":"X","text":"B","group":"U","type":"rating4"}]);
        assert!(decode_config(&json!({"rows":[["2",q.to_string(),null]]})).is_none());
    }
}
