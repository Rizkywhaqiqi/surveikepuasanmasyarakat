//! Compatibility with lib/history.ts::metrics. SQL remains responsible for
//! excluding incomplete responses and calculating per-question means.
pub fn index_from_element_means(means: &[Option<f64>], legacy: bool) -> Option<f64> {
    if means.is_empty() || (legacy && means.len() != 9) {
        return None;
    }
    let sum = means.iter().try_fold(0.0, |sum, mean| {
        let value = (*mean)?;
        (value.is_finite() && (1.0..=4.0).contains(&value)).then_some(sum + value)
    })?;
    let avg = sum / means.len() as f64;
    Some(avg * 25.0 * if legacy { means.len() as f64 * 0.111 } else { 1.0 })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn legacy_preserves_historical_rounded_weight() {
        let result = index_from_element_means(&[Some(4.0); 9], true).unwrap();
        assert!((result - 99.9).abs() < 1e-9);
    }
    #[test]
    fn modern_uses_equal_element_weights() {
        assert_eq!(index_from_element_means(&[Some(3.0), Some(4.0)], false), Some(87.5));
    }
    #[test]
    fn missing_or_invalid_elements_never_produce_a_score() {
        assert_eq!(index_from_element_means(&[], false), None);
        assert_eq!(index_from_element_means(&[Some(4.0), None], false), None);
        assert_eq!(index_from_element_means(&[Some(f64::NAN)], false), None);
        assert_eq!(index_from_element_means(&[Some(5.0)], false), None);
        assert_eq!(index_from_element_means(&[Some(4.0); 8], true), None);
    }
}
