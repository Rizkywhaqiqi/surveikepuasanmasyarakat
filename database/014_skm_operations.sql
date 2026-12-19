BEGIN;
CREATE TABLE skm.operation_log(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 actor_role text NOT NULL, actor bigint NOT NULL, operation text NOT NULL, target text NOT NULL
);
REVOKE ALL ON skm.operation_log FROM PUBLIC;
GRANT SELECT ON skm.operation_log TO skm_v2_prod_manage_rw;
CREATE FUNCTION skm.manage_access(op text, who text, uid bigint, target_id bigint, uname text, newpass text, oldpass text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE result bigint; current_hash text; label text;
BEGIN
 IF uid IS NULL OR who IS NULL OR who NOT IN ('admin','viewer') OR op IS NULL THEN RETURN NULL; END IF;
 IF who='admin' THEN
  SELECT password INTO current_hash FROM public.admin WHERE id=uid FOR UPDATE;
 ELSE
  SELECT password INTO current_hash FROM skm.viewer_accounts WHERE id=uid AND enabled FOR UPDATE;
 END IF;
 IF current_hash IS NULL OR (who='viewer' AND op<>'password') THEN RETURN NULL; END IF;
 IF op IN ('password','create','reset') AND (newpass IS NULL OR length(newpass)<12 OR octet_length(newpass)>72) THEN RETURN NULL; END IF;
 IF op='password' THEN
  current_hash:='$2a$'||substring(btrim(current_hash) from 5);
  IF oldpass IS NULL OR octet_length(oldpass)>72 OR oldpass=newpass OR public.crypt(oldpass,current_hash) IS DISTINCT FROM current_hash THEN RETURN NULL; END IF;
  IF who='admin' THEN
   UPDATE public.admin SET password=public.crypt(newpass,public.gen_salt('bf',10)) WHERE id=uid RETURNING id INTO result;
  ELSE
   UPDATE skm.viewer_accounts SET password=public.crypt(newpass,public.gen_salt('bf',10)),session_version=session_version+1 WHERE id=uid RETURNING id INTO result;
  END IF;
 ELSIF op='create' THEN
  IF uname IS NULL OR uname !~ '^[a-z0-9][a-z0-9_.-]{2,39}$' OR EXISTS(SELECT FROM public.admin WHERE lower(username)=uname) THEN RETURN NULL; END IF;
  INSERT INTO skm.viewer_accounts(username,password) VALUES(uname,public.crypt(newpass,public.gen_salt('bf',10))) ON CONFLICT DO NOTHING RETURNING id INTO result;
 ELSIF op IN ('suspend','enable','reset') THEN
  UPDATE skm.viewer_accounts SET session_version=session_version+1,
   enabled=CASE WHEN op='reset' THEN enabled ELSE op='enable' END,
   password=CASE WHEN op='reset' THEN public.crypt(newpass,public.gen_salt('bf',10)) ELSE password END
  WHERE id=target_id RETURNING id INTO result;
 ELSIF op='cancel' THEN
  DELETE FROM skm.activation WHERE id=target_id AND effective_at>clock_timestamp() RETURNING id,version::text||' · '||effective_at::text INTO result,label;
 END IF;
 IF result IS NOT NULL THEN
  INSERT INTO skm.operation_log(actor_role,actor,operation,target) VALUES(who,uid,op,coalesce(label,result::text));
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION skm.manage_access(text,text,bigint,bigint,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION skm.manage_access(text,text,bigint,bigint,text,text,text) TO skm_v2_prod_manage_rw;
COMMIT;
