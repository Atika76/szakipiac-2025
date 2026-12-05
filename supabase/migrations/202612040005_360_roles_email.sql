begin;
grant select on public.sp360_roles to authenticated;
create policy sp360_roles_read on public.sp360_roles for select to authenticated using(user_id=auth.uid() or public.sp360_admin());
insert into public.sp360_roles(user_id,role) select id,'owner' from auth.users where id='757ddb50-ad50-4c3f-9478-4f79a65f8298' on conflict(user_id) do nothing;

create or replace function public.sp360_has_admin(p_user uuid default auth.uid()) returns boolean language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if p_user is distinct from auth.uid() and auth.role()<>'service_role' and not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 return exists(select 1 from public.sp360_roles where user_id=p_user and active);
end $$;
revoke all on function public.sp360_has_admin(uuid) from public,anon;
grant execute on function public.sp360_has_admin(uuid) to authenticated,service_role;
create or replace function public.is_szakipiac_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.sp360_admin()$$;
revoke all on function public.is_szakipiac_admin() from public;
grant execute on function public.is_szakipiac_admin() to anon,authenticated,service_role;

alter table public.sp360_settings add column admin_notification_email text;
alter table public.sp360_settings add column jobs_recipient_email text;
alter table public.sp360_settings add column support_email text;
alter table public.sp360_settings add column test_email text;
alter table public.sp360_settings add column verified_from_email text;
alter table public.sp360_settings add column verified_from_name text not null default 'SzakiPiac 360';
alter table public.sp360_settings add constraint sp360_email_format check(
 (admin_notification_email is null or admin_notification_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') and
 (jobs_recipient_email is null or jobs_recipient_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') and
 (support_email is null or support_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') and
 (test_email is null or test_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') and
 (verified_from_email is null or verified_from_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'));
-- Bootstrap from the existing owner's current confirmed address, never a fixed source string.
update public.sp360_settings s set admin_notification_email=u.email,jobs_recipient_email=u.email,test_email=u.email
from auth.users u join public.sp360_roles r on r.user_id=u.id where s.id and r.role='owner' and r.active and u.email_confirmed_at is not null;
alter table public.sp360_outbox add column email_to text;
alter table public.sp360_settings add constraint sp360_from_name_safe check(length(verified_from_name) between 1 and 100 and verified_from_name !~ E'[\r\n]');

-- Preserve any existing server-assigned admin role, never user-editable metadata.
do $$begin
 if exists(select 1 from information_schema.columns where table_schema='auth' and table_name='users' and column_name='raw_app_meta_data') then
  execute 'insert into public.sp360_roles(user_id,role) select id,''admin'' from auth.users where raw_app_meta_data->>''role''=''admin'' on conflict(user_id) do nothing';
 end if;
end $$;

create or replace function public.sp360_test_news(p_id uuid) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare n public.sp360_news;e uuid;dest text;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into n from public.sp360_news where id=p_id and status='draft';if n.id is null then raise exception 'draft_required';end if;
 select test_email into dest from public.sp360_settings where id;
 e:=public.sp360_emit(auth.uid(),'test_news','test-news:'||p_id||':'||gen_random_uuid(),jsonb_build_object('title','TESZT: '||n.title,'body',n.body,'news_id',n.id,'app_id',n.app_id,'version',n.version,'url','/admin360.html'),true);
 update public.sp360_outbox set email_to=dest where event_id=e and channel='email';
 return e;
end $$;

create or replace function public.sp360_public_contact() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$select jsonb_build_object('support_email',support_email) from public.sp360_settings where id$$;
revoke all on function public.sp360_public_contact() from public;
grant execute on function public.sp360_public_contact() to anon,authenticated;

create or replace function public.sp360_test_email() returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare dest text;e uuid;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select test_email into dest from public.sp360_settings where id;
 if dest is null then raise exception 'test_email_required';end if;
 e:=public.sp360_emit(auth.uid(),'test_email','test-email:'||gen_random_uuid(),jsonb_build_object('title','SzakiPiac 360 – tesztlevél','body','Az e-mail-beállítások ellenőrző üzenete.','url','/admin360.html'),true);
 update public.sp360_outbox set email_to=dest where event_id=e and channel='email';
 insert into public.sp360_audit(actor,action,target,after_data,reason) values(auth.uid(),'test_email',dest,jsonb_build_object('event_id',e),'Adminisztrátori tesztküldés');
 return e;
end $$;
revoke all on function public.sp360_test_email() from public,anon;
grant execute on function public.sp360_test_email() to authenticated;

create or replace function public.sp360_assign_admin(p_user uuid,p_role text,p_active boolean,p_reason text) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare oldrow jsonb;begin
 if not exists(select 1 from public.sp360_roles where user_id=auth.uid() and role='owner' and active) then raise exception 'owner_required' using errcode='42501';end if;
 perform pg_advisory_xact_lock(360,363);
 select to_jsonb(r) into oldrow from public.sp360_roles r where user_id=p_user for update;
 if oldrow->>'role'='owner' and (not p_active or p_role<>'owner') and (select count(*) from public.sp360_roles where role='owner' and active)<=1 then raise exception 'last_owner_protected';end if;
 if length(coalesce(p_reason,''))<3 then raise exception 'reason_required';end if;
 insert into public.sp360_roles(user_id,role,active) values(p_user,p_role,p_active) on conflict(user_id) do update set role=excluded.role,active=excluded.active;
 insert into public.sp360_audit(actor,action,target,before_data,after_data,reason) values(auth.uid(),'admin_role',p_user::text,oldrow,jsonb_build_object('role',p_role,'active',p_active),p_reason);
 return true;
end $$;
revoke all on function public.sp360_assign_admin(uuid,text,boolean,text) from public,anon;
grant execute on function public.sp360_assign_admin(uuid,text,boolean,text) to authenticated;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='hirdetesek' and policyname='Tulajdonosok es adminok torolhetnek') then alter policy "Tulajdonosok es adminok torolhetnek" on public."hirdetesek" USING ((public.sp360_admin() OR (( SELECT (auth.jwt() ->> 'email'::text)) = email))); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='hirdetesek' and policyname='hirdetesek_admin_delete') then alter policy "hirdetesek_admin_delete" on public."hirdetesek" USING (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='hirdetesek' and policyname='hirdetesek_admin_update') then alter policy "hirdetesek_admin_update" on public."hirdetesek" USING (public.sp360_admin()) WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='user_packages' and policyname='user_packages_admin_delete') then alter policy "user_packages_admin_delete" on public."user_packages" USING (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='user_packages' and policyname='user_packages_admin_insert') then alter policy "user_packages_admin_insert" on public."user_packages" WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='user_packages' and policyname='user_packages_admin_update') then alter policy "user_packages_admin_update" on public."user_packages" USING (public.sp360_admin()) WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='user_packages' and policyname='user_packages_owner_or_admin_read') then alter policy "user_packages_owner_or_admin_read" on public."user_packages" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='kivitelezes_projektek' and policyname='kivitelezes_delete_own_or_admin') then alter policy "kivitelezes_delete_own_or_admin" on public."kivitelezes_projektek" USING (((user_id = auth.uid()) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='kivitelezes_projektek' and policyname='kivitelezes_select_own_or_admin') then alter policy "kivitelezes_select_own_or_admin" on public."kivitelezes_projektek" USING (((user_id = auth.uid()) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='kivitelezes_projektek' and policyname='kivitelezes_update_own_or_admin') then alter policy "kivitelezes_update_own_or_admin" on public."kivitelezes_projektek" USING (((user_id = auth.uid()) OR public.sp360_admin())) WITH CHECK (((user_id = auth.uid()) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='munkafigyelo_hirdetesek' and policyname='munkafigyelo_admin_mindent_kezel') then alter policy "munkafigyelo_admin_mindent_kezel" on public."munkafigyelo_hirdetesek" USING (public.sp360_admin()) WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='epitoipari_arak' and policyname='epitoipari_arak_admin_all') then alter policy "epitoipari_arak_admin_all" on public."epitoipari_arak" USING (public.sp360_admin()) WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='epitoipari_arak' and policyname='epitoipari_arak_public_read') then alter policy "epitoipari_arak_public_read" on public."epitoipari_arak" USING (((aktiv = true) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_entitlements' and policyname='szakipiac_360_entitlements_admin_all') then alter policy "szakipiac_360_entitlements_admin_all" on public."szakipiac_360_entitlements" USING (public.sp360_admin()) WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_entitlements' and policyname='szakipiac_360_entitlements_read') then alter policy "szakipiac_360_entitlements_read" on public."szakipiac_360_entitlements" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_ai_usage' and policyname='szakipiac_360_ai_usage_read') then alter policy "szakipiac_360_ai_usage_read" on public."szakipiac_360_ai_usage" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_service_requests' and policyname='szakipiac_360_service_requests_admin_update') then alter policy "szakipiac_360_service_requests_admin_update" on public."szakipiac_360_service_requests" USING (public.sp360_admin()) WITH CHECK (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_service_requests' and policyname='szakipiac_360_service_requests_owner_delete') then alter policy "szakipiac_360_service_requests_owner_delete" on public."szakipiac_360_service_requests" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_service_requests' and policyname='szakipiac_360_service_requests_read') then alter policy "szakipiac_360_service_requests_read" on public."szakipiac_360_service_requests" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_payments' and policyname='szakipiac_360_payments_read') then alter policy "szakipiac_360_payments_read" on public."szakipiac_360_payments" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_workspace_items' and policyname='szakipiac_360_workspace_delete') then alter policy "szakipiac_360_workspace_delete" on public."szakipiac_360_workspace_items" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_workspace_items' and policyname='szakipiac_360_workspace_read') then alter policy "szakipiac_360_workspace_read" on public."szakipiac_360_workspace_items" USING (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='szakipiac_360_workspace_items' and policyname='szakipiac_360_workspace_update') then alter policy "szakipiac_360_workspace_update" on public."szakipiac_360_workspace_items" USING (((auth.uid() = user_id) OR public.sp360_admin())) WITH CHECK (((auth.uid() = user_id) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='ajanlat_megosztasok' and policyname='ajanlat_megosztasok_owner_select') then alter policy "ajanlat_megosztasok_owner_select" on public."ajanlat_megosztasok" USING (((owner_user_id = auth.uid()) OR public.sp360_admin())); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='ajanlatok' and policyname='Ajanlatok - admin delete all') then alter policy "Ajanlatok - admin delete all" on public."ajanlatok" USING (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='ajanlatok' and policyname='Ajanlatok - admin select all') then alter policy "Ajanlatok - admin select all" on public."ajanlatok" USING (public.sp360_admin()); end if;end $$;
do $$begin if exists(select 1 from pg_policies where schemaname='public' and tablename='ajanlatok' and policyname='ajanlatok_workflow_v2_update') then alter policy "ajanlatok_workflow_v2_update" on public."ajanlatok" USING (((user_id = auth.uid()) OR public.sp360_admin())) WITH CHECK (((user_id = auth.uid()) OR public.sp360_admin())); end if;end $$;
do $migration$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_reset_pageview_stats') then execute $definition$CREATE OR REPLACE FUNCTION public.admin_reset_pageview_stats()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  deleted_count bigint;
begin
  if not public.sp360_admin() then
    raise exception 'Nincs admin jogosultságod.' using errcode = '42501';
  end if;

  with deleted as (
    delete from public.analytics_events
    where event_type = 'page_view'
    returning 1
  )
  select count(*) into deleted_count from deleted;

  return deleted_count;
