-- LOCAL RELEASE ONLY. Apply after an audited schema backup and explicit release approval.
-- Adds tables/functions; preserves old migrations, purchases, projects and user_packages.
begin;

create table public.sp360_roles(user_id uuid primary key references auth.users(id) on delete restrict,role text not null check(role in ('owner','admin')),active boolean not null default true,created_at timestamptz not null default now());
alter table public.sp360_roles enable row level security;
revoke all on public.sp360_roles from public,anon,authenticated;
grant all on public.sp360_roles to service_role;
create or replace function public.sp360_admin() returns boolean language sql stable
security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.sp360_roles where user_id=auth.uid() and active and role in ('owner','admin'))
$$;
revoke all on function public.sp360_admin() from public,anon;
grant execute on function public.sp360_admin() to authenticated,service_role;

create table public.sp360_apps(
 id text primary key check(id ~ '^[a-z0-9-]+$'), name text not null,
 description text not null, category text not null, url text not null default '',
 status text not null check(status in ('active','beta','development','maintenance','soon','hidden')),
 access text not null default 'free', version text not null, color text not null default '#12665c',
 monogram text not null, sort_order integer not null default 100,
 updated_at timestamptz not null default now(),
 check(url='' or url ~ '^/[a-zA-Z0-9/_.,?=#%-]*$' or url ~ '^https://[a-zA-Z0-9.-]+(/[a-zA-Z0-9/_.,?=#%&+-]*)?$'),
 check(id<>'tudastar' or access='free')
);
create table public.sp360_products(
 code text primary key, name text not null, amount numeric(12,2) not null check(amount>=0),
 currency text not null default 'HUF' check(currency='HUF'), days integer not null default 30 check(days between 1 and 3650),
 plan text check(plan in ('basic','pro','bundle')), app_ids text[] not null default '{}',
 approved boolean not null default false, active boolean not null default false,
 revision integer not null default 1, updated_at timestamptz not null default now(),
 check(not active or approved)
);
insert into public.sp360_products(code,name,amount,plan,approved,active) values
 ('plan_360_basic_30d','SzakiPiac 360 Alap',1990,'basic',true,true),
 ('plan_360_pro_30d','SzakiPiac 360 PRO',4990,'pro',true,true),
 ('plan_bundle_30d','Szaki Digitális Csomag',6990,'bundle',true,true),
 ('plan_360_30d','Korábbi SzakiPiac 360',3990,'pro',true,true),
 ('ad_premium','Prémium hirdetés',990,null,true,true),
 ('ad_extra','Extra hirdetés',1990,null,true,true);
insert into public.sp360_products(code,name,amount,app_ids) values
 ('app_gipszkarton_30d','Gipszkarton PRO – javaslat',2490,array['gipszkarton']),
 ('app_burkolat_30d','Burkolattervező PRO – javaslat',2490,array['burkolat']),
 ('app_ajanlat_30d','Árajánlat PRO+ – javaslat',2490,array['ajanlat']),
 ('app_energia_30d','Energia PRO – javaslat',1990,array['energia']);

