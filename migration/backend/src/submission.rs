// Validation primitives ported from the old submission API. No database writes.
use serde_json::Value;
use std::collections::HashSet;

pub fn validate_answers(questions: &Value, answers: &Value) -> bool {
    let (Some(questions), Some(answers))=(questions.as_array(),answers.as_object()) else {return false;};
    let mut seen=HashSet::new();
    if questions.is_empty() || questions.len()>100 {return false;}
    for question in questions {
        let Some(code)=question["code"].as_str() else {return false;};
        if !seen.insert(code) {return false;}
        let answer=answers.get(code);
        match question["type"].as_str() {
            Some("text") => if answer.is_some_and(|v|v.as_str().is_none_or(|s|s.encode_utf16().count()>2000)) {return false;},
            Some(kind @ ("rating4"|"rating10")) => {
                let max=if kind=="rating4" {4.0} else {10.0};
                let Some(n)=answer.and_then(Value::as_f64) else {return false;};
                if n.fract()!=0.0 || !(1.0..=max).contains(&n) {return false;}
            }
            _=>return false,
        }
    }
    answers.keys().all(|code|seen.contains(code.as_str()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn questions()->Value {
        json!([{"code":"r","type":"rating4"},{"code":"r10","type":"rating10"},{"code":"comment","type":"text"}])
    }
    #[test] fn accepts_integer_ratings_and_optional_text() {
        assert!(validate_answers(&questions(),&json!({"r":4,"r10":10})));
        assert!(validate_answers(&questions(),&json!({"r":1.0,"r10":9,"comment":"Bagus"})));
    }
    #[test] fn rejects_missing_ratings_and_invalid_values() {
        for invalid in [json!({"r":0,"r10":8}), json!({"r":4.1,"r10":8}),json!({"r":4,"r10":11}),
                        json!({"r":"4","r10":10}),json!({"r":4}),json!({"r":4,"r10":8,"comment":null}),
                        json!({"r":4,"r10":8,"extra":"no"}),json!({"r":4,"r10":8,"comment":"x".repeat(2001)})] {
            assert!(!validate_answers(&questions(),&invalid));
        }
    }
}