end;
$function$
$definition$;end if;end $migration$;
do $migration$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='szakipiac_360_save_workspace_item') then execute $definition$CREATE OR REPLACE FUNCTION public.szakipiac_360_save_workspace_item(p_item_type text, p_title text, p_payload jsonb DEFAULT '{}'::jsonb, p_source_type text DEFAULT NULL::text, p_source_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_is_admin boolean := public.sp360_admin();
  v_plan text := 'free';
  v_count integer := 0;
  v_id uuid;
begin
  if v_user is null then raise exception 'A menteshez jelentkezz be.' using errcode = '42501'; end if;
  if p_item_type not in ('document','material','profit','quote_text') then raise exception 'Ismeretlen munkater-tipus.'; end if;
  if length(trim(coalesce(p_title,''))) < 2 then raise exception 'Adj meg cimet.'; end if;

  select e.plan into v_plan from public.szakipiac_360_entitlements e
  where e.user_id = v_user and e.plan in ('basic','pro','bundle') and (e.expires_at is null or e.expires_at >= now());
  v_plan := coalesce(v_plan, 'free');

  if not v_is_admin and v_plan not in ('pro','bundle') and p_source_id is null then
    select count(*) into v_count from public.szakipiac_360_workspace_items where user_id = v_user;
    if (v_plan = 'free' and v_count >= 3) or (v_plan = 'basic' and v_count >= 30) then
      raise exception 'Elerted a csomagod mentesi keretet. A 360 Alap 30, a 360 PRO korlatlan munkater-mentest ad.' using errcode = 'P0001';
    end if;
  end if;

  if p_source_id is not null then
    insert into public.szakipiac_360_workspace_items(user_id,item_type,title,source_type,source_id,payload)
    values(v_user,p_item_type,left(trim(p_title),200),p_source_type,p_source_id,coalesce(p_payload,'{}'::jsonb))
    on conflict (user_id,item_type,source_type,source_id) where source_id is not null
    do update set title=excluded.title,payload=excluded.payload,updated_at=now()
    returning id into v_id;
  else
    insert into public.szakipiac_360_workspace_items(user_id,item_type,title,source_type,source_id,payload)
    values(v_user,p_item_type,left(trim(p_title),200),p_source_type,p_source_id,coalesce(p_payload,'{}'::jsonb))
    returning id into v_id;
  end if;
  return v_id;
end;
$function$
$definition$;end if;end $migration$;
do $migration$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='szakipiac_360_consume_ai') then execute $definition$CREATE OR REPLACE FUNCTION public.szakipiac_360_consume_ai(p_mode text DEFAULT 'quick'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email',''));
  v_plan text := 'free';
  v_limit integer := 3;
  v_count integer := 0;
begin
  if v_user is null then
    raise exception 'Az AI hasznalatahoz jelentkezz be.' using errcode = '42501';
  end if;

  if public.sp360_admin() then
    v_plan := 'admin';
    v_limit := 10000;
  else
    select e.plan into v_plan
    from public.szakipiac_360_entitlements e
    where e.user_id = v_user and e.plan in ('basic','pro','bundle')
      and (e.expires_at is null or e.expires_at >= now());
    if v_plan = 'basic' then v_limit := 10;
    elsif v_plan in ('pro','bundle') then v_limit := 20;
    else v_plan := 'free'; v_limit := 3;
    end if;
  end if;

  insert into public.szakipiac_360_ai_usage(user_id, usage_date, request_count, updated_at)
  values (v_user, current_date, 1, now())
  on conflict (user_id, usage_date) do update
    set request_count = public.szakipiac_360_ai_usage.request_count + 1,
        updated_at = now()
    where public.szakipiac_360_ai_usage.request_count < v_limit
  returning request_count into v_count;

  if v_count is null then
    select request_count into v_count
    from public.szakipiac_360_ai_usage
    where user_id = v_user and usage_date = current_date;
    return jsonb_build_object('allowed', false, 'plan', v_plan, 'limit', v_limit, 'used', coalesce(v_count, 0), 'remaining', 0);
  end if;

  return jsonb_build_object('allowed', true, 'plan', v_plan, 'limit', v_limit, 'used', v_count, 'remaining', greatest(v_limit - v_count, 0), 'mode', coalesce(p_mode, 'quick'));
end;
$function$
$definition$;end if;end $migration$;
do $migration$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='szakipiac_360_claim_welcome') then execute $definition$CREATE OR REPLACE FUNCTION public.szakipiac_360_claim_welcome()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_ent public.szakipiac_360_entitlements%rowtype;
  v_welcome_count integer;
