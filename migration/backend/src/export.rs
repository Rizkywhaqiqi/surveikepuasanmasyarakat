use worker::*;
use serde_json::{Value,json};
use crate::{auth,neon,report,json_status,session::Role};
const REPORT:&str=include_str!("../sql/report.sql");
fn fail(status:u16,msg:&str)->Result<Response>{json_status(json!({"error":msg}),status)}
fn row(v:&Value)->Option<Value>{serde_json::from_str(v["rows"].as_array()?.first()?.as_array()?.first()?.as_str()?).ok()}
fn quality(v:Option<f64>)->Value{
 let Some(n)=v.filter(|v|(24.9..=100.0).contains(v))else{return json!({"grade":"—","label":"Tidak tersedia"})};
 let n=(n*100.0).round()/100.0;let(g,l)=if n>=88.31{("A","Sangat Baik")}else if n>=76.61{("B","Baik")}else if n>=65.0{("C","Kurang Baik")}else{("D","Tidak Baik")};json!({"grade":g,"label":l})
}
fn label(fields:&Value,kind:&str,v:&Value)->Value{
 fields.as_array().and_then(|f|f.iter().find(|x|x["key"]==kind)).and_then(|f|f["options"].as_array()).and_then(|o|o.iter().find(|x|x["value"]==*v)).map(|x|x["label"].clone()).unwrap_or_else(||v.clone())
}
pub(crate) fn rows_sql()->String{
 let prefix=REPORT.split_once("), searched AS (").expect("fixed report CTE").0;
 format!("{prefix}{}",include_str!("../sql/export-rows-tail.sql")).replace("$13","$11")
}
fn csv_cell(v:&Value)->String{
 let mut s=match v{Value::Null=>String::new(),Value::String(s)=>s.clone(),_=>v.to_string()};
 if s.starts_with(['\t','\r','\n'])||s.trim_start().starts_with(['=','+','@','-']){s.insert(0,39 as char)}
 format!("\"{}\"",s.replace('"',"\"\""))
}
fn period_title(p:&[Value],url:&Url)->String{
 let pairs:std::collections::HashMap<_,_>=url.query_pairs().into_owned().collect();
 let period=pairs.get("period").map(String::as_str).unwrap_or("");
 let start=p[3].as_str().unwrap_or("");let end=p[4].as_str().unwrap_or("");
 if start.is_empty(){return "Seluruh Periode".into()}
 let year=&start[..4];let month=start[5..7].parse::<usize>().unwrap_or(1);
 let months=["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
 match period{
 "year"|"tahunan"=>format!("Tahun {year}"),
 "month"|"bulanan"=>format!("Bulan {} Tahun {year}",months[month-1]),
 "q1"|"q2"|"q3"|"q4"|"triwulan1"|"triwulan2"|"triwulan3"|"triwulan4"=>format!("Triwulan {} Tahun {year}",["I","II","III","IV"][(month-1)/3]),
 "custom"=>{
  let human=|iso:&str|->String{let mut a=iso.split('-');let y=a.next().unwrap_or("");let m=a.next().and_then(|s|s.parse::<usize>().ok()).filter(|m|(1..=12).contains(m));let d=a.next().and_then(|s|s.parse::<u32>().ok());match(m,d){(Some(m),Some(d))=>format!("{d} {} {y}",months[m-1]),_=>iso.to_owned()}};
  format!("Periode {} sampai {}",human(pairs.get("start").map(String::as_str).unwrap_or(start)),human(pairs.get("end").map(String::as_str).unwrap_or(end)))
 },
 _=>format!("Semester {} Tahun {year}",if month<=6{"I"}else{"II"})
 }
}
fn display_names(data:&mut Value){
 let fields=data["fields"].clone();
 for key in ["rows","services","units"]{
  for r in data[key].as_array_mut().into_iter().flatten(){
   for kind in ["unit","service_type"]{if r[kind].is_string(){r[kind]=label(&fields,kind,&r[kind]);}}
  }
 }
}
fn payload(data:&Value,format:&str,p:&[Value],url:&Url,viewer:bool)->Value{
 let legacy=data["version"]==0;
 let category=if legacy{quality(data["index"].as_f64())}else{Value::Null};
 let elements=data["elements"].as_array().cloned().unwrap_or_default();
 let avg=(!elements.is_empty()).then(||elements.iter().try_fold(0.0,|sum,e|Some(sum+e["mean"].as_f64()?)).map(|s|s/elements.len() as f64)).flatten();
 let period=period_title(p,url);let unit=p[5].as_str().unwrap_or("");let service=p[12].as_str().unwrap_or("");
 let method=if legacy{"Historis: bobot 0,111 per unsur x 25"}else{"Deskriptif: bobot sama per kelompok, bukan IKM resmi"};
 let mut summary=json!([["Versi",format!("SKM v.{}",data["version"])],["Periode pelayanan",period],["Unit",if unit.is_empty(){"Semua unit"}else{unit}],["Responden",data["total"]],["Lengkap untuk indeks",data["valid"]],["Indeks",data["index"]],["Mutu",category["grade"].as_str().unwrap_or("Deskriptif")],["Kinerja",category["label"].as_str().unwrap_or("Belum ditetapkan")],["Rata-rata unsur",avg],["Kritik dan saran",data["comments"]],["Metode",method]]);
 if !service.is_empty(){summary.as_array_mut().unwrap().insert(3,json!(["Jenis layanan",service]));}
 let mut erows=vec![json!(["Unsur","Rata-rata","Konversi","NRR","Kategori"])];
 for e in &elements{erows.push(json!([e["name"],e["mean"],e["converted"],e["mean"].as_f64().map(|v|v*if legacy{0.111}else{1.0/elements.len() as f64}),if legacy{quality(e["converted"].as_f64())["label"].clone()}else{json!("Deskriptif")}]))}
 let questions=data["questions"].as_array().cloned().unwrap_or_default().into_iter().filter(|q|q["type"]!="text").collect::<Vec<_>>();
 let mut raw_header=vec![json!("ID responden"),json!("Tanggal"),json!("Unit"),json!("Usia"),json!("Jenis kelamin"),json!("Pendidikan"),json!("Pekerjaan")];
 let hierarchy=data["fields"].as_array().is_some_and(|fs|fs.iter().any(|f|f["key"]=="service_type"));if hierarchy{raw_header.insert(3,json!("Jenis layanan"));}
 let mut dictionary=vec![json!(["Kolom","Kode","Kelompok","Pertanyaan"])];
 for(i,q)in questions.iter().enumerate(){raw_header.push(json!(format!("Q{} [{}]",i+1,q["code"].as_str().unwrap_or(""))));dictionary.push(json!([format!("Q{}",i+1),q["code"],q["group"],q["text"]]))}raw_header.extend([json!("Skor"),json!("Identitas"),json!("Dikecualikan")]);
 let mut groups=[("gender","Jenis kelamin"),("age","Kelompok usia"),("education","Pendidikan"),("occupation","Pekerjaan"),("address","Domisili"),("unit","Unit pelayanan")].into_iter().filter(|(k,_)|!viewer||*k!="address").collect::<Vec<_>>();
 if !legacy {
  for f in data["fields"].as_array().into_iter().flatten(){
   let Some(k)=f["key"].as_str()else{continue};let Some(l)=f["label"].as_str()else{continue};if f["visible"]==true&&matches!(f["type"].as_str(),Some("select"|"radio"|"multiselect"))&&!["unit","age","gender","address","education","occupation","name","email","phone","service_date","nik","no_rm","medical_record_number"].contains(&k){groups.push((k,l))}
  }
 }
 let mut demo=Vec::new();let mut demographics=vec![json!(["Kelompok","Kategori","Jumlah","Persentase (%)"])];
 let total=data["total"].as_f64().unwrap_or(0.0);
 for(k,l)in &groups{for r in data["demography"].as_array().into_iter().flatten().filter(|r|r["kind"]==*k){let name=label(&data["fields"],k,&r["label"]);let n=r["total"].as_f64().unwrap_or(0.0);demo.push(json!({"kind":k,"label":name,"total":n}));demographics.push(json!([l,name,n,if total>0.0{n/total*100.0}else{0.0}]))}}
 let mut units=vec![json!(["Unit","Responden","Lengkap untuk indeks","Indeks"])];
 for r in data["units"].as_array().into_iter().flatten(){units.push(json!([r["unit"],r["total"],r["valid"],r["index"]]))}
 let mut services=vec![json!(["Unit/Instalasi","Jenis layanan","Responden","Lengkap untuk indeks","Indeks"])];for r in data["services"].as_array().into_iter().flatten(){services.push(json!([r["unit"],r["service_type"],r["total"],r["valid"],r["index"]]));}
 json!({"snapshot":data["snapshot"],"format":format,"version":data["version"],"legacy":legacy,"unit":unit,"period":period,"method":method,"category":category,
 "m":{"index":data["index"],"avg":avg,"total":data["total"],"valid":data["valid"],"comments":data["comments"],"elements":elements},
 "summary":summary,"elements":erows,"base":format!("laporan-skm-v{}-{}",data["version"],p[3].as_str().unwrap_or("semua-periode")),
 "heat":data["units"],"distribution":data["distribution"],"service":service,"hierarchy":hierarchy,"questions":questions,"rawHeader":raw_header,"records":[],"raw":[],"demo":demo,"groups":groups,"demographics":demographics,"units":units,"services":services,"feedback":[],"dictionary":dictionary,"monthly":data["trend"]})
}
pub async fn handle(req:&Request,env:&Env)->Result<Response>{
 let Some(identity)=auth::identity(req,env).await?else{return fail(401,"Silakan login.")};
 let limiter=env.get_binding::<RateLimiter>("REPORT_LIMITER")?;let key=req.headers().get("cf-connecting-ip")?.unwrap_or_else(||"unknown".into());
 if !limiter.limit(key).await?.success{return fail(429,"Terlalu banyak permintaan.")}
 let url=req.url()?;let pairs:std::collections::HashMap<_,_>=url.query_pairs().into_owned().collect();
 let get=|k:&str|pairs.get(k).map(String::as_str).unwrap_or("");
 let f=if get("format").is_empty(){"summary"}else{get("format")};
 if !matches!(f,"summary"|"raw"|"pdf"|"full"|"xlsx"){return fail(400,"Format tidak valid.")}
 let Some(mut p)=report::params(&url,&report::js_sys_date())else{return fail(400,"Filter tidak valid.")};
 let db=env.secret("PILOT_REPORT_DATABASE_URL")?.to_string();let host=env.var("PILOT_DATABASE_HOST")?.to_string();
 let part=get("part");
 if !part.is_empty(){
  if !matches!(f,"raw"|"full"|"xlsx")||!matches!(part,"records"|"feedback")||(part=="feedback"&&f!="xlsx")||p[9].is_null()||p[0].is_null(){return fail(400,"Bagian atau snapshot tidak valid.")}
  let cursor=if get("cursor").is_empty(){0}else{match get("cursor").parse::<i64>(){Ok(n) if n>=0=>n,_=>return fail(400,"Cursor tidak valid.")}};
  p[6]=json!(part);p[7]=json!(cursor);p[8]=json!(500);p[10]=p[12].clone();p.truncate(11);
  let raw=neon::query(&db,&host,&rows_sql(),&p).await.map_err(|_|Error::RustError("Export unavailable".into()))?;
  let mut data=row(&raw).ok_or_else(||Error::RustError("Invalid export rows".into()))?;
  display_names(&mut data);
  let source=data["rows"].as_array().ok_or_else(||Error::RustError("Invalid row list".into()))?;
  let questions=data["questions"].as_array().ok_or_else(||Error::RustError("Invalid questions".into()))?;
  let rows:Vec<Value>=source.iter().map(|r|if part=="feedback"{json!([r["id"],r["date"],r["unit"],r["service_type"],r["score"],r["comment"]])}else if f=="full"{json!({"id":r["id"],"date":r["date"],"unit":r["unit"],"service_type":r["service_type"],"answers":r["answers"]})}else{
   let mut cells=vec![r["id"].clone(),r["date"].clone(),r["unit"].clone(),r["age"].clone(),r["gender"].clone(),label(&data["fields"],"education",&r["education"]),label(&data["fields"],"occupation",&r["occupation"])];
   if data["fields"].as_array().is_some_and(|fs|fs.iter().any(|f|f["key"]=="service_type")){cells.insert(3,r["service_type"].clone());}
   for q in questions.iter().filter(|q|q["type"]!="text"){cells.push(q["code"].as_str().map(|k|r["answers"][k].clone()).unwrap_or(Value::Null))}cells.extend([r["score"].clone(),r["privacy"].clone(),json!(if r["excluded"]==true{"Ya"}else{"Tidak"})]);json!(cells)
  }).collect();
  let next=if source.len()==500{source.last().unwrap()["cursor"].clone()}else{Value::Null};
  return json_status(json!({"rows":rows,"next":next}),200)
 }
 // Freeze selection at maximum ID before paged download; preserve version on each request.
 p[6]=json!("analytics");p[7]=json!("");p[8]=json!(0);
 let mut data=neon::report(&db,&host,&p).await.map_err(|_|Error::RustError("Export unavailable".into()))?;
 report::metrics(&mut data).ok_or_else(||Error::RustError("Invalid metrics".into()))?;
 display_names(&mut data);
 p[5]=label(&data["fields"],"unit",&p[5]);p[12]=label(&data["fields"],"service_type",&p[12]);
 let out=payload(&data,f,&p,&url,identity.role==Role::Viewer);
 if f=="summary"{
  let mut rows=out["summary"].as_array().cloned().unwrap_or_default();rows.push(json!([]));rows.extend(out["elements"].as_array().cloned().unwrap_or_default());
  let csv="\u{feff}".to_owned()+&rows.iter().map(|r|r.as_array().unwrap().iter().map(csv_cell).collect::<Vec<_>>().join(",")).collect::<Vec<_>>().join("\r\n");
  let mut result=Response::ok(csv)?;result.headers_mut().set("Content-Type","text/csv; charset=utf-8")?;result.headers_mut().set("Content-Disposition",&format!("attachment; filename=\"{}-ringkasan.csv\"",out["base"].as_str().unwrap_or("laporan")))?;result.headers_mut().set("Cache-Control","private, no-store")?;result.headers_mut().set("X-Content-Type-Options","nosniff")?;return Ok(result)
 }
 json_status(out,200)
}
#[cfg(test)]mod tests{use super::*;#[test]fn csv_formula_guard(){assert_eq!(csv_cell(&json!("=1+1")),"\"'=1+1\"");assert_eq!(csv_cell(&json!("  +test")),"\"'  +test\"");assert_eq!(csv_cell(&json!("a\"b")),"\"a\"\"b\"");}#[test]fn quality_rounding(){assert_eq!(quality(Some(88.306))["grade"],"A");assert_eq!(quality(Some(76.60))["grade"],"C")}}