create table public.sp360_settings(
 id boolean primary key default true check(id), delivery_enabled boolean not null default false,
 notifications_since timestamptz not null default now(),
 test_mode boolean not null default true, test_emails text[] not null default '{}',
 reminder_days integer[] not null default array[7,1], hourly_limit integer not null default 30 check(hourly_limit between 1 and 500),
 diary_url text not null default '', updated_at timestamptz not null default now()
);
insert into public.sp360_settings(id) values(true);
create table public.sp360_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 favorites text[] not null default '{}', recent text[] not null default '{}',
 news_email boolean not null default false, news_push boolean not null default false,
 news_apps text[] not null default '{}', interests text[] not null default '{}',
 jobs_email boolean not null default false, jobs_push boolean not null default false,
 jobs_mode text not null default 'off' check(jobs_mode in ('off','instant','daily')),
 professions text[] not null default '{}', counties text[] not null default '{}',
 urgencies text[] not null default '{}', national boolean not null default true,
 job_types text[] not null default array['megrendelo','nyilvanos_forras','kozbeszerzes'],
 unsubscribe_token uuid not null unique default gen_random_uuid(),
 consent_at timestamptz, updated_at timestamptz not null default now()
);
create table public.sp360_grants(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 app_id text references public.sp360_apps(id), plan text check(plan in ('basic','pro','bundle')),
 source text not null, source_key text not null unique, starts_at timestamptz not null default now(),
 expires_at timestamptz, revoked_at timestamptz, created_at timestamptz not null default now(),
 check(app_id is not null or plan is not null), check(expires_at is null or expires_at>starts_at)
);
create index on public.sp360_grants(user_id,expires_at);
create table public.sp360_projects(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 app_id text not null references public.sp360_apps(id), title text not null check(length(title) between 1 and 200),
 payload jsonb not null, revision integer not null default 1, updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(), check(pg_column_size(payload)<5000000)
);
create table public.sp360_events(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null, event_key text not null, payload jsonb not null,
 created_at timestamptz not null default now(), unique(user_id,event_key)
);
create table public.sp360_inbox(
 event_id uuid primary key references public.sp360_events(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, read_at timestamptz
);
create table public.sp360_outbox(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.sp360_events(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 channel text not null check(channel in ('email','push')), destination text not null default '',
 state text not null default 'pending' check(state in ('pending','processing','accepted','delivered','failed','cancelled')),
 attempts integer not null default 0, not_before timestamptz not null default now(), lease_until timestamptz,
 lease_token uuid, provider_id text, last_error text, accepted_at timestamptz,
 unique(event_id,channel,destination)
);
create index on public.sp360_outbox(state,not_before);
create table public.sp360_audit(
 id uuid primary key default gen_random_uuid(), actor uuid references auth.users(id),
 action text not null, target text not null, before_data jsonb, after_data jsonb,
 reason text not null, created_at timestamptz not null default now()
);
create table public.sp360_commands(
 id uuid primary key default gen_random_uuid(), actor uuid not null references auth.users(id),
 action text not null, payload jsonb not null, preview jsonb,
 created_at timestamptz not null default now(), applied_at timestamptz
);
create table public.sp360_news(
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 1 and 150),
 body text not null check(length(body) between 1 and 8000), app_id text references public.sp360_apps(id),
 target_plan text, target_users uuid[], version text, status text not null default 'draft' check(status in ('draft','published')),
 created_at timestamptz not null default now(), published_at timestamptz
);

alter table public.szakipiac_360_payments add column if not exists product_snapshot jsonb;
alter table public.szakipiac_360_payments add column if not exists activated_at timestamptz;
alter table public.szakipiac_360_payments add column if not exists capture_id text;
create unique index if not exists sp360_capture_unique on public.szakipiac_360_payments(capture_id) where capture_id is not null;

-- Every new table is private by default; no browser can write outbox, grants or catalog.
do $$ declare t text; begin
 foreach t in array array['apps','products','settings','preferences','grants','projects','events','inbox','outbox','audit','commands','news'] loop
  execute format('alter table public.sp360_%I enable row level security',t);
  execute format('revoke all on public.sp360_%I from anon,authenticated',t);
  execute format('grant all on public.sp360_%I to service_role',t);
 end loop;
end $$;
grant select on public.sp360_apps to anon,authenticated;
create policy catalog_read on public.sp360_apps for select using(status<>'hidden' or public.sp360_admin());
grant select on public.sp360_products to authenticated;
create policy products_read on public.sp360_products for select to authenticated using((active and approved) or public.sp360_admin());
grant select,insert,update on public.sp360_preferences to authenticated;
create policy preferences_own on public.sp360_preferences for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select on public.sp360_grants,public.sp360_projects,public.sp360_events,public.sp360_inbox to authenticated;
create policy grants_own on public.sp360_grants for select to authenticated using(user_id=auth.uid() or public.sp360_admin());
create policy projects_own on public.sp360_projects for select to authenticated using(user_id=auth.uid());
create policy events_own on public.sp360_events for select to authenticated using(user_id=auth.uid() or public.sp360_admin());
create policy inbox_own on public.sp360_inbox for select to authenticated using(user_id=auth.uid());
grant update(read_at) on public.sp360_inbox to authenticated;
create policy inbox_update on public.sp360_inbox for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select on public.sp360_settings,public.sp360_audit,public.sp360_commands,public.sp360_outbox,public.sp360_news to authenticated;
create policy settings_admin on public.sp360_settings for select to authenticated using(public.sp360_admin());
create policy audit_admin on public.sp360_audit for select to authenticated using(public.sp360_admin());
create policy commands_admin on public.sp360_commands for select to authenticated using(public.sp360_admin());
create policy outbox_admin on public.sp360_outbox for select to authenticated using(public.sp360_admin());
create policy news_read on public.sp360_news for select to authenticated using(status='published' or public.sp360_admin());

create or replace function public.sp360_access(p_app text default null,p_user uuid default auth.uid())
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_plan text:='free'; v_rank integer:=0; v_app boolean:=false; v_access text; v_status text;
begin
 if p_user is null then return jsonb_build_object('plan','free','allowed',p_app in ('tudastar','gipszkarton','burkolat','energia','napi-asszisztens')); end if;
 if p_user is distinct from auth.uid() and auth.role()<>'service_role' and not public.sp360_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 select coalesce(max(case plan when 'basic' then 1 when 'pro' then 2 when 'bundle' then 3 else 0 end),0) into v_rank from (
  select plan from public.szakipiac_360_entitlements where user_id=p_user and (expires_at is null or expires_at>now())
  union all select plan from public.sp360_grants where user_id=p_user and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now())
 ) q;
 v_plan:=(array['free','basic','pro','bundle'])[v_rank+1];
 if public.sp360_admin() and p_user=auth.uid() then v_plan:='admin'; v_rank:=4; end if;
 select access,status into v_access,v_status from public.sp360_apps where id=p_app;
 v_app:=exists(select 1 from public.sp360_grants where user_id=p_user and app_id=p_app and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now()));
 return jsonb_build_object('plan',v_plan,'individual',v_app,'allowed',coalesce(v_status in ('active','beta') and (v_access in ('free','existing') or v_app or (v_access='basic' and v_rank>=1) or (v_access='pro' and v_rank>=2)),false));