begin
  if v_user is null then raise exception 'Jelentkezz be.' using errcode = '42501'; end if;
  if public.sp360_admin() then
    return jsonb_build_object('granted',false,'plan','admin','remaining',15);
  end if;
  perform pg_advisory_xact_lock(hashtext('szakipiac_360_first_15'));
  select * into v_ent from public.szakipiac_360_entitlements where user_id = v_user;
  if found then
    return jsonb_build_object('granted',false,'plan',v_ent.plan,'expires_at',v_ent.expires_at,'source',v_ent.source);
  end if;
  select count(*) into v_welcome_count from public.szakipiac_360_entitlements where source = 'welcome_first_15';
  if v_welcome_count >= 15 then
    return jsonb_build_object('granted',false,'plan','free','remaining',0);
  end if;
  insert into public.szakipiac_360_entitlements(user_id,plan,expires_at,source)
  values(v_user,'pro',now()+interval '30 days','welcome_first_15')
  returning * into v_ent;
  return jsonb_build_object('granted',true,'plan','pro','expires_at',v_ent.expires_at,'remaining',greatest(14-v_welcome_count,0));
end;
$function$
$definition$;end if;end $migration$;
do $migration$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_kivitelezes_project_v2') then execute $definition$CREATE OR REPLACE FUNCTION public.save_kivitelezes_project_v2(p_id uuid, p_revision integer, p_row jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v public.kivitelezes_projektek%rowtype; q public.ajanlatok%rowtype;
 uid uuid := auth.uid(); is_admin boolean := public.sp360_admin();
 source_id uuid := nullif(p_row->>'source_quote_id','')::uuid;
