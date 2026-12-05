-- Approved introductory catalog. No customer rows, payments or projects are deleted.
select set_config('sp360.pricing_catalog_before',(select coalesce(jsonb_agg(to_jsonb(p) order by p.code),'[]'::jsonb)::text from public.sp360_products p),true);
-- Purchases remain disabled until live server-side PayPal verification is configured.
alter table public.sp360_products add column if not exists membership_version integer not null default 1;
alter table public.sp360_products add column if not exists sale_amount numeric(12,2);
alter table public.sp360_products add column if not exists sale_starts_at timestamptz;
alter table public.sp360_products add column if not exists sale_ends_at timestamptz;
alter table public.sp360_products add constraint sp360_sale_amount_valid check(sale_amount is null or (sale_amount>0 and sale_amount<amount));
alter table public.sp360_products add constraint sp360_sale_dates_valid check(sale_starts_at is null or sale_ends_at is null or sale_ends_at>sale_starts_at);
-- Freeze plan membership per grant: later catalog edits never remove purchased/gifted apps.
alter table public.sp360_grants add column if not exists included_apps text[];
update public.sp360_grants set included_apps=case plan when 'basic' then array['ajanlat'] else array['ajanlat','gipszkarton','burkolat','kivitelezes','energia','eszkozok'] end where plan is not null and included_apps is null;

update public.sp360_products set active=false,revision=revision+1,updated_at=now() where code='plan_360_30d';
update public.sp360_products set amount=v.amount,name=v.name,days=30,approved=true,active=false,
 app_ids=case when plan='basic' then array['ajanlat'] when plan in ('pro','bundle') then array['ajanlat','gipszkarton','burkolat','kivitelezes','energia','eszkozok'] else app_ids end,
 revision=revision+1,updated_at=now()
from (values
 ('plan_360_basic_30d',1490,'SzakiPiac 360 Alap'),('plan_360_pro_30d',3990,'SzakiPiac 360 PRO'),('plan_bundle_30d',5990,'Szaki Digitális Csomag'),
 ('app_gipszkarton_30d',1490,'Gipszkarton PRO'),('app_burkolat_30d',1490,'Burkolattervező PRO'),('app_ajanlat_30d',990,'Árajánlat-készítő'),('app_energia_30d',990,'Energia Advisor 3D PRO')
) v(code,amount,name) where sp360_products.code=v.code;
insert into public.sp360_products(code,name,amount,currency,days,app_ids,approved,active)
values('app_kivitelezes_30d','KivitelezésPRO',1490,'HUF',30,array['kivitelezes'],true,false) on conflict(code) do nothing;
update public.sp360_products set days=14,revision=revision+1,updated_at=now() where code='ad_premium' and days<>14;

create or replace function public.sp360_product_price(p public.sp360_products) returns numeric language sql stable set search_path=public,pg_temp as $$
 select case when p.sale_amount is not null and (p.sale_starts_at is null or p.sale_starts_at<=now()) and (p.sale_ends_at is null or p.sale_ends_at>now()) then p.sale_amount else p.amount end
$$;
create or replace function public.sp360_catalog() returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('charge_amount',public.sp360_product_price(p)) order by p.amount,p.code),'[]'::jsonb)
 from public.sp360_products p where p.approved and p.code<>'plan_360_30d'
$$;
revoke all on function public.sp360_catalog() from public;
grant execute on function public.sp360_catalog() to anon,authenticated,service_role;
revoke all on function public.sp360_product_price(public.sp360_products) from public;
grant execute on function public.sp360_product_price(public.sp360_products) to service_role;

create or replace function public.sp360_grant_membership() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.plan is not null and (new.included_apps is null or (TG_OP='UPDATE' and new.plan is distinct from old.plan)) then
  select app_ids into new.included_apps from public.sp360_products where code=case new.plan when 'basic' then 'plan_360_basic_30d' when 'pro' then 'plan_360_pro_30d' when 'bundle' then 'plan_bundle_30d' end;
 end if;
 return new;
