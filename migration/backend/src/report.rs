use worker::*;
use serde_json::{json,Value};
use crate::{auth,neon,json_status,scoring};
const LEGACY:&str=include_str!("../fixtures/legacy-config.json");
const NAMES:[&str;9]=["Persyaratan","Sistem, Mekanisme, dan Prosedur","Waktu Penyelesaian","Biaya/Tarif","Produk Spesifikasi Jenis Pelayanan","Kompetensi Pelaksana","Perilaku Pelaksana","Sarana dan Prasarana","Penanganan Pengaduan, Saran dan Masukan"];
const INTEGRITY:[&str;5]=["Diskriminasi Layanan","Kecurangan Pelayanan","Penerimaan Di Luar Ketentuan","Pungutan Liar","Percaloan"];
fn days(y:u32,m:u32)->u32{match m{1|3|5|7|8|10|12=>31,4|6|9|11=>30,2 if y%4==0&&(y%100!=0||y%400==0)=>29,2=>28,_=>0}}
fn valid_date(s:&str)->Option<(u32,u32,u32)>{
 let b=s.as_bytes();if b.len()!=10||b[4]!=b'-'||b[7]!=b'-'||!b.iter().enumerate().all(|(i,c)|i==4||i==7||c.is_ascii_digit()){return None}
 let(y,m,d)=(s[..4].parse().ok()?,s[5..7].parse().ok()?,s[8..].parse().ok()?);
 (y>=1900&&y<=2100&&d>0&&d<=days(y,m)).then_some((y,m,d))
}
fn date(y:u32,m:u32,d:u32)->String{format!("{:04}-{:02}-{:02}",y+(m-1)/12,(m-1)%12+1,d)}
fn next_day(y:u32,m:u32,d:u32)->String{if d<days(y,m){date(y,m,d+1)}else{date(y,m+1,1)}}
pub(crate) fn params(url:&Url,today:&str)->Option<Vec<Value>>{
 let pairs:std::collections::HashMap<_,_>=url.query_pairs().into_owned().collect();
 let get=|k:&str|pairs.get(k).map(String::as_str).unwrap_or("");
 let (cy,cm,_)=valid_date(today)?;
 let y=get("year").parse::<u32>().ok().filter(|v|(1900..=2100).contains(v)).unwrap_or(cy);
 let m=get("month").parse::<u32>().ok().filter(|v|(1..=12).contains(v)).unwrap_or(cm);
 let period=if get("period").is_empty(){if cm<=6{"s1"}else{"s2"}}else{get("period")};
 let (start,end)=match period{
 "all"=>(None,None),
 "year"|"tahunan"=>(Some(date(y,1,1)),Some(date(y,13,1))),
 "month"|"bulanan"=>(Some(date(y,m,1)),Some(date(y,m+1,1))),
 "s1"|"semester1"=>(Some(date(y,1,1)),Some(date(y,7,1))),
 "s2"|"semester2"=>(Some(date(y,7,1)),Some(date(y,13,1))),
 "q1"|"triwulan1"=>(Some(date(y,1,1)),Some(date(y,4,1))),
 "q2"|"triwulan2"=>(Some(date(y,4,1)),Some(date(y,7,1))),
 "q3"|"triwulan3"=>(Some(date(y,7,1)),Some(date(y,10,1))),
 "q4"|"triwulan4"=>(Some(date(y,10,1)),Some(date(y,13,1))),
 "custom"=>{let a=get("start");let b=get("end");valid_date(a)?;let(by,bm,bd)=valid_date(b)?;if a>b{return None}(Some(a.to_owned()),Some(next_day(by,bm,bd)))},
 _=>return None};
 let version=if get("version").is_empty(){None}else{Some(get("version").parse::<i32>().ok().filter(|v|*v>=0)?)};
 let section=match get("tab"){""|"overview"=>"overview","analytics"=>"analytics","demography"=>"demography","elements"=>"analytics","units"=>"units","report"=>"report","respondents"=>"respondents","feedback"=>"feedback",_=>return None};
 let page=if get("page").is_empty(){1}else{get("page").parse::<u32>().ok().filter(|p|(1..=100000).contains(p))?};
 let size=match get("size"){"100"=>100u32,"50"=>50,_=>25};
 let snapshot=if get("snapshot").is_empty(){None}else{Some(get("snapshot").parse::<i64>().ok().filter(|n|*n>=0)?.to_string())};
 let legacy:Value=serde_json::from_str(LEGACY).ok()?;
 Some(vec![json!(version),json!(legacy["questions"].to_string()),json!(legacy["biodata"].to_string()),json!(start),json!(end),json!(get("unit").chars().take(150).collect::<String>()),json!(section),json!(get("q").trim().chars().take(150).collect::<String>()),json!((page-1)*size),json!(snapshot),json!(if matches!(get("sort"),"id"|"unit"|"age"|"education"|"occupation"|"score"){get("sort")}else{"date"}),json!(if get("dir")=="asc"{"asc"}else{"desc"}),json!(get("service_type").chars().take(150).collect::<String>()),json!(if matches!(get("status"),"new"|"progress"|"done"){get("status")}else{""}),json!(size),json!(false),json!(get("privacy")),json!(get("category"))])
}
pub(crate) fn metrics(data:&mut Value)->Option<()>{
 let legacy=data["version"].as_u64()?==0;
 let questions=data["questions"].as_array()?;
 let mut groups:Vec<(String,Vec<String>)>=Vec::new();
 for q in questions{
  if q["type"]!="rating4"{continue}
  let code=q["code"].as_str()?;let group=q["group"].as_str()?;
  if INTEGRITY.contains(&group){continue}
  let name=if legacy{*NAMES.get(code.parse::<usize>().ok()?.checked_sub(1)?)?}else{group};
  if let Some(g)=groups.iter_mut().find(|g|g.0==name){g.1.push(code.into())}else{groups.push((name.into(),vec![code.into()]))}
 }
 // Include configured units without submissions when reporting across all units.
 if data["unscoped"]==true {
  let options=data["fields"].as_array().and_then(|fs|fs.iter().find(|f|f["key"]=="unit")).map(|f|f["options"].clone()).unwrap_or(Value::Null);
  if let Some(rows)=data["units"].as_array_mut(){
   for o in options.as_array().into_iter().flatten(){
    if !rows.iter().any(|r|r["unit"]==o["value"]){rows.push(json!({"unit":o["value"],"total":0,"valid":0,"means":{}}));}
   }
  }
 }
 let elements:Vec<Value>=groups.iter().map(|(name,codes)|{
 let mean=codes.iter().try_fold(0.0,|sum,k|Some(sum+data["means"][k].as_f64()?)).map(|n|n/codes.len() as f64);
 json!({"name":name,"mean":mean,"converted":mean.map(|m|m*25.0)})
 }).collect();
 let means:Vec<Option<f64>>=elements.iter().map(|e|e["mean"].as_f64()).collect();
 data["index"]=json!(scoring::index_from_element_means(&means,legacy));data["elements"]=json!(elements);
 for kind in ["units","services"]{if let Some(units)=data[kind].as_array_mut(){
  for unit in units{
   let means:Vec<Option<f64>>=groups.iter().map(|(_,codes)|codes.iter().try_fold(0.0,|sum,k|Some(sum+unit["means"][k].as_f64()?)).map(|n|n/codes.len() as f64)).collect();
   unit["elements"]=json!(means);unit["index"]=json!(scoring::index_from_element_means(&means,legacy));if let Some(o)=unit.as_object_mut(){o.remove("means");}
  }
 }
 }
 Some(())
}
pub async fn dashboard(req:&Request,env:&Env)->Result<Response>{
 let Some(_)=auth::identity(req,env).await?else{return json_status(json!({"error":"Silakan login."}),401)};
 let limiter=env.get_binding::<RateLimiter>("REPORT_LIMITER")?;
 let key=req.headers().get("cf-connecting-ip")?.unwrap_or_else(||"unknown".into());
 if !limiter.limit(key).await?.success{return json_status(json!({"error":"Terlalu banyak permintaan."}),429)}
 let db=env.secret("PILOT_REPORT_DATABASE_URL")?.to_string();let host=env.var("PILOT_DATABASE_HOST")?.to_string();
 // Unparameterized old clients still receive their original submission-time semantics.
 let basis=match req.url()?.query_pairs().find(|(k,_)|k=="basis").as_ref().map(|(_,v)|v.as_ref()){Some("service")=>"service",None|Some("submitted")=>"submitted",_=>return json_status(json!({"error":"Dasar tanggal tidak valid."}),400)};
 let raw=neon::query(&db,&host,include_str!("../sql/dashboard.sql"),&[json!(basis)]).await.map_err(|_|Error::RustError("Dashboard unavailable".into()))?;
 let data:Value=raw["rows"][0][0].as_str().and_then(|s|serde_json::from_str(s).ok()).ok_or_else(||Error::RustError("Invalid dashboard".into()))?;
 json_status(data,200)
}
pub async fn handle(req:&Request,env:&Env)->Result<Response>{
 let Some(identity)=auth::identity(req,env).await?else{return json_status(json!({"error":"Silakan login."}),401)};
 let limiter=env.get_binding::<RateLimiter>("REPORT_LIMITER")?;
 let key=req.headers().get("cf-connecting-ip")?.unwrap_or_else(||"unknown".into());
 if !limiter.limit(key).await?.success{return json_status(json!({"error":"Terlalu banyak permintaan."}),429)}
 let date=js_sys_date();
 let Some(mut p)=params(&req.url()?,&date)else{return json_status(json!({"error":"Filter tidak valid."}),400)};
 let db=env.secret("PILOT_REPORT_DATABASE_URL")?.to_string();let host=env.var("PILOT_DATABASE_HOST")?.to_string();
 p[15]=json!(identity.role==crate::session::Role::Admin);
 let mut data=neon::report(&db,&host,&p).await.map_err(|_|Error::RustError("Pilot report unavailable".into()))?;
 if identity.role==crate::session::Role::Viewer{if let Some(rows)=data["demography"].as_array_mut(){rows.retain(|r|r["kind"]!="address")}if let Some(rows)=data["records"].as_array_mut(){for r in rows{if let Some(o)=r.as_object_mut(){o.remove("followup_note");}}}}
 metrics(&mut data).ok_or_else(||Error::RustError("Invalid pilot report".into()))?;
 json_status(data,200)
}
// Pontianak is UTC+7, no daylight saving time.
pub(crate) fn js_sys_date()->String{
 let d=worker::js_sys::Date::new(&worker::wasm_bindgen::JsValue::from_f64(worker::js_sys::Date::now()+7.0*3600000.0));
 format!("{:04}-{:02}-{:02}",d.get_utc_full_year(),d.get_utc_month()+1,d.get_utc_date())
}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn filters(){let p=params(&Url::parse("https://test.local/?period=custom&start=2024-02-29&end=2024-02-29").unwrap(),"2026-12-17").unwrap();assert_eq!(p[4],"2024-03-01");assert!(params(&Url::parse("https://test.local/?period=custom&start=2026-02-29&end=2026-03-01").unwrap(),"2026-12-17").is_none());let p=params(&Url::parse("https://test.local/").unwrap(),"2026-12-17").unwrap();assert_eq!(p[3],"2026-07-01");assert_eq!(p[4],"2027-01-01");}
 #[test]fn weighted_groups(){let mut d=json!({"version":1,"questions":[{"code":"a","type":"rating4","group":"A"},{"code":"b","type":"rating4","group":"A"},{"code":"c","type":"rating4","group":"B"},{"code":"d","type":"rating4","group":"Pungutan Liar"}],"means":{"a":4,"b":2,"c":4,"d":1}});metrics(&mut d).unwrap();assert_eq!(d["index"],87.5);}
}

