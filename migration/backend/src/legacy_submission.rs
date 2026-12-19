use serde_json::{Value, json};
use crate::submission::validate_answers;

pub const SQL: &str = include_str!("../sql/legacy-submission.sql");
const LEGACY: &str = include_str!("../fixtures/legacy-config.json");
const UNITS: &[&str] = &["RANAP BEDAH ANAK","RANAP PENYAKIT DALAM","NIFAS","VK","RADIOLOGI","RAWAT JALAN","FARMASI"];
const EDUCATION: &[&str] = &["SD/MI","SMP/MTs/sederajat","SMA/SMK/sederajat","D1/D3","D4/S1","S2 atau lebih"];
const JOBS: &[&str] = &["PNS","TNI/POLRI","Pegawai Swasta","Wirausaha/Swasta","Pelajar/Mahasiswa","Lainnya"];
const ADDRESSES: &[&str] = &["Kepulauan Karimata","Pulau Maya","Seponti","Simpang Hilir","Sukadana","Teluk Batang","Luar Kota"];

pub fn valid_date(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len()!=10 || b[4]!=b'-' || b[7]!=b'-' || !b.iter().enumerate().all(|(i,c)| i==4 || i==7 || c.is_ascii_digit()) {return false;}
    let y=s[0..4].parse::<u32>().unwrap_or(0);
    let m=s[5..7].parse::<u32>().unwrap_or(0);
    let d=s[8..10].parse::<u32>().unwrap_or(0);
    let max=match m {1|3|5|7|8|10|12=>31,4|6|9|11=>30,2 if y%4==0 && (y%100!=0 || y%400==0)=>29,2=>28,_=>0};
    y>0 && d>0 && d<=max
}
fn choice<'a>(payload: &'a Value, key: &str, allowed: &[&str]) -> Option<&'a str> {
    let s=payload.get(key)?.as_str()?;
    allowed.contains(&s).then_some(s)
}
fn integer(v:&Value, lo:f64, hi:f64)->Option<i64>{
    let n=v.as_f64()?;
    (n.fract()==0.0 && (lo..=hi).contains(&n)).then_some(n as i64)
}

/// The caller MUST verify the signed survey token before providing its UUID.
/// Returns parameter values only, never constructs SQL from input.
/// The database independently rejects future service dates (Pontianak time).
pub fn parameters(input:&Value, token_id:&str)->Result<Vec<Value>, &'static str>{
    uuid::Uuid::parse_str(token_id).map_err(|_|"Sesi survei berakhir. Buka ulang kuesioner.")?;
    let invalid="Periksa biodata";
    let unit=choice(input,"unit",UNITS).ok_or(invalid)?;
    let date=input["service_date"].as_str().filter(|s|valid_date(s)).ok_or(invalid)?;
    let anonymous=match input.get("anonymous"){None=>false,Some(v)=>v.as_bool().ok_or(invalid)?};
    let profile=if anonymous{vec![Value::Null;5]}else{
        let age=integer(&input["age"],1.0,120.0).ok_or(invalid)?;
        let gender=choice(input,"gender",&["laki-laki","perempuan"]).ok_or(invalid)?;
        let education=choice(input,"education",EDUCATION).ok_or(invalid)?;
        let address=choice(input,"address",ADDRESSES).ok_or(invalid)?;
        let occupation=choice(input,"occupation",JOBS).ok_or(invalid)?;
        let disability=input["disability"].as_array().ok_or(invalid)?;
        if disability.len()>4 || disability.iter().any(|v|integer(v,1.0,4.0).is_none()){return Err(invalid);}
        vec![json!(age),json!(gender),json!(education),json!(address),json!(occupation)]
    };
    let config:Value=serde_json::from_str(LEGACY).map_err(|_|"Kuesioner belum siap")?;
    let answers=&input["answers"];
    if !validate_answers(&config["questions"],answers){return Err("Periksa jawaban");}
    let mut params=vec![json!(token_id),json!(unit),json!(date)];
    params.extend(profile);
    for i in 1..=9 {
        params.push(json!(integer(&answers[i.to_string()],1.0,4.0).ok_or("Periksa jawaban")?));
    }
    params.push(answers["comment"].as_str().filter(|s|!s.is_empty()).map_or(Value::Null, |s|json!(s)));
    Ok(params)
}

#[cfg(test)]
mod tests {
    use super::*;
    const ID:&str="00000000-0000-4000-8000-000000000001";
    fn payload()->Value{json!({"unit":"FARMASI","service_date":"2024-02-29","age":22,
        "gender":"perempuan","education":"D4/S1","address":"Sukadana","occupation":"PNS",
        "disability":[],"answers":{"1":4,"2":4,"3":4,"4":4,"5":4,"6":4,"7":4,"8":4,"9":4,"comment":"Oke"}})}
    #[test] fn exact_order_and_lengths(){
        let params=parameters(&payload(), ID).unwrap();
        assert_eq!(params.len(),18);
        assert_eq!(params[0],ID);assert_eq!(params[1],"FARMASI");assert_eq!(params[3],22);
        assert_eq!(params[17],"Oke");
    }
    #[test] fn anonymous_skips_personal_values_but_requires_service_and_answers(){
        let mut p=payload();p["anonymous"]=json!(true);
        let result=parameters(&p,ID).unwrap();assert!(result[3..8].iter().all(Value::is_null));
        for key in ["age","gender","education","address","occupation","disability"]{p.as_object_mut().unwrap().remove(key);}
        assert!(parameters(&p,ID).is_ok());
        let mut bad=p.clone();bad["unit"]=json!("invalid");assert!(parameters(&bad,ID).is_err());
        p["answers"].as_object_mut().unwrap().remove("9");assert!(parameters(&p,ID).is_err());
    }
    #[test] fn validates_biodata_and_calendar(){
        for (k,v) in [("age",json!(121)),("age",json!(0)),("unit",json!("unknown")),("gender",json!("unknown")),
                      ("service_date",json!("2026-02-29")),("education",json!("unknown")),("disability",json!([5]))] {
            let mut p=payload();p[k]=v;assert!(parameters(&p,ID).is_err(),"{k}");
        }
        for age in [1,120]{let mut p=payload();p["age"]=json!(age);assert_eq!(parameters(&p,ID).unwrap()[3],age);}
        assert!(valid_date("2000-02-29"));assert!(!valid_date("1900-02-29"));
        assert!(!valid_date("0000-01-01"));assert!(!valid_date("2026-04-31"));
    }
    #[test] fn keeps_feedback_as_parameter_and_rejects_incomplete_answers(){
        let mut p=payload();
        p["answers"]["comment"]=json!("'); DROP TABLE public.respondents; --");
        assert_eq!(parameters(&p,ID).unwrap()[17],p["answers"]["comment"]);
        p["answers"].as_object_mut().unwrap().remove("9");
        assert!(parameters(&p,ID).is_err());
    }
}

