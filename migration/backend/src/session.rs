use base64::{engine::general_purpose::URL_SAFE_NO_PAD,Engine};
use hmac::{Hmac,Mac};
use sha2::Sha256;
use serde_json::{Value,json};
type Mac256=Hmac<Sha256>;
#[derive(Clone,Debug,PartialEq,Eq)]
pub enum Role{Admin,Viewer}
#[derive(Clone,Debug,PartialEq,Eq)]
pub struct Identity{pub id:String,pub role:Role,pub sv:u32,pub av:Option<String>}
fn role_name(role:&Role)->&'static str{match role{Role::Admin=>"admin",Role::Viewer=>"viewer"}}
fn valid(i:&Identity)->bool{
 !i.id.is_empty()&&i.id.bytes().all(|b|b.is_ascii_digit())&&i.id.parse::<i64>().is_ok_and(|n|n>0)
 &&match i.role{Role::Admin=>i.av.as_ref().is_some_and(|s|s.len()==64&&s.bytes().all(|b|b.is_ascii_hexdigit()&&!b.is_ascii_uppercase())),Role::Viewer=>i.av.is_none()}
}
pub fn sign(secret:&str,i:&Identity,now:u64)->Option<String>{
 if secret.encode_utf16().count()<32||!valid(i){return None}
 let h=URL_SAFE_NO_PAD.encode(br#"{"alg":"HS256"}"#);
 let mut claims=json!({"sub":i.id,"iss":"skm","aud":role_name(&i.role),"iat":now,"exp":now.checked_add(28800)?,"sv":i.sv});
 if let Some(av)=&i.av{claims["av"]=json!(av)}
 let b=URL_SAFE_NO_PAD.encode(claims.to_string());
 let data=format!("{h}.{b}");
 let mut mac=Mac256::new_from_slice(secret.as_bytes()).ok()?;mac.update(data.as_bytes());
 Some(format!("{data}.{}",URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())))
}
pub fn verify(secret:&str,t:&str,now:u64)->Option<Identity>{
 if secret.encode_utf16().count()<32||t.len()>4096{return None}
 let mut p=t.split('.');let(h,b,s)=(p.next()?,p.next()?,p.next()?);if p.next().is_some(){return None}
 let hval:Value=serde_json::from_slice(&URL_SAFE_NO_PAD.decode(h).ok()?).ok()?;
 if hval["alg"]!="HS256"||hval.get("crit").is_some()||hval.get("b64").is_some(){return None}
 let mut mac=Mac256::new_from_slice(secret.as_bytes()).ok()?;mac.update(format!("{h}.{b}").as_bytes());mac.verify_slice(&URL_SAFE_NO_PAD.decode(s).ok()?).ok()?;
 let v:Value=serde_json::from_slice(&URL_SAFE_NO_PAD.decode(b).ok()?).ok()?;
 if v["iss"]!="skm"||v["exp"].as_u64()?<=now||v.get("nbf").is_some_and(|x|x.as_u64().is_none_or(|n|n>now)){return None}
 let role=match v["aud"].as_str()?{"admin"=>Role::Admin,"viewer"=>Role::Viewer,_=>return None};
 let i=Identity{id:v["sub"].as_str()?.to_owned(),role,sv:u32::try_from(v["sv"].as_u64().unwrap_or(0)).ok()?,av:v["av"].as_str().map(str::to_owned)};
 valid(&i).then_some(i)
}
pub fn cookie_token(header:&str)->Option<&str>{
 let mut tokens=header.split(';').filter_map(|p|p.trim().split_once('=')).filter(|(k,_)|*k=="skm_session");
 let (_,v)=tokens.next()?;
 if tokens.next().is_some()||v.is_empty(){return None}Some(v)
}
#[cfg(test)]
mod tests{
 use super::*;
 const SECRET:&str="synthetic-session-secret-0123456789012345";
 fn admin()->Identity{Identity{id:"2".into(),role:Role::Admin,sv:0,av:Some("a".repeat(64))}}
 #[test]fn roles_expiration_tamper(){let a=admin();let t=sign(SECRET,&a,1000).unwrap();assert_eq!(verify(SECRET,&t,1001),Some(a));assert!(verify(SECRET,&t,29800).is_none());assert!(verify(SECRET,&format!("{t}x"),1001).is_none());let v=Identity{id:"3".into(),role:Role::Viewer,sv:2,av:None};assert_eq!(verify(SECRET,&sign(SECRET,&v,1000).unwrap(),1001),Some(v));}
 #[test]fn no_form_token_as_session(){let t=crate::token::sign_form(SECRET,0,"00000000-0000-4000-8000-000000000001",1000).unwrap();assert!(verify(SECRET,&t,1001).is_none());}
 #[test]fn reject_invalid_identity_and_duplicate_cookie(){let mut a=admin();a.av=None;assert!(sign(SECRET,&a,1000).is_none());assert_eq!(cookie_token("other=x; skm_session=abc"),Some("abc"));assert!(cookie_token("skm_session=a;skm_session=b").is_none());}
}
