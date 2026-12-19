use worker::*;
use futures_util::StreamExt;
use serde_json::{Value,json};
use crate::{auth,session::Role,neon,json_status,form_config,modern_submission};
const LEGACY:&str=include_str!("../fixtures/legacy-config.json");
const FORMS:&str=include_str!("../sql/admin-forms.sql");
const EDIT:&str="SELECT skm.edit_unused_form_version($1::int,$2::jsonb,$3::jsonb,$4::text) WHERE NOT EXISTS(SELECT FROM skm.activation WHERE version=$1 AND effective_at>now())";
const SAVE:&str=include_str!("../sql/admin-save-draft.sql");
const PUBLISH:&str=include_str!("../sql/admin-publish.sql");
const ACTIVATE:&str=include_str!("../sql/admin-activate.sql");
const ACCESS:&str="SELECT skm.manage_access($1,$2,$3::bigint,$4::bigint,$5,$6,$7)::text";
const MONITOR_READ:&str="SELECT jsonb_build_object('accounts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id::text,'username',username,'enabled',enabled) ORDER BY username) FROM skm.viewer_accounts),'[]'::jsonb),'events',(SELECT jsonb_agg(row_to_json(e)) FROM (SELECT * FROM skm.operation_log ORDER BY id DESC LIMIT 30) e))::text";
const DRAFT_READ:&str="SELECT jsonb_build_object('questions',questions,'biodata',coalesce(biodata,$2::jsonb))::text FROM skm.form_drafts WHERE id=$1::int";
const TABLES:[(&str,&str,&str);8]=[
 ("public.respondents","id","integer"),("public.survey_responses","id","integer"),
 ("skm.form_versions","version","integer"),("skm.form_drafts","id","integer"),("skm.activation","id","integer"),
 ("skm.submission_receipts","token_id","uuid"),("skm.submissions","id","bigint"),("skm.feedback_followup","id","bigint")];
