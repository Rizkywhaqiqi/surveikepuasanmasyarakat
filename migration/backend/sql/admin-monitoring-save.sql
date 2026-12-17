INSERT INTO skm.viewer_accounts(username,password)
SELECT 'monitoring',public.crypt($1,public.gen_salt('bf',10))
WHERE NOT EXISTS(SELECT FROM public.admin WHERE username='monitoring')
ON CONFLICT(username) DO UPDATE SET password=EXCLUDED.password,enabled=true,session_version=skm.viewer_accounts.session_version+1
RETURNING id::text
