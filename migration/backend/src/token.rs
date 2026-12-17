use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use hmac::{Hmac, Mac};
use sha2::Sha256;
use serde_json::{json, Value};

type HmacSha256 = Hmac<Sha256>;

pub fn sign_form(secret: &str, version: u32, jti: &str, now: u64) -> Option<String> {
    if secret.encode_utf16().count() < 32 || uuid::Uuid::parse_str(jti).is_err() { return None; }
    let header=URL_SAFE_NO_PAD.encode(br#"{"alg":"HS256"}"#);
    let claims=URL_SAFE_NO_PAD.encode(json!({
        "version":version,"jti":jti,"aud":"skm-form","iat":now,"exp":now.checked_add(7200)?
    }).to_string());
    let unsigned=format!("{header}.{claims}");
    let mut mac=HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    mac.update(unsigned.as_bytes());
    Some(format!("{unsigned}.{}",URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())))
}

pub fn verify_form(secret: &str, token: &str, now: u64) -> Option<(u32,String)> {
    if secret.encode_utf16().count()<32 || token.len()>2000 {return None;}
    let mut parts=token.split('.');
    let (head,body,sig)=(parts.next()?,parts.next()?,parts.next()?);
    if parts.next().is_some(){return None;}
    let header:Value=serde_json::from_slice(&URL_SAFE_NO_PAD.decode(head).ok()?).ok()?;
    if header["alg"]!="HS256" || header.get("crit").is_some() || header.get("b64").is_some(){return None;}
    let mut mac=HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    mac.update(format!("{head}.{body}").as_bytes());
    mac.verify_slice(&URL_SAFE_NO_PAD.decode(sig).ok()?).ok()?;
    let payload:Value=serde_json::from_slice(&URL_SAFE_NO_PAD.decode(body).ok()?).ok()?;
    if payload["aud"]!="skm-form" || payload["exp"].as_u64()?<=now
        || payload["nbf"].as_u64().is_some_and(|nbf| nbf>now){return None;}
    let version=u32::try_from(payload["version"].as_u64()?).ok()?;
    let id=payload["jti"].as_str()?;
    uuid::Uuid::parse_str(id).ok()?;
    Some((version,id.to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    const SECRET:&str="test-secret-not-for-production-0123456789";
    const ID:&str="00000000-0000-4000-8000-000000000001";
    #[test] fn independently_signed_token_is_accepted(){
        assert_eq!(verify_form(SECRET,"eyJhbGciOiJIUzI1NiJ9.eyJ2ZXJzaW9uIjowLCJqdGkiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEiLCJhdWQiOiJza20tZm9ybSIsImlhdCI6MTAwMCwiZXhwIjo4MjAwfQ.5AVggRKq_5mx88WXoFgYyh5VvKA8IUc7K9CaatJyF6E",1001),Some((0,ID.to_owned())));
    }
    #[test] fn signs_and_checks_expiry_and_tampering(){
        let token=sign_form(SECRET,2,ID,1000).unwrap();
        assert_eq!(verify_form(SECRET,&token,1001),Some((2,ID.to_owned())));
        assert!(verify_form(SECRET,&token,8200).is_none());
        assert!(verify_form("other-test-secret-not-for-production-012345",&token,1001).is_none());
        assert!(verify_form(SECRET,&format!("{token}A"),1001).is_none());
        assert!(sign_form("short",2,ID,1000).is_none());
    }
}
