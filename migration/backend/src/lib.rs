#[cfg(not(feature = "lean-config"))]
use worker::*;
#[cfg(not(feature = "lean-config"))]
use futures_util::StreamExt;
pub mod scoring;
#[cfg(not(feature = "lean-config"))]
pub mod neon;
pub mod form_config;
pub mod token;
pub mod submission;
pub mod legacy_submission;
pub mod modern_submission;
#[cfg(not(feature = "lean-config"))]
pub mod session;
#[cfg(not(feature = "lean-config"))]
pub mod auth;
#[cfg(not(feature = "lean-config"))]
pub mod report;
#[cfg(not(feature = "lean-config"))]
pub mod management;
#[cfg(not(feature = "lean-config"))]
pub mod export;

#[cfg(not(feature = "lean-config"))]
fn json_status(body: serde_json::Value, status: u16) -> Result<Response> {
    let mut response = Response::from_json(&body)?.with_status(status);
    response.headers_mut().set("Cache-Control", "private, no-store")?;
    response.headers_mut().set("X-Content-Type-Options", "nosniff")?;
    Ok(response)
}

#[cfg(not(feature = "lean-config"))]
async fn config(req: &Request, env: &Env) -> Result<Response> {
    let rate = env.get_binding::<RateLimiter>("CONFIG_LIMITER").map_err(|err| { worker::console_error!("SKM config rate binding unavailable"); err })?;
    let key = req.headers().get("cf-connecting-ip")?.unwrap_or_else(|| "unknown".to_string());
    if !rate.limit(key).await.map_err(|err| { worker::console_error!("SKM config rate operation unavailable"); err })?.success {
        return json_status(serde_json::json!({"error":"Terlalu banyak permintaan. Coba lagi sebentar."}),429);
    }
    let connection=env.secret("PILOT_DATABASE_URL").map_err(|err| { worker::console_error!("SKM config database secret unavailable"); err })?.to_string();
    let expected_host=env.var("PILOT_DATABASE_HOST").map_err(|err| { worker::console_error!("SKM config host unavailable"); err })?.to_string();
    let secret=env.secret("PILOT_SESSION_SECRET").map_err(|err| { worker::console_error!("SKM config signing secret unavailable"); err })?.to_string();
    let raw=neon::read_active_config(&connection,&expected_host).await.map_err(|kind| { worker::console_error!("SKM config database stage: {:?}", kind); Error::RustError("Database config unavailable".into()) })?;
    let (version,questions,biodata)=form_config::decode_config(&raw).ok_or_else(|| { worker::console_error!("SKM config decode: invalid form shape"); Error::RustError("Invalid form config".into()) })?;
    // Modern form and submission use independent default-off pilot flags.
    if version!=0 && !modern_enabled(env) { return json_status(serde_json::json!({"error":"Versi modern belum tersedia pada pilot."}),503); }
    let token=token::sign_form(&secret, version, &uuid::Uuid::new_v4().to_string(), Date::now().as_millis()/1000)
        .ok_or_else(|| Error::RustError("Invalid pilot secret".into()))?;
    json_status(form_config::response_body(version,questions,biodata,token),200)
}