end $$;
create trigger sp360_grant_membership_before before insert or update of plan on public.sp360_grants for each row execute function public.sp360_grant_membership();
CREATE OR REPLACE FUNCTION public.sp360_access(p_app text DEFAULT NULL::text, p_user uuid DEFAULT auth.uid())
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_plan text:='free'; v_rank integer:=0; v_app boolean:=false; v_access text; v_status text; v_included boolean:=false; v_full boolean:=false;
begin
 if p_user is null then return jsonb_build_object('plan','free','individual',false,'included',false,'pro',false,'cloud',false,'allowed',p_app in ('tudastar','gipszkarton','burkolat','energia','napi-asszisztens')); end if;
 if p_user is distinct from auth.uid() and auth.role()<>'service_role' and not public.sp360_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 select coalesce(max(case plan when 'basic' then 1 when 'pro' then 2 when 'bundle' then 3 else 0 end),0) into v_rank from (
  select plan from public.szakipiac_360_entitlements where user_id=p_user and (expires_at is null or expires_at>now())
  union all select plan from public.sp360_grants where user_id=p_user and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now())
 ) q;
 v_plan:=(array['free','basic','pro','bundle'])[v_rank+1];
 if public.sp360_admin() and p_user=auth.uid() then v_plan:='admin'; v_rank:=4; end if;
 select access,status into v_access,v_status from public.sp360_apps where id=p_app;
 v_app:=exists(select 1 from public.sp360_grants where user_id=p_user and app_id=p_app and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now()));
 v_included:=exists(select 1 from public.sp360_grants where user_id=p_user and plan is not null and p_app=any(included_apps) and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now()))
 or exists(select 1 from public.szakipiac_360_entitlements where user_id=p_user and source<>'360' and (expires_at is null or expires_at>now()) and ((plan='basic' and p_app='ajanlat') or (plan in ('pro','bundle') and p_app in ('ajanlat','gipszkarton','burkolat','kivitelezes','energia','eszkozok'))));
 v_full:=v_rank=4 or v_app or v_included or exists(select 1 from public.sp360_products where approved and active and plan is null and amount=0 and p_app=any(app_ids));
 return jsonb_build_object('plan',v_plan,'individual',v_app,'included',v_included,'pro',v_full,'cloud',v_full,'allowed',coalesce(v_status in ('active','beta') and (v_access in ('free','existing') or v_full),false));
