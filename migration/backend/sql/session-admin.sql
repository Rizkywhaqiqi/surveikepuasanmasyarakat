SELECT 1::text FROM public.admin WHERE id=$1::bigint AND encode(sha256(convert_to(password,'UTF8')),'hex')=$2
