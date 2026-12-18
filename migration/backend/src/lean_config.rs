// Minimal Rust/WASM public configuration core: no worker-rs event runtime.
// JS handles only the Cloudflare fetch/rate-limit bridge; database SQL, schema
// validation, serialization and token signing stay in Rust.
use wasm_bindgen::prelude::*;
use std::cell::RefCell;
use serde_json::{json, Value};

// This cache is never authoritative: every request fetches the current row
// from Neon. Only an exact, bounded, previously validated raw response
// can reuse its token-free serialized JSON. No credentials or tokens in cache.
thread_local! {
    static CONFIG: RefCell<Option<(String,u32,String)>> = const { RefCell::new(None) };
}
fn config_prefix(raw: &str) -> Option<(u32,String)> {
    let bounded = raw.len() <= 65536;
    if bounded {
        if let Some(hit) = CONFIG.with(|c| c.borrow().as_ref().filter(|(key,_,_)|key==raw).map(|(_,v,p)|(*v,p.clone()))) { return Some(hit); }
    }
    let value: Value = serde_json::from_str(raw).ok()?;
    let (version,questions,biodata)=crate::form_config::decode_config(&value)?;
    let mut prefix=json!({"version":version,"questions":questions,"biodata":biodata}).to_string();
    if prefix.pop()!=Some('}') { return None; }
    if bounded { CONFIG.with(|c|*c.borrow_mut()=Some((raw.to_owned(),version,prefix.clone()))); }
    Some((version,prefix))
}
#[wasm_bindgen]
pub fn config_query() -> String {
    include_str!("../sql/public-active-config.sql").to_owned()
}
#[wasm_bindgen]
pub fn render_config(raw: &str, secret: &str, modern: bool, jti: &str, now:u64) -> Result<String, JsValue> {
    let (version,mut prefix)=config_prefix(raw).ok_or_else(||JsValue::from_str("invalid-config"))?;
    if version!=0 && !modern {return Err(JsValue::from_str("modern-disabled"));}
    let token=crate::token::sign_form(secret,version,jti,now).ok_or_else(||JsValue::from_str("invalid-config"))?;
    prefix.push_str(",\"token\":");
    prefix.push_str(&serde_json::to_string(&token).map_err(|_|JsValue::from_str("invalid-config"))?);
    prefix.push('}');
    Ok(prefix)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn exact_raw_cache_rejects_changed_invalid_payload() {
        let raw=r#"{"rows":[["0",null,null]]}"#;
        let first=config_prefix(raw).unwrap();
        assert_eq!(first,config_prefix(raw).unwrap());
        assert!(config_prefix(r#"{"rows":[["2",null,null]]}"#).is_none());
        assert!(config_prefix(r#"{"rows":[]}"#).is_none());
        assert_eq!(first,config_prefix(raw).unwrap());
        assert!(!first.1.contains("\"token\""));
    }
}
