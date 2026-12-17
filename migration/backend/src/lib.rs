use worker::*;
pub mod scoring;
pub mod neon;
pub mod form_config;
pub mod token;
pub mod submission;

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

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let path = req.path();
    let enabled=env.var("PILOT_ENABLE_SURVEY_CONFIG").map(|v|v.to_string()=="1").unwrap_or(false);
    if req.method() == Method::Get && path == "/api/health" {
        return json_status(serde_json::json!({
            "ok": true, "service": "skm-pilot", "surveyConfigEnabled": enabled,
            "databaseReady": false, "productionReady": false
        }), 200);
    }
    if enabled && req.method()==Method::Get && path=="/api/survei/config" {
        return match config(&req,&env).await {
            Ok(response)=>Ok(response),
            Err(_)=>json_status(serde_json::json!({"error":"Kuesioner belum dapat dimuat. Coba lagi."}),503)
        };
    }
    // No login, writes or private records in the pilot.
    json_status(serde_json::json!({"error":"Layanan belum tersedia pada lingkungan migrasi."}), 503)
}