end $$;

create or replace function public.sp360_emit(p_user uuid,p_kind text,p_key text,p_payload jsonb,p_service boolean default true)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare e uuid; pref public.sp360_preferences; sub record; mail boolean:=p_service; push boolean:=false;
begin
 insert into public.sp360_events(user_id,kind,event_key,payload) values(p_user,p_kind,p_key,p_payload)
 on conflict(user_id,event_key) do nothing returning id into e;
 if e is null then return null; end if;
 insert into public.sp360_inbox(event_id,user_id) values(e,p_user);
 select * into pref from public.sp360_preferences where user_id=p_user;
 if not p_service then
  if p_kind in ('job','digest') then mail:=coalesce(pref.jobs_email,false) and (pref.jobs_mode='instant' or p_kind='digest'); push:=coalesce(pref.jobs_push,false) and pref.jobs_mode='instant';
  else mail:=coalesce(pref.news_email,false); push:=coalesce(pref.news_push,false); end if;
 end if;
 if p_kind='job' and exists(select 1 from public.sp360_roles where user_id=p_user and active) then push:=false; end if;
 if mail then insert into public.sp360_outbox(event_id,user_id,channel) values(e,p_user,'email'); end if;
 if push then
  for sub in select endpoint from public.munkafigyelo_push_feliratkozasok where user_id=p_user and aktiv loop
   insert into public.sp360_outbox(event_id,user_id,channel,destination) values(e,p_user,'push',sub.endpoint) on conflict do nothing;
  end loop;
 end if;
 return e;
end $$;

