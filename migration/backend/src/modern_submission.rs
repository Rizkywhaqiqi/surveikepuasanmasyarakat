use serde_json::{Value,json,Map};
use std::collections::HashSet;
use crate::{legacy_submission::valid_date,submission::validate_answers};
pub const SQL:&str=include_str!("../sql/modern-submission.sql");

fn len(s:&str)->usize{s.encode_utf16().count()}
fn bounded(v:&Value,max:usize)->bool{v.as_str().is_some_and(|s|!s.trim().is_empty()&&len(s)<=max)}
fn core_type(k:&str)->Option<&'static str>{match k{
 "unit"|"service_type"|"education"|"occupation"=>Some("select"),"service_date"=>Some("date"),"age"=>Some("number"),
 "name"=>Some("text"),"email"=>Some("email"),"phone"=>Some("tel"),"disability"=>Some("multiselect"),_=>None}}
fn choice_kind(t:&str)->bool{matches!(t,"select"|"radio"|"multiselect")}
fn max_code(k:&str)->Option<u32>{match k{"education"=>Some(8),"occupation"=>Some(11),"disability"=>Some(4),_=>None}}
pub fn validate_fields(v:&Value)->bool{
 let Some(fields)=v.as_array()else{return false};
 if !(2..=60).contains(&fields.len()){return false}
 let mut keys=HashSet::new();
 for f in fields{
  let (Some(k),Some(t),Some(_),Some(_),Some(opts))=(f["key"].as_str(),f["type"].as_str(),f["visible"].as_bool(),f["required"].as_bool(),f["options"].as_array())else{return false};
  if k.is_empty()||k.len()>50||!k.as_bytes()[0].is_ascii_lowercase()||!k.bytes().all(|c|c.is_ascii_lowercase()||c.is_ascii_digit()||c==b'_')||matches!(k,"constructor"|"prototype"|"__proto__")||!keys.insert(k)||!bounded(&f["label"],150){return false}
  if !matches!(t,"text"|"number"|"date"|"email"|"tel"|"select"|"multiselect"|"textarea"|"radio")||core_type(k).is_some_and(|x|x!=t)||opts.len()>100{return false}
  let mut vals=HashSet::new();
  for o in opts{
   if !bounded(&o["value"],150)||!bounded(&o["label"],150){return false}
   let s=o["value"].as_str().unwrap();
   if s.trim()!=s || (choice_kind(t)&&!vals.insert(s)){return false}
   if let Some(max)=max_code(k){if !s.bytes().all(|b|b.is_ascii_digit())||!s.parse::<u32>().is_ok_and(|n|(1..=max).contains(&n)){return false}}
  }
  if choice_kind(t)&&opts.is_empty(){return false}
  if matches!(k,"unit"|"service_date")&&(f["visible"]!=true||f["required"]!=true){return false}
 }
 if let Some(service)=fields.iter().find(|f|f["key"]=="service_type"){
  let Some(unit)=fields.iter().find(|f|f["key"]=="unit")else{return false};
  if service["required"]!=true||service["visible"]!=true{return false}
  let u=unit["options"].as_array().unwrap();let c=service["options"].as_array().unwrap();
  if c.iter().any(|o|!o["parent"].is_string()||!u.iter().any(|p|p["value"]==o["parent"]))||u.iter().any(|p|!c.iter().any(|o|o["parent"]==p["value"])){return false}
 }
 keys.contains("unit")&&keys.contains("service_date")
}
// Matches the legacy Zod email pattern for ASCII addresses.
fn email(s:&str)->bool{
 let Some((local,domain))=s.split_once('@')else{return false};
 let common=|b:u8|b.is_ascii_alphanumeric()||matches!(b,b'_'|b'+'|b'-');
 if !local.bytes().last().is_some_and(common)||!local.split('.').all(|p|!p.is_empty()&&p.bytes().all(|b|common(b)||b==39)){return false}
 let parts=domain.split('.').collect::<Vec<_>>();
 parts.len()>=2&&parts.last().is_some_and(|p|p.len()>=2&&p.bytes().all(|b|b.is_ascii_alphabetic()))&&parts[..parts.len()-1].iter().all(|p|p.bytes().next().is_some_and(|b|b.is_ascii_alphanumeric())&&p.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'))
}
fn number(s:&str)->Option<f64>{
 let s=s.trim(); if s.is_empty(){return None}
 let n=if s.starts_with("0x")||s.starts_with("0X"){u64::from_str_radix(&s[2..],16).ok()? as f64}
 else if s.starts_with("0b")||s.starts_with("0B"){u64::from_str_radix(&s[2..],2).ok()? as f64}
 else if s.starts_with("0o")||s.starts_with("0O"){u64::from_str_radix(&s[2..],8).ok()? as f64}
 else{s.parse().ok()?}; n.is_finite().then_some(n)
}
fn allowed(f:&Value,s:&str)->bool{f["options"].as_array().unwrap().iter().any(|o|o["value"]==s)}
fn normalize(fields:&Value,raw:&Value,anonymous:bool)->Option<Map<String,Value>>{
 if !validate_fields(fields){return None}
 let raw=raw.as_object()?;
 // The original schema checks shape even for unknown/hidden values, then discards them.
 if raw.values().any(|v|!v.is_string()&&!v.as_array().is_some_and(|a|a.len()<=100&&a.iter().all(Value::is_string))){return None}
 let mut out=Map::new();
 for f in fields.as_array()?{
  if f["visible"]!=true{continue}
  let k=f["key"].as_str()?;let t=f["type"].as_str()?;
  if anonymous&&matches!(k,"name"|"email"|"phone"){continue}
  let v=raw.get(k);
  if v.is_none_or(|v|v==""||v.as_array().is_some_and(Vec::is_empty)){
   if f["required"]==true{return None}continue
  }
  let v=v?;
  if t=="multiselect"{
   let mut seen=HashSet::new();
   if !v.as_array()?.iter().all(|x|x.as_str().is_some_and(|s|seen.insert(s)&&allowed(f,s))){return None}
  }else{
   let s=v.as_str()?;
   if len(s)>if t=="textarea"{2000}else{150}{return None}
   if choice_kind(t)&&!allowed(f,s){return None}
   if t=="date"&&!valid_date(s){return None}
   if t=="email"&&!email(s){return None}
   if t=="number"&&number(s).is_none(){return None}
   if k=="age"&&!number(s).is_some_and(|n|n.fract()==0.0&&(1.0..=120.0).contains(&n)){return None}
   if k=="phone"&&len(s)>40{return None}
  }
  out.insert(k.to_owned(),v.clone());
 }
 if let Some(service)=fields.as_array()?.iter().find(|f|f["key"]=="service_type"&&f["visible"]==true){
  let unit=out.get("unit")?;let kind=out.get("service_type")?;
  if !service["options"].as_array()?.iter().any(|o|o["parent"]==*unit&&o["value"]==*kind){return None}
 }
 Some(out)
}
pub fn parameters(input:&Value,id:&str,version:u32,questions:&Value,fields:&Value,stored_questions:&str,stored_fields:Option<&str>)->Result<Vec<Value>,&'static str>{
 let err="Periksa biodata";
 if version==0||version>i32::MAX as u32||uuid::Uuid::parse_str(id).is_err(){return Err(err)}
 let anonymous=match input.get("anonymous"){None=>false,Some(v)=>v.as_bool().ok_or(err)?};
 let bio=normalize(fields,&input["biodata"],anonymous).ok_or(err)?;
 let answers=&input["answers"];if !validate_answers(questions,answers){return Err("Periksa jawaban")}
 let opt=|k:&str|bio.get(k).cloned().unwrap_or(Value::Null);
 let numeric=|k:&str,max:f64,min:f64|->Option<Value>{
  match bio.get(k){None=>Some(Value::Null),Some(v)=>{let n=number(v.as_str()?)?;(n.fract()==0.0&&(min..=max).contains(&n)).then(||json!(n as i64))}}
 };
 let mut dis=Vec::new();
 if let Some(v)=bio.get("disability"){for x in v.as_array().ok_or(err)?{dis.push(x.as_str().and_then(|s|s.parse::<u32>().ok()).filter(|n|(1..=4).contains(n)).ok_or(err)?.to_string());}}
 let mut stored=bio.clone();stored.insert("_anonymous".into(),json!(anonymous));
 Ok(vec![json!(id),json!(version),opt("name"),opt("email"),opt("phone"),opt("service_date"),numeric("age",120.0,1.0).ok_or(err)?,numeric("education",8.0,1.0).ok_or(err)?,numeric("occupation",11.0,1.0).ok_or(err)?,json!(format!("{{{}}}",dis.join(","))),json!(answers.to_string()),json!(format!("skm-v{version}")),opt("unit"),json!(Value::Object(stored).to_string()),json!(stored_questions),stored_fields.map_or(Value::Null,|s|json!(s))])
}
#[cfg(test)]
mod tests{
 use super::*;
 fn defaults()->Value{serde_json::from_str::<Value>(include_str!("../fixtures/legacy-config.json")).unwrap()["biodata"].clone()}
 fn q()->Value{json!([{"code":"r","type":"rating10"}])}
 fn sample()->Value{json!({"biodata":{"unit":"FARMASI","service_date":"2024-02-29","age":"23","education":"6","occupation":"1","disability":["1","4"],"email":"a+b@example.com","unknown":"ignored"},"answers":{"r":10}})}
 fn params(p:&Value,f:&Value)->Result<Vec<Value>,&'static str>{parameters(p,"00000000-0000-4000-8000-000000000001",2,&q(),f,"[]",None)}
 #[test]fn config_core_and_options(){let f=defaults();assert!(validate_fields(&f));let mut bad=f.clone();bad[0]["required"]=json!(false);assert!(!validate_fields(&bad));let mut bad=f.clone();bad[0]["options"][1]["value"]=bad[0]["options"][0]["value"].clone();assert!(!validate_fields(&bad));}
 #[test]fn modern_parameter_mapping(){let p=params(&sample(),&defaults()).unwrap();assert_eq!(p.len(),16);assert_eq!(p[9],"{1,4}");assert_eq!(p[11],"skm-v2");assert_eq!(p[6],23);assert!(!p[13].as_str().unwrap().contains("unknown"));}
 #[test]fn invalid_dynamic_values(){for (k,v) in [("age",json!("121")),("age",json!("0")),("email",json!("bad")),("disability",json!(["1","1"])),("service_date",json!("2025-02-29")),("unit",json!("x")),("education",json!("9"))]{let mut p=sample();p["biodata"][k]=v;assert!(params(&p,&defaults()).is_err(),"{k}");}}
 #[test]fn age_boundaries(){for age in ["1","120"]{let mut p=sample();p["biodata"]["age"]=json!(age);assert_eq!(params(&p,&defaults()).unwrap()[6],age.parse::<i32>().unwrap());}}
 #[test]fn expanded_v1_units_valid(){let sql=include_str!("../../../database/009_skm_v1_units.sql");let b:Value=serde_json::from_str(sql.split("$bio$").nth(1).unwrap()).unwrap();assert!(validate_fields(&b));let unit=b.as_array().unwrap().iter().find(|f|f["key"]=="unit").unwrap();assert_eq!(unit["options"].as_array().unwrap().len(),26);for o in unit["options"].as_array().unwrap(){let mut sample=sample();sample["biodata"]["unit"]=o["value"].clone();assert!(params(&sample,&b).is_ok());}}
 #[test]fn hierarchy_validates_parent(){let sql=include_str!("../../../database/010_skm_v1_service_hierarchy.sql");let b:Value=serde_json::from_str(sql.split("$bio$").nth(1).unwrap()).unwrap();assert!(validate_fields(&b));let services=b.as_array().unwrap().iter().find(|f|f["key"]=="service_type").unwrap();assert_eq!(services["options"].as_array().unwrap().len(),26);let mut p=sample();p["biodata"]["unit"]=json!("INSTALASI RAWAT JALAN");p["biodata"]["service_type"]=json!("POLI ANAK");assert!(params(&p,&b).is_ok());p["biodata"]["service_type"]=json!("ICU");assert!(params(&p,&b).is_err());p["biodata"].as_object_mut().unwrap().remove("service_type");assert!(params(&p,&b).is_err());}
 #[test]fn anonymous_omits_identity_and_requires_demographics(){
 let mut p=sample();p["anonymous"]=json!(true);p["biodata"]["name"]=json!("Private");p["biodata"]["phone"]=json!("123456");
 let mut f=defaults();for field in f.as_array_mut().unwrap(){if matches!(field["key"].as_str(),Some("name"|"email"|"phone")){field["required"]=json!(true)}}
 let result=params(&p,&f).unwrap();assert!(result[2..5].iter().all(Value::is_null));assert_eq!(result[6],23);assert_eq!(result[7],6);assert_eq!(result[8],1);assert_eq!(result[9],"{1,4}");
 let saved:Value=serde_json::from_str(result[13].as_str().unwrap()).unwrap();assert!(!saved.as_object().unwrap().contains_key("name"));assert!(!saved.as_object().unwrap().contains_key("email"));assert!(!saved.as_object().unwrap().contains_key("phone"));assert_eq!(saved["age"],"23");
 p["biodata"].as_object_mut().unwrap().remove("age");assert!(params(&p,&f).is_err());p["biodata"]["age"]=json!("23");p["biodata"]["service_date"]=json!("");assert!(params(&p,&f).is_err());
 }
 #[test]fn hidden_and_optional_fields(){let mut f=defaults();f[2]["visible"]=json!(false);let p=params(&sample(),&f).unwrap();assert!(p[6].is_null());assert!(!p[13].as_str().unwrap().contains("\"age\""));}
}

