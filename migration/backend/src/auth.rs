use worker::*;
use serde_json::{Value,json};
use futures_util::StreamExt;
use crate::{neon,session::{self,Identity,Role},json_status};

fn fail(s:&str,status:u16)->Result<Response>{json_status(json!({"error":s}),status)}
fn parse_credentials(text:&str)->Option<(String,String)>{
 let mut u=None;let mut p=None;
 for (k,v) in Url::parse(&format!("https://invalid.local/?{}",text)).ok()?.query_pairs(){
  match k.as_ref(){"username" if u.is_none()=>u=Some(v.trim().to_owned()),"password" if p.is_none()=>p=Some(v.into_owned()),"username"|"password"=>return None,_=>{}}
 }
 let(u,p)=(u?,p?);
 (!u.is_empty()&&u.encode_utf16().count()<=50&&!p.is_empty()&&p.len()<=72).then_some((u,p))
}
fn origin(req:&Request)->Result<bool>{Ok(req.headers().get("origin")?.as_deref()==Some(req.url()?.origin().ascii_serialization().as_str()))}
fn auth_config(env:&Env)->Result<(String,String,String)>{
 Ok((env.secret("PILOT_AUTH_DATABASE_URL")?.to_string(),env.var("PILOT_DATABASE_HOST")?.to_string(),env.secret("PILOT_SESSION_SECRET")?.to_string()))
}
pub async fn login(mut req:Request,env:&Env)->Result<Response>{
 if !origin(&req)?{return fail("Permintaan tidak diizinkan. Buka ulang halaman login.",403)}
 let limiter=env.get_binding::<RateLimiter>("LOGIN_LIMITER")?;
 let key=req.headers().get("cf-connecting-ip")?.unwrap_or_else(||"unknown".into());
 if !limiter.limit(key).await?.success{return fail("Terlalu banyak percobaan login. Coba lagi dalam satu menit.",429)}
 if !req.headers().get("content-type")?.is_some_and(|s|s.split(';').next()==Some("application/x-www-form-urlencoded")){return fail("Periksa username dan password.",400)}
 let mut body=Vec::new();let mut stream=req.stream()?;
 while let Some(chunk)=stream.next().await{let c=chunk?;if c.len()>8192usize.saturating_sub(body.len()){return fail("Permintaan terlalu besar.",413)}body.extend_from_slice(&c);}
 let Some((u,p))=std::str::from_utf8(&body).ok().and_then(parse_credentials)else{return fail("Periksa username dan password.",400)};
 let(db,host,secret)=auth_config(env)?;
 let result=neon::login(&db,&host,&u,&p).await.map_err(|_|Error::RustError("Pilot login unavailable".into()))?;
 let Some(identity)=result else{return fail("Username atau password tidak sesuai.",401)};
 let t=session::sign(&secret,&identity,Date::now().as_millis()/1000).ok_or_else(||Error::RustError("Invalid session config".into()))?;
 let mut response=json_status(json!({"ok":true}),200)?;
 response.headers_mut().set("Set-Cookie",&format!("skm_session={t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800"))?;
 Ok(response)
}
pub async fn identity(req:&Request,env:&Env)->Result<Option<Identity>>{
 let Some(cookie)=req.headers().get("cookie")?else{return Ok(None)};
 let Some(t)=session::cookie_token(&cookie)else{return Ok(None)};
 let(db,host,secret)=auth_config(env)?;
 let Some(i)=session::verify(&secret,t,Date::now().as_millis()/1000)else{return Ok(None)};
 let valid=neon::check_identity(&db,&host,&i).await.map_err(|_|Error::RustError("Pilot identity unavailable".into()))?;
 Ok(valid.then_some(i))
}
pub async fn whoami(req:&Request,env:&Env)->Result<Response>{
 let Some(i)=identity(req,env).await?else{return fail("Silakan login.",401)};
 json_status(json!({"id":i.id,"role":match i.role{Role::Admin=>"admin",Role::Viewer=>"viewer"}}),200)
}
pub fn logout(req:&Request)->Result<Response>{
 if !origin(req)?{return Ok(Response::empty()?.with_status(403))}
 let mut response=Response::empty()?.with_status(303);
 response.headers_mut().set("Location","/admin/login")?;
 response.headers_mut().set("Cache-Control","no-store")?;
 response.headers_mut().set("Set-Cookie","skm_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0")?;
 Ok(response)
}
pub fn decode_login(raw:&Value)->Option<Identity>{
 let rows=raw["rows"].as_array()?;
 if rows.len()!=1{return None}
 let r=rows[0].as_array()?;if r.len()!=4{return None}
 Some(Identity{id:r[0].as_str()?.to_owned(),role:match r[1].as_str()?{"admin"=>Role::Admin,"viewer"=>Role::Viewer,_=>return None},sv:r[2].as_str()?.parse().ok()?,av:r[3].as_str().map(str::to_owned)})
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]fn credentials_form(){assert_eq!(parse_credentials("username=+test+&password=a%2Bb%26c"),Some(("test".into(),"a+b&c".into())));assert!(parse_credentials("username=x&username=y&password=z").is_none());assert!(parse_credentials(&format!("username=x&password={}","a".repeat(73))).is_none());}
 #[test]fn roles_from_sql(){assert!(decode_login(&json!({"rows":[[null,null,null,null]]})).is_none());assert_eq!(decode_login(&json!({"rows":[["1","viewer","2",null]]})).unwrap().role,Role::Viewer);assert!(decode_login(&json!({"rows":[["1","owner","2",null]]})).is_none());}
}