begin
 if uid is null then raise exception 'Bejelentkezés szükséges.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('kiv:' || p_id::text,0));
 select * into v from public.kivitelezes_projektek where id=p_id for update;
 if found then
  if v.user_id is distinct from uid and not is_admin then raise exception 'Nincs jogosultság.'; end if;
  if p_revision is distinct from v.revision then
   -- A request may have committed while its HTTP response was lost. Only the
   -- immediate next revision with identical BUSINESS content is a safe retry.
   -- Ignore saved_at only; compare all scalar fields as well as the payload.
   if v.revision=coalesce(p_revision,0)+1 and
     (v.project_name,v.client_name,v.location,v.total_gross,v.source_quote_id,v.payload-'saved_at')
     is not distinct from
     (coalesce(p_row->>'project_name','Névtelen projekt'),p_row->>'client_name',p_row->>'location',
      (p_row->>'total_gross')::numeric,source_id,(p_row->'payload')-'saved_at') then
     return to_jsonb(v);
   end if;
   raise exception 'A projekt időközben változott. Töltsd be újra.';
  end if;
 elsif p_revision is not null then raise exception 'A projekt nem található; töltsd be újra.';
 end if;
 if source_id is not null then
  select * into q from public.ajanlatok where id=source_id;
  if not found or q.user_id is distinct from coalesce(v.user_id,uid) then
   raise exception 'Az ajánlat és a projekt tulajdonosának egyeznie kell.';
  end if;
 end if;
 if v.id is null then
  insert into public.kivitelezes_projektek(id,user_id,user_email,project_name,client_name,location,total_gross,status,payload,source_quote_id)
  values(p_id,uid,auth.jwt()->>'email',coalesce(p_row->>'project_name','Névtelen projekt'),p_row->>'client_name',
   p_row->>'location',(p_row->>'total_gross')::numeric,'draft',p_row->'payload',source_id) returning * into v;
 else
  update public.kivitelezes_projektek set project_name=p_row->>'project_name',client_name=p_row->>'client_name',
   location=p_row->>'location',total_gross=(p_row->>'total_gross')::numeric,payload=p_row->'payload',
   source_quote_id=source_id,revision=revision+1,updated_at=now() where id=p_id returning * into v;
 end if;
 return to_jsonb(v);