create or replace function public.sp360_legacy_event() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if current_setting('sp360.projection',true)='on' then return new; end if;
 if tg_op='UPDATE' and new.plan is not distinct from old.plan and new.expires_at is not distinct from old.expires_at then return new; end if;
 if new.plan<>'free' then
  insert into public.sp360_grants(user_id,plan,source,source_key,starts_at,expires_at,revoked_at)
  values(new.user_id,new.plan,'legacy','legacy:'||new.user_id,least(now(),coalesce(new.expires_at,now())-interval '1 second'),new.expires_at,null)
  on conflict(source_key) do update set plan=excluded.plan,expires_at=excluded.expires_at,starts_at=excluded.starts_at,revoked_at=null;
 else update public.sp360_grants set revoked_at=now() where source_key='legacy:'||new.user_id; end if;
 perform public.sp360_emit(new.user_id,'access','legacy:'||new.user_id||':'||gen_random_uuid(),jsonb_build_object('title','A SzakiPiac hozzáférésed megváltozott','plan',new.plan,'expires_at',new.expires_at,'source',new.source,'url','/fiokom.html'));
 return new;
end $$;
insert into public.sp360_grants(user_id,plan,source,source_key,starts_at,expires_at)
 select user_id,plan,'legacy','legacy:'||user_id,least(created_at,coalesce(expires_at,created_at)-interval '1 second'),expires_at
 from public.szakipiac_360_entitlements where plan in ('basic','pro','bundle');
create trigger sp360_legacy_changed after insert or update on public.szakipiac_360_entitlements for each row execute function public.sp360_legacy_event();

create or replace function public.sp360_project_plan(p_user uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare p text; exp timestamptz; begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,360));
 select plan into p from public.sp360_grants where user_id=p_user and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now()) and plan is not null
 order by case plan when 'bundle' then 3 when 'pro' then 2 else 1 end desc limit 1;
 if p is not null then
  select case when bool_or(expires_at is null) then null else max(expires_at) end into exp from public.sp360_grants where user_id=p_user and plan=p and revoked_at is null and starts_at<=now() and (expires_at is null or expires_at>now());
 end if;
 perform set_config('sp360.projection','on',true);
 insert into public.szakipiac_360_entitlements(user_id,plan,expires_at,source,updated_at) values(p_user,coalesce(p,'free'),exp,'360',now())
 on conflict(user_id) do update set plan=excluded.plan,expires_at=excluded.expires_at,source=excluded.source,updated_at=now();
 perform set_config('sp360.projection','off',true);
end $$;

