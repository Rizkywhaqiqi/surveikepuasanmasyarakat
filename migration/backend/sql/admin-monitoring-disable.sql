UPDATE skm.viewer_accounts SET enabled=false,session_version=session_version+1 WHERE username='monitoring' RETURNING id::text