end $function$
;
CREATE OR REPLACE FUNCTION public.sp360_save_project(p_id uuid, p_app text, p_title text, p_payload jsonb, p_revision integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare row public.sp360_projects; begin
 if auth.uid() is null or not coalesce((public.sp360_access(p_app)->>'allowed')::boolean,false) then raise exception 'access_denied' using errcode='42501'; end if;
 -- For currently free apps, free local work stays free; cloud writes require a paid/app grant.
 if p_app in ('gipszkarton','burkolat','energia') and not coalesce((public.sp360_access(p_app)->>'cloud')::boolean,false) then raise exception 'cloud_access_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,361));
 select * into row from public.sp360_projects where id=p_id for update;
 if row.id is not null and row.user_id<>auth.uid() then raise exception 'forbidden' using errcode='42501'; end if;
 if row.id is not null and row.app_id<>p_app then raise exception 'app_mismatch'; end if;
 if row.id is not null and row.payload=p_payload and row.title=p_title then return to_jsonb(row); end if;
 if coalesce(row.revision,0)<>p_revision then raise exception 'revision_conflict' using errcode='40001'; end if;
 insert into public.sp360_projects(id,user_id,app_id,title,payload) values(p_id,auth.uid(),p_app,p_title,p_payload)
 on conflict(id) do update set title=excluded.title,payload=excluded.payload,revision=sp360_projects.revision+1,updated_at=now() returning * into row;
 return to_jsonb(row);
end $function$
;
CREATE OR REPLACE FUNCTION public.sp360_prepare_checkout(p_user uuid, p_request uuid, p_product text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare c public.sp360_checkouts;p public.sp360_products;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 if p_user is null or p_request is null then raise exception 'invalid_checkout';end if;
 perform pg_advisory_xact_lock(hashtextextended('checkout:'||p_user||':'||p_request,0));
 select * into c from public.sp360_checkouts where user_id=p_user and request_id=p_request;
 if c.id is not null then
  if c.product_code<>p_product then raise exception 'checkout_product_conflict';end if;
  -- PayPal's order creation replay window is limited. Never reuse an ambiguous old request.
  if c.provider_order_id is null and c.created_at<now()-interval '5 hours' then raise exception 'checkout_manual_review_required';end if;
  return to_jsonb(c);
 end if;
 select * into p from public.sp360_products where code=p_product and approved and active;
 if p.code is null or public.sp360_product_price(p)<=0 or p.code='plan_360_30d' then raise exception 'product_not_available';end if;
 insert into public.sp360_checkouts(user_id,request_id,product_code,product_snapshot) values(p_user,p_request,p_product,to_jsonb(p)||jsonb_build_object('amount',public.sp360_product_price(p),'list_amount',p.amount)) returning * into c;
 return to_jsonb(c);
end $function$
;
CREATE OR REPLACE FUNCTION public.sp360_finalize_payment(p_order text, p_user uuid, p_capture jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare pay public.szakipiac_360_payments; snap jsonb; cap jsonb; until_at timestamptz; app text; days integer; app_until timestamptz; begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501'; end if;
 -- Serialize different simultaneous purchases for the same owner, then lock this order.
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,360));
 select * into pay from public.szakipiac_360_payments where provider_order_id=p_order and user_id=p_user for update;
 if pay.id is null then raise exception 'payment_not_found'; end if;
 if pay.activated_at is not null then return jsonb_build_object('verified',true,'already_activated',true,'product_code',pay.product_code); end if;
 if pay.status='refunded' then raise exception 'payment_refunded'; end if;
 snap:=pay.product_snapshot;
 -- Historical paid orders lack a contractual snapshot: never guess their activation.
 if snap is null then raise exception 'historical_payment_requires_review'; end if;
 cap:=p_capture#>'{purchase_units,0,payments,captures,0}';
 if p_capture->>'id' is distinct from p_order or p_capture->>'status' is distinct from 'COMPLETED' or cap->>'status' is distinct from 'COMPLETED' or coalesce(cap->>'id','')=''
 or jsonb_array_length(p_capture->'purchase_units') is distinct from 1
 or (p_capture#>>'{purchase_units,0,reference_id}') is distinct from pay.product_code
 or (cap#>>'{amount,currency_code}') is distinct from pay.currency
 or (cap#>>'{amount,value}')::numeric is distinct from pay.amount then raise exception 'invalid_verified_capture'; end if;
 days:=(snap->>'days')::integer;
 if snap->>'plan' is not null then
  select max(expires_at) into until_at from public.sp360_grants where user_id=p_user and plan=snap->>'plan' and revoked_at is null;
  until_at:=greatest(now(),coalesce(until_at,now()))+make_interval(days=>days);
  insert into public.sp360_grants(user_id,plan,source,source_key,expires_at,included_apps) values(p_user,snap->>'plan','paypal','payment:'||pay.id,until_at,case when snap?'membership_version' then array(select jsonb_array_elements_text(coalesce(snap->'app_ids','[]'))) when snap->>'plan'='basic' then array['ajanlat'] else array['ajanlat','gipszkarton','burkolat','kivitelezes','energia','eszkozok'] end);
 end if;
 -- A plan grants its frozen membership; do not manufacture independent app grants.
 if snap->>'plan' is null then
 for app in select jsonb_array_elements_text(coalesce(snap->'app_ids','[]')) loop
  if app='tudastar' then raise exception 'book_is_free'; end if;
  select max(expires_at) into app_until from public.sp360_grants where user_id=p_user and app_id=app and revoked_at is null;
  app_until:=greatest(now(),coalesce(app_until,now()))+make_interval(days=>days);
  until_at:=greatest(until_at,app_until);
  insert into public.sp360_grants(user_id,app_id,source,source_key,expires_at) values(p_user,app,'paypal','payment:'||pay.id||':'||app,app_until);
 end loop;
 end if;
 update public.szakipiac_360_payments set status='completed',provider_payload=p_capture,completed_at=now(),activated_at=now(),capture_id=cap->>'id' where id=pay.id;
 perform public.sp360_project_plan(p_user);
 perform public.sp360_emit(p_user,'purchase','purchase:'||pay.id,jsonb_build_object('title','Sikeres SzakiPiac vásárlás','product',snap,'amount',pay.amount,'expires_at',until_at,'url','/fiokom.html'));
 return jsonb_build_object('verified',true,'product_code',pay.product_code,'access_expires_at',until_at);
end $function$
;
CREATE OR REPLACE FUNCTION public.sp360_admin_apply(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare c public.sp360_commands; p jsonb; uid uuid; gid uuid; g public.sp360_grants; n public.sp360_news; pref record; r jsonb; begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 select * into c from public.sp360_commands where id=p_id and actor=auth.uid() for update;
 if c.id is null then raise exception 'preview_required'; end if;
 if c.applied_at is not null then return jsonb_build_object('ok',true,'already_applied',true); end if;
 if c.created_at<now()-interval '15 minutes' then raise exception 'preview_expired'; end if;
 p:=c.payload;
 perform pg_advisory_xact_lock(hashtextextended(c.action||':'||coalesce(p->>'id',p->>'code',p->>'user_id','settings'),362));
 if c.action='grant' then
  uid:=(p->>'user_id')::uuid;
  insert into public.sp360_grants(user_id,app_id,plan,source,source_key,expires_at) values(uid,nullif(p->>'app_id',''),nullif(p->>'plan',''),'gift','admin:'||p_id,(p->>'expires_at')::timestamptz) returning id into gid;
 elsif c.action='legacy_access' then
  uid:=(p->>'user_id')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,360));
  if p->>'plan'='free' then
   update public.sp360_grants set revoked_at=now() where source_key='legacy:'||uid returning id into gid;
  else
   insert into public.sp360_grants(user_id,plan,source,source_key,starts_at,expires_at) values(uid,p->>'plan','admin','legacy:'||uid,least(now(),coalesce((p->>'expires_at')::timestamptz,now())-interval '1 second'),(p->>'expires_at')::timestamptz)
   on conflict(source_key) do update set plan=excluded.plan,source='admin',starts_at=excluded.starts_at,expires_at=excluded.expires_at,revoked_at=null returning id into gid;
  end if;
 elsif c.action in ('extend','revoke') then
  select * into g from public.sp360_grants where id=(p->>'id')::uuid for update;
  if to_jsonb(g) is distinct from c.preview then raise exception 'stale_preview'; end if;
  uid:=g.user_id;gid:=g.id;
  if c.action='revoke' then update public.sp360_grants set revoked_at=now() where id=gid;
  else update public.sp360_grants set expires_at=(p->>'expires_at')::timestamptz,revoked_at=null where id=gid; end if;
 elsif c.action='app' then
  if (select to_jsonb(a) from public.sp360_apps a where id=p->>'id') is distinct from c.preview then raise exception 'stale_preview';end if;
  insert into public.sp360_apps(id,name,description,category,url,status,access,version,color,monogram,sort_order)
  values(p->>'id',p->>'name',p->>'description',p->>'category',p->>'url',p->>'status',p->>'access',p->>'version',coalesce(p->>'color','#12665c'),coalesce(p->>'monogram','SP'),coalesce((p->>'sort_order')::int,100))
  on conflict(id) do update set name=excluded.name,description=excluded.description,category=excluded.category,url=excluded.url,status=excluded.status,access=excluded.access,version=excluded.version,color=excluded.color,monogram=excluded.monogram,sort_order=excluded.sort_order,updated_at=now();
 elsif c.action='product' then
  if (select to_jsonb(pr) from public.sp360_products pr where code=p->>'code') is distinct from c.preview then raise exception 'stale_preview';end if;
  if exists(select 1 from jsonb_array_elements_text(coalesce(p->'app_ids','[]')) x where not exists(select 1 from public.sp360_apps where id=x)) then raise exception 'unknown_app';end if;
  if 'tudastar'=any(array(select jsonb_array_elements_text(coalesce(p->'app_ids','[]')))) then raise exception 'book_is_free'; end if;
  if exists(select 1 from public.sp360_apps a where a.id=any(array(select jsonb_array_elements_text(coalesce(p->'app_ids','[]')))) and a.status not in ('active','beta')) then raise exception 'unfinished_app'; end if;
  if p->>'code'='plan_360_30d' and coalesce((p->>'active')::bool,false) then raise exception 'retired_product';end if;
  insert into public.sp360_products(code,name,amount,days,plan,app_ids,approved,active,sale_amount,sale_starts_at,sale_ends_at)
  values(p->>'code',p->>'name',(p->>'amount')::numeric,coalesce((p->>'days')::int,30),nullif(p->>'plan',''),array(select jsonb_array_elements_text(coalesce(p->'app_ids','[]'))),coalesce((p->>'approved')::bool,false),coalesce((p->>'active')::bool,false),nullif(p->>'sale_amount','')::numeric,nullif(p->>'sale_starts_at','')::timestamptz,nullif(p->>'sale_ends_at','')::timestamptz)
  on conflict(code) do update set name=excluded.name,amount=excluded.amount,days=excluded.days,plan=excluded.plan,app_ids=excluded.app_ids,approved=excluded.approved,active=excluded.active,sale_amount=excluded.sale_amount,sale_starts_at=excluded.sale_starts_at,sale_ends_at=excluded.sale_ends_at,revision=sp360_products.revision+1,updated_at=now();
 elsif c.action='settings' then
  update public.sp360_settings set delivery_enabled=coalesce((p->>'delivery_enabled')::boolean,delivery_enabled),test_mode=coalesce((p->>'test_mode')::boolean,test_mode),test_emails=coalesce(array(select jsonb_array_elements_text(p->'test_emails')),test_emails),hourly_limit=coalesce((p->>'hourly_limit')::int,hourly_limit),reminder_days=coalesce(array(select jsonb_array_elements_text(p->'reminder_days'))::int[],reminder_days),diary_url=coalesce(p->>'diary_url',diary_url),updated_at=now() where id;
 elsif c.action='email_settings' then
  if (select to_jsonb(s) from public.sp360_settings s where id) is distinct from c.preview then raise exception 'stale_preview';end if;
  update public.sp360_settings set admin_notification_email=nullif(p->>'admin_notification_email',''),jobs_recipient_email=nullif(p->>'jobs_recipient_email',''),support_email=nullif(p->>'support_email',''),test_email=nullif(p->>'test_email',''),verified_from_email=nullif(p->>'verified_from_email',''),verified_from_name=coalesce(p->>'verified_from_name','SzakiPiac 360'),updated_at=now() where id;
 elsif c.action='news' then
  insert into public.sp360_news(title,body,app_id,target_plan,target_users,version) values(p->>'title',p->>'body',nullif(p->>'app_id',''),nullif(p->>'target_plan',''),case when p?'target_users' then array(select jsonb_array_elements_text(p->'target_users'))::uuid[] end,p->>'version');
 elsif c.action='publish' then
  select * into n from public.sp360_news where id=(p->>'id')::uuid for update;
  if n.id is null or n.status<>'draft' then raise exception 'draft_required'; end if;
  if not exists(select 1 from public.sp360_outbox o join public.sp360_events e on e.id=o.event_id where e.kind='test_news' and e.payload->>'news_id'=n.id::text and o.state in ('accepted','delivered')) then raise exception 'successful_test_email_required'; end if;
  for pref in select * from public.sp360_preferences where user_id in(select value::uuid from jsonb_array_elements_text(c.preview->'recipient_ids')) and (news_email or news_push) and (n.app_id is null or cardinality(news_apps)=0 or n.app_id=any(news_apps)) and (n.target_users is null or user_id=any(n.target_users)) loop
   if n.target_plan is null or public.sp360_access(null,pref.user_id)->>'plan'=n.target_plan then
    perform public.sp360_emit(pref.user_id,'news','news:'||n.id,jsonb_build_object('title',n.title,'body',n.body,'app_id',n.app_id,'version',n.version,'url','/fiokom.html'),false);
   end if;
  end loop;
  update public.sp360_news set status='published',published_at=now() where id=n.id;
 end if;
 if uid is not null then
  perform public.sp360_project_plan(uid);
  select to_jsonb(x) into r from public.sp360_grants x where id=gid;
  perform public.sp360_emit(uid,'access','admin:'||p_id,jsonb_build_object('title','A SzakiPiac hozzáférésed megváltozott','action',c.action,'grant',r,'amount',case when c.action='grant' then 0 else null end,'reason',p->>'reason','url','/fiokom.html'));
 end if;
 insert into public.sp360_audit(actor,action,target,before_data,after_data,reason) values(auth.uid(),c.action,coalesce(uid::text,p->>'id',p->>'code','settings'),c.preview,coalesce(r,p),p->>'reason');
 update public.sp360_commands set applied_at=now() where id=p_id;
 return jsonb_build_object('ok',true);
end $function$
;

-- Existing project SELECT policies are intentionally untouched: expiry never blocks reading/export.
-- Direct REST writes and security-definer save calls must pass the same app-level check.
create or replace function public.sp360_guard_paid_write() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare app text; begin
 if auth.role()='service_role' or auth.uid() is null and session_user<>'authenticator' then return new; end if;
 app:=case TG_TABLE_NAME when 'ajanlatok' then 'ajanlat' when 'kivitelezes_projektek' then 'kivitelezes' end;
 if not coalesce((public.sp360_access(app)->>'pro')::boolean,false) then raise exception 'paid_app_access_required' using errcode='42501';end if;
 return new;
end $$;
do $$begin
 if to_regclass('public.ajanlatok') is not null then
  execute 'create trigger sp360_quote_paid_write before insert or update on public.ajanlatok for each row execute function public.sp360_guard_paid_write()';
 end if;
 if to_regclass('public.kivitelezes_projektek') is not null then
  execute 'create trigger sp360_kiv_paid_write before insert or update on public.kivitelezes_projektek for each row execute function public.sp360_guard_paid_write()';
 end if;
end $$;

insert into public.sp360_audit(actor,action,target,before_data,after_data,reason)
select auth.uid(),'catalog_release','202612050004',current_setting('sp360.pricing_catalog_before')::jsonb,
 (select jsonb_agg(to_jsonb(p) order by p.code) from public.sp360_products p),
 'Felhasználó által jóváhagyott bevezető árak; meglévő szerződések megőrzése; új értékesítés konfigurálásig kikapcsolva.';