#[cfg(not(feature = "lean-config"))]
async fn submit(mut req:Request, env:&Env)->Result<Response>{
    let origin=req.url()?.origin().ascii_serialization();
    if req.headers().get("origin")?.as_deref()!=Some(origin.as_str()){
        return json_status(serde_json::json!({"error":"Permintaan ditolak"}),403);
    }
    let rate=env.get_binding::<RateLimiter>("SURVEY_LIMITER")?;
    let key=req.headers().get("cf-connecting-ip")?.unwrap_or_else(||"unknown".to_owned());
    if !rate.limit(key).await?.success{
        return json_status(serde_json::json!({"error":"Terlalu banyak permintaan. Coba lagi sebentar."}),429);
    }
    if req.headers().get("content-length")?.and_then(|s|s.parse::<usize>().ok()).is_some_and(|n|n>131072){
        return json_status(serde_json::json!({"error":"Data terlalu besar"}),413);
    }
    let mut stream=match req.stream(){Ok(s)=>s,Err(_)=>return json_status(serde_json::json!({"error":"Format data tidak valid"}),400)};
    let mut bytes=Vec::new();
    while let Some(chunk)=stream.next().await{
        let chunk=chunk?;
        if chunk.len()>131072usize.saturating_sub(bytes.len()){
            return json_status(serde_json::json!({"error":"Data terlalu besar"}),413);
        }
        bytes.extend_from_slice(&chunk);
    }
    let input:serde_json::Value=match serde_json::from_slice(&bytes){
        Ok(v)=>v,Err(_)=>return json_status(serde_json::json!({"error":"Format data tidak valid"}),400)
    };
    let secret=env.secret("PILOT_SESSION_SECRET")?.to_string();
    let verified=input["token"].as_str().and_then(|t|token::verify_form(&secret,t,Date::now().as_millis()/1000));
    let Some((version,id))=verified else {
        return json_status(serde_json::json!({"error":"Sesi survei berakhir. Buka ulang kuesioner."}),409);
    };
    if version!=0 && !modern_enabled(env){return json_status(serde_json::json!({"error":"Versi modern belum tersedia pada pilot."}),503);}
    let write_url=env.secret("PILOT_WRITE_DATABASE_URL")?.to_string();
    let expected_host=env.var("PILOT_DATABASE_HOST")?.to_string();
    let outcome=if version==0{
        let params=match legacy_submission::parameters(&input,&id){
            Ok(p)=>p,Err(error)=>return json_status(serde_json::json!({"error":error}),400)
        };
        neon::write_legacy(&write_url,&expected_host,&params).await
    }else{
        let read_url=env.secret("PILOT_DATABASE_URL")?.to_string();
        let raw=neon::read_version(&read_url,&expected_host,version).await.map_err(|_|Error::RustError("Pilot config unavailable".into()))?;
        let Some((v,questions,fields))=form_config::decode_config(&raw)else{return json_status(serde_json::json!({"error":"Kuesioner belum dapat dimuat. Coba lagi."}),503)};
        if v!=version{return json_status(serde_json::json!({"error":"Versi kuesioner telah berubah. Buka ulang survei."}),409)}
        let questions_raw=raw["rows"][0][1].as_str().ok_or_else(||Error::RustError("Missing config".into()))?;
        let fields_raw=raw["rows"][0][2].as_str();
        let params=match modern_submission::parameters(&input,&id,version,&questions,&fields,questions_raw,fields_raw){
            Ok(p)=>p,Err(error)=>return json_status(serde_json::json!({"error":error}),400)
        };
        neon::write_modern(&write_url,&expected_host,&params).await
    }.map_err(|_|Error::RustError("Pilot write unavailable".into()))?;
    match outcome.as_str(){
        "created"=>json_status(serde_json::json!({"ok":true}),201),
        "duplicate"=>json_status(serde_json::json!({"ok":true,"duplicate":true}),200),
        "version_changed"=>json_status(serde_json::json!({"error":"Versi kuesioner telah berubah. Buka ulang survei."}),409),
        "future_date"=>json_status(serde_json::json!({"error":"Tanggal pelayanan tidak boleh di masa depan"}),400),
        "token_conflict"=>json_status(serde_json::json!({"error":"Sesi survei berakhir. Buka ulang kuesioner."}),409),
        _=>json_status(serde_json::json!({"error":"Survei belum tersimpan. Silakan coba lagi."}),500),
    }
}

#[cfg(not(feature = "lean-config"))]
fn modern_enabled(env:&Env)->bool{env.var("PILOT_ENABLE_MODERN").map(|v|v.to_string()=="1").unwrap_or(false)}