fn fail(status:u16,error:&str)->Result<Response>{json_status(json!({"error":error}),status)}
fn value(raw:&Value)->Option<Value>{serde_json::from_str(raw["rows"].as_array()?.first()?.as_array()?.first()?.as_str()?).ok()}
fn result_id(raw:&Value)->Option<&str>{raw["rows"].as_array()?.first()?.as_array()?.first()?.as_str()}
fn valid_id(v:&Value,allow_zero:bool)->Option<i32>{let n=if let Some(s)=v.as_str(){s.parse().ok()?}else{i32::try_from(v.as_i64()?).ok()?};(n>0||(allow_zero&&n==0)).then_some(n)}
fn config_valid(q:&Value,b:&Value)->bool{form_config::valid_questions(q)&&modern_submission::validate_fields(b)&&q.to_string().len()<=200000&&b.to_string().len()<=2000000}
fn schedule(v:&Value)->Option<String>{
 let date=v["date"].as_str()?;let time=v["time"].as_str()?;
 if !crate::legacy_submission::valid_date(date)||time.len()!=5||time.as_bytes()[2]!=b':'||!time.bytes().enumerate().all(|(i,c)|i==2||c.is_ascii_digit()){return None}
 let h=time[..2].parse::<u8>().ok()?;let m=time[3..].parse::<u8>().ok()?;if h>23||m>59{return None}Some(format!("{date}T{time}:00+07:00"))
}
fn backup_cursor(table:&str,cursor:&Value)->Option<(&'static str,&'static str,&'static str,Value)>{
 let &(name,key,kind)=TABLES.iter().find(|t|t.0==table)?;
 let val=if cursor.is_null(){Value::Null}else if kind=="uuid"{json!(uuid::Uuid::parse_str(cursor.as_str()?).ok()?.to_string())}else{
 let s=cursor.as_str()?;if s.len()>19||s.is_empty()||!s.bytes().all(|b|b.is_ascii_digit()){return None}let n=s.parse::<i64>().ok()?;if kind=="integer"&&n>i32::MAX as i64{return None}json!(n.to_string())};
 Some((name,key,kind,val))
}
async fn read_body(mut req:Request,limit:usize)->Result<Option<Value>>{
 if !req.headers().get("content-type")?.is_some_and(|s|s.split(';').next()==Some("application/json")){return Ok(None)}
 let mut stream=req.stream()?;let mut body=Vec::new();while let Some(chunk)=stream.next().await{let bytes=chunk?;if bytes.len()>limit.saturating_sub(body.len()){return Ok(None)}body.extend_from_slice(&bytes)}
 Ok(serde_json::from_slice(&body).ok())
}
async fn query(db:&str,host:&str,sql:&str,p:&[Value])->Result<Value>{neon::query(db,host,sql,p).await.map_err(|_|Error::RustError("Management database unavailable".into()))}
pub async fn handle(req:Request,env:&Env,path:&str)->Result<Response>{
 let Some(i)=auth::identity(&req,env).await?else{return fail(401,"Silakan login.")};
 if i.role!=Role::Admin && path!="/api/admin/password"{return fail(403,"Akses khusus administrator.")}
 let limiter=env.get_binding::<RateLimiter>(if path=="/api/admin/password"{"LOGIN_LIMITER"}else if path=="/api/admin/backup"{"BACKUP_LIMITER"}else{"REPORT_LIMITER"})?;let key=req.headers().get("cf-connecting-ip")?.unwrap_or_else(||"unknown".into());
 if !limiter.limit(key).await?.success{return fail(429,"Terlalu banyak permintaan.")}
 let host=env.var("PILOT_DATABASE_HOST")?.to_string();
 let legacy:Value=serde_json::from_str(LEGACY).map_err(|_|Error::RustError("Missing form defaults".into()))?;
 if req.method()==Method::Get {
  let db=env.secret("PILOT_MANAGEMENT_DATABASE_URL")?.to_string();
  let raw=if path=="/api/admin/forms"{
   let url=req.url()?;let p:std::collections::HashMap<_,_>=url.query_pairs().into_owned().collect();
   let draft=p.get("draft").and_then(|s|s.parse::<i32>().ok()).filter(|v|*v>0);
   let copy=p.get("copy").and_then(|s|s.parse::<i32>().ok()).filter(|v|*v>=0);
   let edit=p.get("edit").and_then(|s|s.parse::<i32>().ok()).filter(|v|*v>=0);
   query(&db,&host,FORMS,&[json!(draft),json!(copy),json!(legacy["questions"].to_string()),json!(legacy["biodata"].to_string()),json!(edit)]).await?
  }else if path=="/api/admin/monitoring"{query(&db,&host,MONITOR_READ,&[]).await?}else{return fail(405,"Metode tidak didukung.")};
  return match value(&raw){Some(v)=>json_status(v,200),None=>fail(503,"Data belum tersedia.")}
 }
 if req.method()!=Method::Post{return fail(405,"Metode tidak didukung.")}
 if req.headers().get("origin")?.as_deref()!=Some(req.url()?.origin().ascii_serialization().as_str()){return fail(403,"Permintaan tidak diizinkan.")}
 let Some(body)=read_body(req,if path=="/api/admin/forms"{2300000}else{4096}).await?else{return fail(400,"Data tidak valid atau terlalu besar.")};
 let action=body["action"].as_str().unwrap_or("");
 if path=="/api/admin/backup"{
  // Separate read-only role for confidential backup; no credential tables.
  let db=env.secret("PILOT_BACKUP_DATABASE_URL")?.to_string();
  if action=="manifest"{
   let sql=TABLES.iter().map(|(t,k,_)|format!("SELECT '{t}' AS name,count(*)::text AS count,md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' ORDER BY t.{k}),'')) AS fingerprint FROM {t} t")).collect::<Vec<_>>().join(" UNION ALL ")+" ORDER BY name";
   let raw=query(&db,&host,&sql,&[]).await?;
   let tables=raw["rows"].as_array().ok_or_else(||Error::RustError("Invalid manifest".into()))?.iter().map(|r|json!({"name":r[0],"count":r[1],"fingerprint":r[2]})).collect::<Vec<_>>();
   return json_status(json!({"tables":tables}),200)
  }
  if action!="rows"{return fail(400,"Permintaan tidak valid.")}
  let Some((t,k,kind,cursor))=backup_cursor(body["table"].as_str().unwrap_or(""),&body["cursor"])else{return fail(400,"Tabel atau cursor tidak valid.")};
  let sql=format!("SELECT t.{k}::text AS key,to_jsonb(t)::text AS data FROM {t} t WHERE ($1::{kind} IS NULL OR t.{k}>$1::{kind}) ORDER BY t.{k} LIMIT 200");
  let raw=query(&db,&host,&sql,&[cursor]).await?;
  let rows=raw["rows"].as_array().ok_or_else(||Error::RustError("Invalid rows".into()))?.iter().map(|r|json!({"key":r[0],"data":r[1]})).collect::<Vec<_>>();
  let next=if rows.len()==200{rows.last().unwrap()["key"].clone()}else{Value::Null};
  return json_status(json!({"rows":rows,"next":next}),200)
 }
 let db=env.secret("PILOT_MANAGEMENT_DATABASE_URL")?.to_string();
 let (sql,params)=match (path,action){
 ("/api/admin/feedback","validity"|"save")=>{
 let Some(v)=valid_id(&body["version"],true)else{return fail(400,"Versi tidak valid.")};
 let Some(r)=body["response_id"].as_str().and_then(|s|s.parse::<i64>().ok()).filter(|n|*n>0)else{return fail(400,"ID tidak valid.")};
 let kind=if action=="save"{"feedback"}else{"validity"};
 let status=body["status"].as_str().unwrap_or("");
 let note=body["note"].as_str().unwrap_or("").trim();
 if note.chars().count()>1000 || ((status=="done"||kind=="validity")&&note.is_empty()){return fail(400,"Isi catatan penanganan atau alasan perubahan.")}
 ("SELECT skm.review_response($1::int,$2::bigint,$3::text,$4::text,$5::text,$6::text,$7::bigint)::text",vec![json!(v),json!(r),json!(kind),json!(status),json!(body["category"].as_str().unwrap_or("")),json!(note),json!(i.id)])},
 ("/api/admin/forms","save")=>{
 let Some(id)=valid_id(&body["draft"],true)else{return fail(400,"Draft tidak valid.")};if !config_valid(&body["questions"],&body["biodata"]){return fail(400,"Periksa konfigurasi pertanyaan dan biodata.")}
 (SAVE,vec![json!(id),json!(body["questions"].to_string()),json!(body["biodata"].to_string())])},
 ("/api/admin/forms","edit")=>{
 let Some(id)=valid_id(&body["version"],false)else{return fail(400,"Versi tidak valid.")};
 let Some(revision)=body["revision"].as_str().filter(|s|s.len()==32&&s.bytes().all(|b|b.is_ascii_hexdigit()))else{return fail(400,"Revisi tidak valid.")};
 if !config_valid(&body["questions"],&body["biodata"]){return fail(400,"Periksa konfigurasi pertanyaan dan biodata.")}
 (EDIT,vec![json!(id),json!(body["questions"].to_string()),json!(body["biodata"].to_string()),json!(revision)])},
 ("/api/admin/forms","publish")=>{
 let Some(id)=valid_id(&body["draft"],false)else{return fail(400,"Draft tidak valid.")};
 let raw=query(&db,&host,DRAFT_READ,&[json!(id),json!(legacy["biodata"].to_string())]).await?;
 let Some(d)=value(&raw)else{return fail(404,"Draft tidak ditemukan.")};
 if !config_valid(&d["questions"],&d["biodata"]){return fail(400,"Draft tidak valid.")}
 (PUBLISH,vec![json!(id),json!(d["questions"].to_string()),json!(d["biodata"].to_string())])},
 ("/api/admin/forms","activate"|"schedule")=>{
 let Some(v)=valid_id(&body["version"],true)else{return fail(400,"Versi tidak valid.")};
 let at=if action=="schedule"{let Some(at)=schedule(&body)else{return fail(400,"Jadwal tidak valid.")};json!(at)}else{Value::Null};
 (ACTIVATE,vec![json!(v),at,json!(i.id)])},
 ("/api/admin/monitoring","create"|"reset"|"enable"|"suspend")|("/api/admin/password","password")|("/api/admin/forms","cancel")=>{
 let pass=body["password"].as_str();
 if matches!(action,"create"|"reset"|"password")&&!pass.is_some_and(|p|p.chars().count()>=12&&p.len()<=72){return fail(400,"Kata sandi minimal 12 karakter dan maksimal 72 byte.")}
 (ACCESS,vec![json!(action),json!(if i.role==Role::Admin{"admin"}else{"viewer"}),json!(i.id),json!(valid_id(&body["id"],false)),json!(body["username"].as_str()),json!(pass),json!(body["current"].as_str())])},
 _=>return fail(400,"Permintaan tidak valid.")
 };
 let raw=if sql==ACTIVATE||sql==PUBLISH||sql==EDIT||action=="cancel"{
 let lock=if sql!=PUBLISH{include_str!("../sql/admin-activation-lock.sql")}else{"SELECT pg_advisory_xact_lock(20261218, 1)"};
 neon::locked_query(&db,&host,lock,sql,&params).await.map_err(|_|Error::RustError("Database transaction unavailable".into()))?
 }else{query(&db,&host,sql,&params).await?};
 match result_id(&raw){Some(id)=>json_status(json!({"ok":true,"id":id}),200),None=>fail(409,if action=="password"{"Periksa kata sandi saat ini dan gunakan kata sandi baru yang berbeda."}else if action=="create"{"Periksa nama pengguna atau gunakan nama lain."}else if action=="edit"{"Versi terkunci atau telah diubah administrator lain. Muat ulang halaman."}else{"Data berubah atau tidak ditemukan. Muat ulang halaman."})}
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn only_allowlisted_tables(){assert!(backup_cursor("public.admin",&Value::Null).is_none());assert!(backup_cursor("public.respondents",&json!("1 OR 1=1")).is_none());assert!(backup_cursor("skm.submissions",&json!("9223372036854775808")).is_none());assert!(backup_cursor("skm.submission_receipts",&json!("00000000-0000-4000-8000-000000000001")).is_some());}
 #[test]fn schedule_format(){assert!(schedule(&json!({"date":"2027-02-29","time":"00:00"})).is_none());assert!(schedule(&json!({"date":"2027-01-01","time":"24:00"})).is_none());assert_eq!(schedule(&json!({"date":"2027-01-01","time":"00:00"})).unwrap(),"2027-01-01T00:00:00+07:00");}
}

