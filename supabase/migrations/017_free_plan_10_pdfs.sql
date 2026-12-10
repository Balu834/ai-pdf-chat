-- Migration 017: raise the free-plan PDF limit from 3 to 10 (lifetime).
-- Same function as live, only the free limit changes. Keep in step with
-- FREE_PLAN.maxPdfs (lib/limits.js) and LIMITS.free.pdfs (lib/subscription.ts).
-- Safe to apply before the app change ships: the app checks its own limit first.

CREATE OR REPLACE FUNCTION public.insert_document_if_under_limit(p_user_id uuid, p_file_name text, p_file_url text, p_file_size integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_plan    text        := 'free';
  v_status  text        := 'inactive';
  v_expires timestamptz;
  v_grace   timestamptz;
  v_is_pro  boolean     := false;
  v_limit   int;
  v_count   int;
  v_id      uuid;
begin

  -- Guard: null user
  if p_user_id is null then
    raise exception 'NULL_USER_ID'
      using hint   = 'p_user_id cannot be null',
            detail = 'insert_document_if_under_limit received a null p_user_id';
  end if;

  -- Per-user advisory lock — prevents race-condition double-inserts
  perform pg_advisory_xact_lock(hashtext(p_user_id::text));

  -- Look up the user's plan
  select plan, subscription_status, pro_expires_at, grace_until
  into   v_plan, v_status, v_expires, v_grace
  from   public.user_plans
  where  user_id = p_user_id;

  if not found then
    -- Auto-provision a free row (trigger should have done this at signup)
    insert into public.user_plans (user_id, plan, subscription_status, updated_at)
    values (p_user_id, 'free', 'inactive', now())
    on conflict (user_id) do nothing;
    v_plan   := 'free';
    v_status := 'inactive';
  end if;

  -- Three-signal Pro check (mirrors lib/subscription.ts exactly):
  --   1. subscription_status = 'active'
  --   2. pro_expires_at > now()
  --   3. grace_until > now()
  v_is_pro := (v_plan = 'pro') and (
    v_status = 'active'
    or (v_expires is not null and v_expires > now())
    or (v_grace   is not null and v_grace   > now())
  );

  v_limit := case when v_is_pro then 100000 else 10 end;

  raise notice '[upload_gate] user=% plan=% is_pro=% limit=%',
    p_user_id, v_plan, v_is_pro, v_limit;

  -- Count existing documents
  select count(*) into v_count
  from   public.documents
  where  user_id = p_user_id;

  if v_count >= v_limit then
    raise exception 'LIMIT_EXCEEDED'
      using hint   = 'pdf_limit',
            detail = format(
              'user=%s doc_count=%s limit=%s plan=%s is_pro=%s',
              p_user_id, v_count, v_limit, v_plan, v_is_pro
            );
  end if;

  -- Insert the document
  insert into public.documents (user_id, file_name, file_url, file_size)
  values (p_user_id, p_file_name, p_file_url, p_file_size)
  returning id into v_id;

  raise notice '[upload_gate] SUCCESS doc_id=% user=%', v_id, p_user_id;
  return v_id;

end;
$function$;
