// Server-side SQL-over-HTTP pilot adapter; no general query endpoint.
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
pub const ACTIVE_CONFIG_SQL: &str = include_str!("../sql/public-active-config.sql");

pub async fn read_active_config(database_url: &str, expected_host: &str) -> Result<Value, DatabaseError> {
    query(database_url, expected_host, ACTIVE_CONFIG_SQL, &[]).await
}

/// Only fixed statements in this module can reach the transport.
pub async fn write_legacy(database_url:&str, expected_host:&str, params:&[Value])->Result<String,DatabaseError> {
    if params.len()!=18 {return Err(DatabaseError::Config);}
    write_result(database_url,expected_host,crate::legacy_submission::SQL,params).await
}

pub async fn read_version(database_url:&str,expected_host:&str,version:u32)->Result<Value,DatabaseError>{
    query(database_url,expected_host,"SELECT version::text,questions::text,biodata::text FROM skm.form_versions WHERE version=$1::integer AND octet_length(questions::text)<=200000 AND (biodata IS NULL OR octet_length(biodata::text)<=2000000)",&[json!(version)]).await
}

pub async fn write_modern(database_url:&str,expected_host:&str,params:&[Value])->Result<String,DatabaseError>{
    if params.len()!=16{return Err(DatabaseError::Config)}
    write_result(database_url,expected_host,crate::modern_submission::SQL,params).await
}

async fn write_result(database_url:&str,expected_host:&str,sql:&str,params:&[Value])->Result<String,DatabaseError>{
    let raw=query(database_url,expected_host,sql,params).await?;

    let rows=raw["rows"].as_array().ok_or(DatabaseError::Response)?;
    if rows.len()!=1 {return Err(DatabaseError::Response);}
    let row=rows[0].as_array().ok_or(DatabaseError::Response)?;
    if row.len()!=1 {return Err(DatabaseError::Response);}
    row[0].as_str().map(str::to_owned).ok_or(DatabaseError::Response)
}

pub async fn login(db:&str,host:&str,u:&str,p:&str)->Result<Option<crate::session::Identity>,DatabaseError>{
 let raw=query(db,host,include_str!("../sql/login.sql"),&[json!(u),json!(p)]).await?;
 Ok(crate::auth::decode_login(&raw))
}
pub async fn check_identity(db:&str,host:&str,i:&crate::session::Identity)->Result<bool,DatabaseError>{
 let (sql,param)=match i.role{
  crate::session::Role::Admin=>(include_str!("../sql/session-admin.sql"),json!(i.av)),
  crate::session::Role::Viewer=>(include_str!("../sql/session-viewer.sql"),json!(i.sv))
 };
 let raw=query(db,host,sql,&[json!(i.id),param]).await?;
 Ok(raw["rows"].as_array().is_some_and(|r|r.len()==1))
}

pub async fn report(db:&str,host:&str,params:&[Value])->Result<Value,DatabaseError>{
 if params.len()!=18{return Err(DatabaseError::Config)}
 let raw=query(db,host,include_str!("../sql/report.sql"),params).await?;
 let row=raw["rows"].as_array().filter(|r|r.len()==1).ok_or(DatabaseError::Response)?;
 serde_json::from_str(row[0][0].as_str().ok_or(DatabaseError::Response)?).map_err(|_|DatabaseError::Response)
}
fn prepared(statement:&str,params:&[Value])->Result<Value,DatabaseError>{
    let params:Option<Vec<Value>>=params.iter().map(|p|match p {Value::Null|Value::String(_)=>Some(p.clone()),Value::Bool(b)=>Some(Value::String(b.to_string())),Value::Number(n)=>Some(Value::String(n.to_string())),_=>None}).collect();
    Ok(json!({"query":statement,"params":params.ok_or(DatabaseError::Config)?}))
}
pub(crate) async fn query(database_url:&str,expected_host:&str,statement:&str,params:&[Value])->Result<Value,DatabaseError>{
    transport(database_url,expected_host,prepared(statement,params)?,false).await
}
// Two fixed SQL statements in one Neon HTTP transaction; the lock is acquired
// in a separate statement so READ COMMITTED sees the previous writer's commit.
pub(crate) async fn locked_query(database_url:&str,expected_host:&str,lock:&str,statement:&str,params:&[Value])->Result<Value,DatabaseError>{
    let payload=json!({"queries":[prepared(lock,&[])?,prepared(statement,params)?]});
    let result=transport(database_url,expected_host,payload,true).await?;
    result["results"].as_array().filter(|r|r.len()==2).map(|r|r[1].clone()).ok_or(DatabaseError::Response)
}
async fn transport(database_url:&str, expected_host:&str, payload:Value,batch:bool)->Result<Value,DatabaseError> {
    let endpoint = endpoint(database_url, expected_host).map_err(|err| { worker::console_error!("SKM Neon endpoint validation failed"); err })?;
    let mut headers = Headers::new();
    for (key,value) in [
        ("Content-Type", "application/json"),
        ("Neon-Connection-String", database_url),
        ("Neon-Raw-Text-Output", "true"),
        ("Neon-Array-Mode", "true"),
    ] { headers.set(key, value).map_err(|_| { worker::console_error!("SKM Neon header construction failed: {}",key); DatabaseError::Config })?; }
    if batch{headers.set("Neon-Batch-Isolation-Level","ReadCommitted").map_err(|_|DatabaseError::Config)?;}
    let body=payload.to_string();
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_headers(headers)
        .with_redirect(RequestRedirect::Error).with_body(Some(JsValue::from_str(&body)));
    let request = Request::new_with_init(&endpoint, &init).map_err(|_| { worker::console_error!("SKM Neon Request construction failed"); DatabaseError::Config })?;
    let mut response = Fetch::Request(request).send().await.map_err(|_| DatabaseError::Transport)?;
    if response.status_code()!=200 { worker::console_error!("SKM Neon HTTP status {}",response.status_code()); return Err(DatabaseError::Response); }
    response.json().await.map_err(|_| DatabaseError::Response)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn report_bindings_for_both_roles() {
        for tab in ["respondents","feedback","analytics","report","units","demography","overview"] {
            let url=Url::parse(&format!("https://test.local/api/admin/report?tab={tab}")).unwrap();
            let mut params=crate::report::params(&url,"2026-12-20").unwrap();
            assert_eq!(params.len(),18);
            assert_eq!(params[15],false);
            for admin in [false,true] {
                params[15]=json!(admin);
                let payload=prepared(include_str!("../sql/report.sql"),&params).unwrap();
                assert_eq!(payload["params"][15],json!(admin.to_string()));
                assert_eq!(payload["params"][6],tab);
            }
        }
        assert!(prepared("SELECT $1",&[json!({"unexpected":true})]).is_err());
    }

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

