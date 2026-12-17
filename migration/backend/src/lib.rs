use worker::*;
#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    Router::new().get("/api/health", |_, _| {
        let mut response = Response::from_json(&serde_json::json!({"ok":true,"service":"skm-pilot"}))?;
        response.headers_mut().set("Cache-Control","no-store")?;
        Ok(response)
    }).run(req, env).await
}