create or replace function public.sp360_finalize_payment(p_order text,p_user uuid,p_capture jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare pay public.szakipiac_360_payments; snap jsonb; cap jsonb; until_at timestamptz; app text; days integer; begin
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
  insert into public.sp360_grants(user_id,plan,source,source_key,expires_at) values(p_user,snap->>'plan','paypal','payment:'||pay.id,until_at);
 end if;
 for app in select jsonb_array_elements_text(coalesce(snap->'app_ids','[]')) loop
  if app='tudastar' then raise exception 'book_is_free'; end if;
  insert into public.sp360_grants(user_id,app_id,source,source_key,expires_at) values(p_user,app,'paypal','payment:'||pay.id||':'||app,now()+make_interval(days=>days));
 end loop;
 update public.szakipiac_360_payments set status='completed',provider_payload=p_capture,completed_at=now(),activated_at=now(),capture_id=cap->>'id' where id=pay.id;
 perform public.sp360_project_plan(p_user);
 perform public.sp360_emit(p_user,'purchase','purchase:'||pay.id,jsonb_build_object('title','Sikeres SzakiPiac vásárlás','product',snap,'amount',pay.amount,'expires_at',until_at,'url','/fiokom.html'));
 return jsonb_build_object('verified',true,'product_code',pay.product_code,'access_expires_at',until_at);
end $$;

create or replace function public.sp360_save_project(p_id uuid,p_app text,p_title text,p_payload jsonb,p_revision integer default 0)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare row public.sp360_projects; begin
 if auth.uid() is null or not coalesce((public.sp360_access(p_app)->>'allowed')::boolean,false) then raise exception 'access_denied' using errcode='42501'; end if;
 -- For currently free apps, free local work stays free; cloud writes require a paid/app grant.
 if p_app in ('gipszkarton','burkolat','energia') and not public.sp360_admin() and not (public.sp360_access(p_app)->>'individual')::boolean then raise exception 'cloud_access_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,361));
 select * into row from public.sp360_projects where id=p_id for update;
 if row.id is not null and row.user_id<>auth.uid() then raise exception 'forbidden' using errcode='42501'; end if;
 if row.id is not null and row.app_id<>p_app then raise exception 'app_mismatch'; end if;
 if row.id is not null and row.payload=p_payload and row.title=p_title then return to_jsonb(row); end if;
 if coalesce(row.revision,0)<>p_revision then raise exception 'revision_conflict' using errcode='40001'; end if;
 insert into public.sp360_projects(id,user_id,app_id,title,payload) values(p_id,auth.uid(),p_app,p_title,p_payload)
 on conflict(id) do update set title=excluded.title,payload=excluded.payload,revision=sp360_projects.revision+1,updated_at=now() returning * into row;
 return to_jsonb(row);
end $$;

create or replace function public.sp360_admin_preview(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare i uuid; prev jsonb; begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 if p_action not in ('grant','revoke','extend','app','product','settings','email_settings','legacy_access','news','publish') then raise exception 'invalid_action'; end if;
 if length(coalesce(p_payload->>'reason',''))<3 then raise exception 'reason_required'; end if;
 if p_action in ('grant','revoke','extend','legacy_access') then
  if p_action in ('grant','legacy_access') then
   if not exists(select 1 from auth.users where id=(p_payload->>'user_id')::uuid) then raise exception 'user_not_found'; end if;
   prev:=jsonb_build_object('user_id',p_payload->>'user_id','current_access',public.sp360_access(null,(p_payload->>'user_id')::uuid));
  else select to_jsonb(g) into prev from public.sp360_grants g where id=(p_payload->>'id')::uuid; if prev is null then raise exception 'grant_not_found'; end if; end if;
 elsif p_action='publish' then
  select to_jsonb(n)||jsonb_build_object('recipient_ids',coalesce((select jsonb_agg(p.user_id) from public.sp360_preferences p
   where (p.news_email or p.news_push) and (n.app_id is null or n.app_id=any(p.news_apps) or cardinality(p.news_apps)=0)
   and (n.target_users is null or p.user_id=any(n.target_users))
   and (n.target_plan is null or public.sp360_access(null,p.user_id)->>'plan'=n.target_plan)),'[]'::jsonb)) into prev
   from public.sp360_news n where id=(p_payload->>'id')::uuid and n.status='draft';
  if prev is null then raise exception 'draft_required';end if;
  prev:=prev||jsonb_build_object('recipient_count',jsonb_array_length(prev->'recipient_ids'));
 elsif p_action='app' then select to_jsonb(a) into prev from public.sp360_apps a where id=p_payload->>'id';
 elsif p_action='product' then select to_jsonb(pr) into prev from public.sp360_products pr where code=p_payload->>'code';
 elsif p_action in ('settings','email_settings') then select to_jsonb(s) into prev from public.sp360_settings s where id;
 else prev:=null; end if;
 insert into public.sp360_commands(actor,action,payload,preview) values(auth.uid(),p_action,p_payload,prev) returning id into i;
 return jsonb_build_object('command_id',i,'before',prev,'after',p_payload,'expires_in_minutes',15);
end $$;

create or replace function public.sp360_admin_apply(p_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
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
  insert into public.sp360_products(code,name,amount,days,plan,app_ids,approved,active)
  values(p->>'code',p->>'name',(p->>'amount')::numeric,coalesce((p->>'days')::int,30),nullif(p->>'plan',''),array(select jsonb_array_elements_text(coalesce(p->'app_ids','[]'))),coalesce((p->>'approved')::bool,false),coalesce((p->>'active')::bool,false))
  on conflict(code) do update set name=excluded.name,amount=excluded.amount,days=excluded.days,plan=excluded.plan,app_ids=excluded.app_ids,approved=excluded.approved,active=excluded.active,revision=sp360_products.revision+1,updated_at=now();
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
end $$;

create or replace function public.sp360_unsubscribe(p_token uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update public.sp360_preferences set news_email=false,news_push=false,jobs_email=false,jobs_push=false,jobs_mode='off',updated_at=now() where unsubscribe_token=p_token;
 return true;
end $$;

-- Refresh the projection and enqueue reminders. Re-running never duplicates an event.
create or replace function public.sp360_tick() returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare g record; d integer; count_n integer:=0; begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501'; end if;
 for g in select * from public.sp360_grants where revoked_at is null and expires_at is not null loop
  if g.expires_at<=now() and g.expires_at>=(select notifications_since from public.sp360_settings where id) then
   perform public.sp360_emit(g.user_id,'expiry','expiry:'||g.id||':'||g.expires_at,jsonb_build_object('title','Egy SzakiPiac hozzáférésed lejárt','grant',to_jsonb(g),'url','/fiokom.html'));
   perform public.sp360_project_plan(g.user_id);
  else
   foreach d in array (select reminder_days from public.sp360_settings where id) loop
    if g.expires_at-now()<=make_interval(days=>d) and g.expires_at-now()>make_interval(days=>greatest(d-1,0)) then
     perform public.sp360_emit(g.user_id,'reminder','reminder:'||g.id||':'||g.expires_at||':'||d,jsonb_build_object('title','Hamarosan lejár egy SzakiPiac hozzáférésed','grant',to_jsonb(g),'days',d,'url','/fiokom.html'));
    end if;
   end loop;
  end if;
  count_n:=count_n+1;
 end loop;
 -- Cancel pre-extension reminders and revoked grant notices still awaiting delivery.
 update public.sp360_outbox o set state='cancelled' from public.sp360_events e,public.sp360_grants gr
 where o.event_id=e.id and o.state in ('pending','failed') and e.kind in ('reminder','expiry') and e.payload#>>'{grant,id}'=gr.id::text
 and ((e.payload#>>'{grant,expires_at}')::timestamptz is distinct from gr.expires_at or gr.revoked_at is not null);
 return jsonb_build_object('checked',count_n);
end $$;

create or replace function public.sp360_claim(p_limit integer default 20) returns setof public.sp360_outbox language plpgsql security definer set search_path=public,pg_temp as $$
declare settings public.sp360_settings; capacity integer; begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501'; end if;
 select * into settings from public.sp360_settings where id for update;
 if not settings.delivery_enabled then return; end if;
 select greatest(settings.hourly_limit-count(*)::integer,0) into capacity from public.sp360_outbox where accepted_at>now()-interval '1 hour' or state='processing' and lease_until>now();
 return query update public.sp360_outbox set state='processing',attempts=attempts+1,lease_until=now()+interval '5 minutes',lease_token=gen_random_uuid()
 where id in(select o.id from public.sp360_outbox o join public.sp360_events e on e.id=o.event_id join auth.users u on u.id=o.user_id
 where (o.state in ('pending','failed') or o.state='processing' and o.lease_until<now()) and o.not_before<=now() and o.attempts<8
 and (not settings.test_mode or lower(coalesce(o.email_to,u.email))=any(settings.test_emails) or lower(coalesce(o.email_to,u.email))=lower(settings.test_email))
 order by o.not_before for update of o skip locked limit least(greatest(p_limit,0),20,capacity)) returning *;
end $$;

-- Explicit privilege lists: SECURITY DEFINER helpers are never public RPCs.
revoke all on function public.sp360_emit(uuid,text,text,jsonb,boolean),public.sp360_legacy_event(),public.sp360_project_plan(uuid),public.sp360_finalize_payment(text,uuid,jsonb),public.sp360_tick(),public.sp360_claim(integer) from public,anon,authenticated;
grant execute on function public.sp360_emit(uuid,text,text,jsonb,boolean),public.sp360_finalize_payment(text,uuid,jsonb),public.sp360_tick(),public.sp360_claim(integer) to service_role;
revoke all on function public.sp360_access(text,uuid),public.sp360_save_project(uuid,text,text,jsonb,integer),public.sp360_admin_preview(text,jsonb),public.sp360_admin_apply(uuid) from public,anon;
grant execute on function public.sp360_access(text,uuid),public.sp360_save_project(uuid,text,text,jsonb,integer),public.sp360_admin_preview(text,jsonb),public.sp360_admin_apply(uuid) to authenticated,service_role;
revoke all on function public.sp360_unsubscribe(uuid) from public;
grant execute on function public.sp360_unsubscribe(uuid) to anon,authenticated;
commit;
