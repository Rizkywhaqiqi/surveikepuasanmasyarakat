use worker::*;
pub mod scoring;

fn json_status(body: serde_json::Value, status: u16) -> Result<Response> {
    let mut response = Response::from_json(&body)?.with_status(status);
    response.headers_mut().set("Cache-Control", "no-store")?;
    response.headers_mut().set("X-Content-Type-Options", "nosniff")?;
    Ok(response)
}

#[event(fetch)]
pub async fn main(req: Request, _env: Env, _ctx: Context) -> Result<Response> {
    let path = req.path();
    if req.method() == Method::Get && path == "/api/health" {
        return json_status(serde_json::json!({
            "ok": true, "service": "skm-pilot", "databaseReady": false,
            "productionReady": false
        }), 200);
    }
    // Until migration is complete, fail closed. Do not forward traffic to production
    // or accept credentials, submissions, or private data.
    json_status(serde_json::json!({
        "error": "Layanan belum tersedia pada lingkungan migrasi."
    }), 503)
}
