SELECT 1::text FROM skm.viewer_accounts WHERE id=$1::bigint AND enabled AND session_version=$2::integer
