// Minimal Rust/WASM public configuration core: no worker-rs event runtime.
// JS handles only the Cloudflare fetch/rate-limit bridge; database SQL, schema
// validation, serialization and token signing stay in Rust.
use wasm_bindgen::prelude::*;
#[wasm_bindgen]
pub fn config_query() -> String {
    include_str!("../sql/public-active-config.sql").to_owned()
}
#[wasm_bindgen]
pub fn render_config(raw: &str, secret: &str, modern: bool, jti: &str, now:u64) -> Result<String, JsValue> {
    let value: serde_json::Value = serde_json::from_str(raw).map_err(|_|JsValue::from_str("invalid-config"))?;
    let (version,questions,biodata)=crate::form_config::decode_config(&value).ok_or_else(||JsValue::from_str("invalid-config"))?;
    if version!=0 && !modern {return Err(JsValue::from_str("modern-disabled"));}
    let token=crate::token::sign_form(secret,version,jti,now).ok_or_else(||JsValue::from_str("invalid-config"))?;
    Ok(crate::form_config::response_body(version,questions,biodata,token).to_string())
}