end; $function$
$definition$;end if;end $migration$;
do $migration$begin if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='create_quote_share_v1') then execute $definition$CREATE OR REPLACE FUNCTION public.create_quote_share_v1(p_quote_id uuid, p_valid_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$

declare

  v_quote public.ajanlatok%rowtype;

  v_token text;

  v_expires_at timestamptz;

begin

  select * into v_quote

  from public.ajanlatok

  where id = p_quote_id

    and (

      user_id = auth.uid()

      or public.sp360_admin()

    )

  for update;



  if not found then

    raise exception 'Az ajánlat nem található vagy nincs hozzá jogosultságod.';

  end if;



  -- Fail closed for malformed enabled flags as well as the detailed draft.

  -- Ownership is checked above; no status/link writes have happened yet.

  if coalesce(v_quote.payload #> '{building_budget,enabled}', 'false'::jsonb)

       not in ('false'::jsonb, 'null'::jsonb) then

    raise exception using errcode = '0A000',

      message = 'A reszletes koltsegvetesi munkavaltozat ugyfelmegosztasa meg nem tamogatott.';

  end if;



  if v_quote.quote_status = 'accepted' then

    raise exception 'Az elfogadott ajánlathoz nem készíthető új döntési link.';

  end if;



  update public.ajanlat_megosztasok

  set revoked_at = now()

  where quote_id = p_quote_id

    and revoked_at is null

    and decision is null;



  v_token := encode(gen_random_bytes(32), 'hex');

  v_expires_at := now() + make_interval(days => greatest(1, least(coalesce(p_valid_days, 30), 90)));



  insert into public.ajanlat_megosztasok(

    quote_id, owner_user_id, token_hash, expires_at, quote_snapshot

  ) values (

    p_quote_id,

    v_quote.user_id,

    encode(digest(v_token, 'sha256'), 'hex'),

    v_expires_at,

    to_jsonb(v_quote)

  );



  update public.ajanlatok

  set quote_status = 'sent',

      sent_at = now(),

      viewed_at = null,

      accepted_at = null,

      rejected_at = null,

      decision_name = null,

      decision_email = null,

      decision_comment = null,

      terms_version = null,

      valid_until = v_expires_at

  where id = p_quote_id;



  return jsonb_build_object(

    'ok', true,

    'token', v_token,

    'expires_at', v_expires_at,

    'status', 'sent'

  );

end;

$function$
$definition$;end if;end $migration$;

create or replace function public.sp360_admin_email_audit() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.email is distinct from old.email and exists(select 1 from public.sp360_roles where user_id=new.id and active) then
  insert into public.sp360_audit(actor,action,target,before_data,after_data,reason) values(new.id,'admin_login_email',new.id::text,jsonb_build_object('email',old.email),jsonb_build_object('email',new.email),'Supabase Auth által végrehajtott e-mail-módosítás');
 end if;return new;
end $$;
revoke all on function public.sp360_admin_email_audit() from public,anon,authenticated;
create trigger sp360_admin_auth_email after update of email on auth.users for each row execute function public.sp360_admin_email_audit();
commit;
