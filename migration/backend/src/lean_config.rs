// Minimal Rust/WASM public configuration core. Every cache miss is validated here.
// The transport may reuse only an exact, bounded raw Neon response.
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn config_query() -> String {
    include_str!("../sql/public-active-config.sql").to_owned()
}

fn config_prefix(raw: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(raw).ok()?;
    let (version, questions, biodata) = crate::form_config::decode_config(&value)?;
    // A numeric version on the first line is internal transport metadata.
    // The remainder is the original public response, minus its per-request token.
    Some(format!("{version}\n{{\"version\":{version},\"questions\":{questions},\"biodata\":{biodata}"))
}

#[wasm_bindgen]
pub fn validate_config(raw: &str) -> Result<String, JsValue> {
    config_prefix(raw).ok_or_else(|| JsValue::from_str("invalid-config"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn validates_prefix_and_rejects_invalid_payload() {
        let raw=r#"{"rows":[["0",null,null]]}"#;
        let output=config_prefix(raw).unwrap();
        let (version,prefix)=output.split_once('\n').unwrap();
        assert_eq!(version,"0");
        let public:serde_json::Value=serde_json::from_str(&format!("{prefix}}}")).unwrap();
        assert_eq!(public["version"],0);
        assert_eq!(public["questions"].as_array().unwrap().len(),10);
        assert!(public.get("token").is_none());
        assert!(config_prefix(r#"{"rows":[["2",null,null]]}"#).is_none());
        assert!(config_prefix(r#"{"rows":[]}"#).is_none());
    }
}