#[cfg(not(feature = "lean-config"))]
#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let path = req.path();
    let enabled=env.var("PILOT_ENABLE_SURVEY_CONFIG").map(|v|v.to_string()=="1").unwrap_or(false);
    let write_enabled=enabled && env.var("PILOT_ENABLE_SUBMISSION").map(|v|v.to_string()=="1").unwrap_or(false);
    if req.method() == Method::Get && path == "/api/health" {
        return json_status(serde_json::json!({
            "ok": true, "service": "skm-pilot", "surveyConfigEnabled": enabled,
            "submissionEnabled": write_enabled, "modernEnabled":enabled && modern_enabled(&env), "databaseReady": false, "productionReady": false
        }), 200);
    }
    if enabled && req.method()==Method::Get && path=="/api/survei/config" {
        return match config(&req,&env).await {
            Ok(response)=>Ok(response),
            Err(_)=>json_status(serde_json::json!({"error":"Kuesioner belum dapat dimuat. Coba lagi."}),503)
        };
    }
    if write_enabled && req.method()==Method::Post && path=="/api/survei"{
        return match submit(req,&env).await{
            Ok(response)=>Ok(response),
            Err(_)=>json_status(serde_json::json!({"error":"Survei belum tersimpan. Silakan coba lagi."}),500)
        };
    }
    if env.var("PILOT_ENABLE_AUTH").map(|v|v.to_string()=="1").unwrap_or(false){
        if req.method()==Method::Post && path=="/api/login" { return auth::login(req,&env).await.or_else(|_|json_status(serde_json::json!({"error":"Layanan autentikasi belum siap."}),503)); }
        if env.var("PILOT_ENABLE_MANAGEMENT").map(|v|v.to_string()=="1").unwrap_or(false) && matches!(path.as_str(),"/api/admin/forms"|"/api/admin/password"|"/api/admin/monitoring"|"/api/admin/backup"|"/api/admin/feedback") {
            return management::handle(req,&env,&path).await.or_else(|_|json_status(serde_json::json!({"error":"Layanan pengelolaan belum siap. Coba lagi."}),503));
        }
        let result=match (req.method(),path.as_str()){
            (Method::Post,"/api/logout")=>Some(auth::logout(&req)),
            (Method::Get,"/api/session")=>Some(auth::whoami(&req,&env).await),
            (Method::Get,"/admin/history/export") if env.var("PILOT_ENABLE_REPORT").map(|v|v.to_string()=="1").unwrap_or(false)=>Some(export::handle(&req,&env).await),
            (Method::Get,"/api/admin/dashboard") if env.var("PILOT_ENABLE_REPORT").map(|v|v.to_string()=="1").unwrap_or(false)=>Some(report::dashboard(&req,&env).await),
            (Method::Get,"/api/admin/report") if env.var("PILOT_ENABLE_REPORT").map(|v|v.to_string()=="1").unwrap_or(false)=>Some(report::handle(&req,&env).await),
            _=>None
        };
        if let Some(result)=result{
            let message=match path.as_str() {
                "/api/admin/report"=> "Laporan belum dapat dimuat. Silakan coba lagi.",
                "/admin/history/export"=> "Ekspor belum dapat diproses. Silakan coba lagi.",
                "/api/admin/dashboard"=> "Dashboard belum dapat dimuat. Silakan coba lagi.",
                _=>"Layanan autentikasi belum siap."
            };
            return result.or_else(|_|json_status(serde_json::json!({"error":message}),503))
        }
    }
    if req.method()==Method::Get && (path=="/admin" || path.starts_with("/admin/")) && path.trim_end_matches('/')!="/admin/login" {
        if !env.var("PILOT_ENABLE_AUTH").map(|v|v.to_string()=="1").unwrap_or(false) {
            return json_status(serde_json::json!({"error":"Autentikasi pilot belum aktif."}),503);
        }
        let account=match auth::identity(&req,&env).await{
            Ok(Some(i))=>i,
            Ok(None)=>{let mut response=Response::empty()?.with_status(303);response.headers_mut().set("Location","/admin/login")?;response.headers_mut().set("Cache-Control","no-store")?;return Ok(response)},
            Err(_)=>return json_status(serde_json::json!({"error":"Layanan autentikasi belum siap."}),503)
        };
        let normalized=path.trim_end_matches('/');
        let management_page=matches!(normalized,"/admin/units"|"/admin/forms"|"/admin/monitoring"|"/admin/backup");
        if management_page && account.role!=session::Role::Admin{return json_status(serde_json::json!({"error":"Akses administrator diperlukan."}),403)}
        if !(matches!(normalized,"/admin/qr"|"/admin"|"/admin/analytics"|"/admin/respondents"|"/admin/feedback"|"/admin/history") || management_page && env.var("PILOT_ENABLE_MANAGEMENT").map(|v|v.to_string()=="1").unwrap_or(false)) {
            if account.role==session::Role::Viewer{return json_status(serde_json::json!({"error":"Akses administrator diperlukan."}),403)}
            return json_status(serde_json::json!({"error":"Fitur belum tersedia pada pilot."}),503);
        }
        let mut url=req.url()?;url.set_path("/index.html");url.set_query(None);
        let response=env.assets("ASSETS")?.fetch(url.as_str(),None).await?;
        let mut headers=Headers::new();for (key,value) in response.headers().entries(){headers.append(&key,&value)?;}
        headers.set("Cache-Control","private, no-store")?;
        return Ok(response.with_headers(headers))
    }
    if req.method()==Method::Get && path.trim_end_matches('/')=="/admin/login"{
        let mut url=req.url()?;url.set_path("/index.html");url.set_query(None);
        let response=env.assets("ASSETS")?.fetch(url.as_str(),None).await?;
        let mut headers=Headers::new();for (key,value) in response.headers().entries(){headers.append(&key,&value)?;}
        headers.set("Cache-Control","no-store")?;
        return Ok(response.with_headers(headers))
    }
    // No unimplemented backend route exposes private records.
    json_status(serde_json::json!({"error":"Layanan belum tersedia pada lingkungan migrasi."}), 503)
}

#[cfg(feature = "lean-config")]
mod lean_config;

