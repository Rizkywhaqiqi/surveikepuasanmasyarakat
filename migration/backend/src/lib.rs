use worker::*;
use futures_util::StreamExt;
pub mod scoring;
pub mod neon;
pub mod form_config;
pub mod token;
pub mod submission;
pub mod legacy_submission;

fn json_status(body: serde_json::Value, status: u16) -> Result<Response> {
    let mut response = Response::from_json(&body)?.with_status(status);
    response.headers_mut().set("Cache-Control", "private, no-store")?;
    response.headers_mut().set("X-Content-Type-Options", "nosniff")?;
    Ok(response)
}

async fn config(req: &Request, env: &Env) -> Result<Response> {
    let rate = env.get_binding::<RateLimiter>("CONFIG_LIMITER")?;
    let key = req.headers().get("cf-connecting-ip")?.unwrap_or_else(|| "unknown".to_string());
    if !rate.limit(key).await?.success {
        return json_status(serde_json::json!({"error":"Terlalu banyak permintaan. Coba lagi sebentar."}),429);
    }
    let connection=env.secret("PILOT_DATABASE_URL")?.to_string();
    let expected_host=env.var("PILOT_DATABASE_HOST")?.to_string();
    let secret=env.secret("PILOT_SESSION_SECRET")?.to_string();
    let raw=neon::read_active_config(&connection,&expected_host).await.map_err(|_| Error::RustError("Database config unavailable".into()))?;
    let (version,questions,biodata)=form_config::decode_config(&raw).ok_or_else(|| Error::RustError("Invalid form config".into()))?;
    // Modern biodata-schema parity and all submission writes are deliberately gated.
    if version!=0 { return json_status(serde_json::json!({"error":"Versi modern belum tersedia pada pilot."}),503); }
    let token=token::sign_form(&secret, version, &uuid::Uuid::new_v4().to_string(), Date::now().as_millis()/1000)
        .ok_or_else(|| Error::RustError("Invalid pilot secret".into()))?;
    json_status(form_config::response_body(version,questions,biodata,token),200)
}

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
    if version!=0{return json_status(serde_json::json!({"error":"Versi modern belum tersedia pada pilot."}),503);}
    let params=match legacy_submission::parameters(&input,&id){
        Ok(p)=>p,Err(error)=>return json_status(serde_json::json!({"error":error}),400)
    };
    // Separate secret; the configuration reader cannot perform writes.
    let write_url=env.secret("PILOT_WRITE_DATABASE_URL")?.to_string();
    let expected_host=env.var("PILOT_DATABASE_HOST")?.to_string();
    let outcome=neon::write_legacy(&write_url,&expected_host,&params).await.map_err(|_|Error::RustError("Pilot write unavailable".into()))?;
    match outcome.as_str(){
        "created"=>json_status(serde_json::json!({"ok":true}),201),
        "duplicate"=>json_status(serde_json::json!({"ok":true,"duplicate":true}),200),
        "version_changed"=>json_status(serde_json::json!({"error":"Versi kuesioner telah berubah. Buka ulang survei."}),409),
        "future_date"=>json_status(serde_json::json!({"error":"Tanggal pelayanan tidak boleh di masa depan"}),400),
        "token_conflict"=>json_status(serde_json::json!({"error":"Sesi survei berakhir. Buka ulang kuesioner."}),409),
        _=>json_status(serde_json::json!({"error":"Survei belum tersimpan. Silakan coba lagi."}),500),
    }
}

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let path = req.path();
    let enabled=env.var("PILOT_ENABLE_SURVEY_CONFIG").map(|v|v.to_string()=="1").unwrap_or(false);
    let write_enabled=enabled && env.var("PILOT_ENABLE_SUBMISSION").map(|v|v.to_string()=="1").unwrap_or(false);
    if req.method() == Method::Get && path == "/api/health" {
        return json_status(serde_json::json!({
            "ok": true, "service": "skm-pilot", "surveyConfigEnabled": enabled,
            "submissionEnabled": write_enabled, "databaseReady": false, "productionReady": false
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
    // No login or private records in the pilot.
    json_status(serde_json::json!({"error":"Layanan belum tersedia pada lingkungan migrasi."}), 503)
}
