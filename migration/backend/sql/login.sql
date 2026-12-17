WITH accounts AS MATERIALIZED (
   SELECT id::bigint AS id,password,'admin' AS role,0 AS session_version,encode(sha256(convert_to(password,'UTF8')),'hex') AS admin_version FROM public.admin WHERE username=$1
   UNION ALL SELECT id,password,'viewer' AS role,session_version,NULL::text AS admin_version FROM skm.viewer_accounts WHERE username=$1 AND enabled
  ), candidate AS MATERIALIZED (
   SELECT a.*,CASE WHEN btrim(a.password) ~ '^[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}$' THEN '$2a$'||substring(btrim(a.password) from 5) END AS normalized FROM accounts a WHERE (SELECT count(*) FROM accounts)=1
  ), check_hash AS MATERIALIZED (
   SELECT public.crypt($2,coalesce((SELECT normalized FROM candidate),'$2a$10$C6UzMDM.H6dfI/f/IKcEe.8.4S7Qe7nN.aLfi/V77wC0XQJ9VjG1S')) AS verified
  )
  SELECT c.id::text,c.role,c.session_version::text,c.admin_version FROM check_hash h LEFT JOIN candidate c ON h.verified=c.normalized
