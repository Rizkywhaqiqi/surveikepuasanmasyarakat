// Server-side, read-only SQL-over-HTTP pilot adapter; no general query endpoint.
use serde_json::{json, Value};
use worker::{Fetch, Headers, Method, Request, RequestInit, RequestRedirect, Url};
use worker::wasm_bindgen::JsValue;

#[derive(Debug, PartialEq, Eq)]
pub enum DatabaseError { Config, Transport, Response }

// The official Neon JS driver v1.2.2 replaces the first DNS label with api.
// Keep credentials only in the connection-string header, never in the URL.
pub fn endpoint(database_url: &str, expected_host: &str) -> Result<String, DatabaseError> {
    let url = Url::parse(database_url).map_err(|_| DatabaseError::Config)?;
    let host = url.host_str().ok_or(DatabaseError::Config)?;
    if !matches!(url.scheme(), "postgres" | "postgresql")
        || host != expected_host || !host.ends_with(".neon.tech")
        || !host.starts_with("ep-") || url.path() != "/dbsurvei"
        || url.username().is_empty() || url.password().is_none()
        || url.port().is_some_and(|port| port != 5432) || url.fragment().is_some()
        || !url.query_pairs().any(|(key, value)| key == "sslmode" && matches!(value.as_ref(), "require" | "verify-full"))
    { return Err(DatabaseError::Config); }
    let (_, domain) = host.split_once('.').ok_or(DatabaseError::Config)?;
    Ok(format!("https://api.{domain}/sql"))
}

// Fixed SQL; returns only public form config, not respondent/admin records.
pub const ACTIVE_CONFIG_SQL: &str = r#"
WITH active AS (
  SELECT coalesce((SELECT version FROM skm.activation
    WHERE effective_at <= now() ORDER BY effective_at DESC, id DESC LIMIT 1), 0) AS version
)
SELECT a.version::text, f.questions::text, f.biodata::text
FROM active a LEFT JOIN skm.form_versions f ON f.version = a.version
WHERE (f.questions IS NULL OR octet_length(f.questions::text) <= 200000)
  AND (f.biodata IS NULL OR octet_length(f.biodata::text) <= 2000000)
"#;

pub async fn read_active_config(database_url: &str, expected_host: &str) -> Result<Value, DatabaseError> {
    let endpoint = endpoint(database_url, expected_host)?;
    let mut headers = Headers::new();
    for (key,value) in [
        ("Content-Type", "application/json"),
        ("Neon-Connection-String", database_url),
        ("Neon-Raw-Text-Output", "true"),
        ("Neon-Array-Mode", "true"),
    ] { headers.set(key, value).map_err(|_| DatabaseError::Config)?; }
    let body = json!({"query":ACTIVE_CONFIG_SQL,"params":[]}).to_string();
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_headers(headers)
        .with_redirect(RequestRedirect::Error).with_body(Some(JsValue::from_str(&body)));
    let request = Request::new_with_init(&endpoint, &init).map_err(|_| DatabaseError::Config)?;
    let mut response = Fetch::Request(request).send().await.map_err(|_| DatabaseError::Transport)?;
    if response.status_code()!=200 { return Err(DatabaseError::Response); }
    response.json().await.map_err(|_| DatabaseError::Response)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scoped_endpoint_and_no_credentials_in_url() {
        let url="postgresql://pilot:fake@ep-demo.ap-southeast-1.aws.neon.tech/dbsurvei?sslmode=require";
        assert_eq!(endpoint(url,"ep-demo.ap-southeast-1.aws.neon.tech").unwrap(),"https://api.ap-southeast-1.aws.neon.tech/sql");
        assert!(endpoint(url,"ep-other.ap-southeast-1.aws.neon.tech").is_err());
        assert!(endpoint(&url.replace("neon.tech","example.com"),"ep-demo.ap-southeast-1.aws.example.com").is_err());
        assert!(endpoint(&url.replace("dbsurvei","other"),"ep-demo.ap-southeast-1.aws.neon.tech").is_err());
        assert!(endpoint(&url.replace("sslmode=require","sslmode=disable"),"ep-demo.ap-southeast-1.aws.neon.tech").is_err());
    }
}
