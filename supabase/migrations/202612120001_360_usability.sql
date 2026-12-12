begin;
-- Only personal inbox dismissal, never delete events or payment/audit records.
alter table public.sp360_inbox add column if not exists dismissed_at timestamptz;
grant update(dismissed_at) on public.sp360_inbox to authenticated;
create or replace function public.sp360_my_inbox(p_limit integer default 200) returns table(event_id uuid,read_at timestamptz,sp360_events jsonb) language sql stable security invoker set search_path=public,pg_temp as $$
 select i.event_id,i.read_at,to_jsonb(e) from public.sp360_inbox i join public.sp360_events e on e.id=i.event_id
 where i.user_id=auth.uid() and i.dismissed_at is null order by e.created_at desc limit least(greatest(p_limit,1),500)
$$;
create or replace function public.sp360_inbox_bulk(p_action text) returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if p_action='read' then update public.sp360_inbox set read_at=now() where user_id=auth.uid() and read_at is null and dismissed_at is null;
 elsif p_action='dismiss_read' then update public.sp360_inbox set dismissed_at=now() where user_id=auth.uid() and read_at is not null and dismissed_at is null;
 elsif p_action='dismiss_all' then update public.sp360_inbox set dismissed_at=now() where user_id=auth.uid() and dismissed_at is null;
 else raise exception 'invalid_action';end if;
end $$;
revoke all on function public.sp360_my_inbox(integer),public.sp360_inbox_bulk(text) from public,anon;
grant execute on function public.sp360_my_inbox(integer),public.sp360_inbox_bulk(text) to authenticated;

-- Private message dismissal; other participant retains their copy.
create table if not exists public.sp360_hidden_messages(user_id uuid not null references auth.users(id) on delete cascade,message_id text not null,hidden_at timestamptz not null default now(),primary key(user_id,message_id));
alter table public.sp360_hidden_messages enable row level security;
revoke all on public.sp360_hidden_messages from anon,authenticated;
grant select on public.sp360_hidden_messages to authenticated;
drop policy if exists sp360_hidden_own on public.sp360_hidden_messages;
create policy sp360_hidden_own on public.sp360_hidden_messages for select to authenticated using(user_id=auth.uid());
create or replace function public.sp360_hide_messages(p_message text default null,p_other text default null) returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare n integer;begin
 if auth.uid() is null or (p_message is null and p_other is null) then raise exception 'forbidden';end if;
 insert into public.sp360_hidden_messages(user_id,message_id)
 select auth.uid(),m.id::text from public.szakember_messages m where (m.from_visitor_id::text=auth.uid()::text or m.to_user_id::text=auth.uid()::text)
 and (p_message is null or m.id::text=p_message)
 and (p_other is null or (m.from_visitor_id::text=p_other::text or m.to_user_id::text=p_other::text))
 on conflict do nothing;
 get diagnostics n=row_count;
 update public.szakember_messages m set is_read=true where m.to_user_id::text=auth.uid()::text and m.is_read is false and exists(select 1 from public.sp360_hidden_messages h where h.user_id=auth.uid() and h.message_id=m.id::text);
 return n;
end $$;
create or replace function public.sp360_visible_messages(p_other text default null,p_limit integer default 300) returns setof public.szakember_messages language sql stable security definer set search_path=public,pg_temp as $$
 select m.* from public.szakember_messages m where (m.from_visitor_id::text=auth.uid()::text or m.to_user_id::text=auth.uid()::text)
 and (p_other is null or (m.from_visitor_id::text=p_other::text or m.to_user_id::text=p_other::text))
 and not exists(select 1 from public.sp360_hidden_messages h where h.user_id=auth.uid() and h.message_id=m.id::text)
 order by m.created_at desc limit least(greatest(p_limit,1),500)
$$;
revoke all on function public.sp360_hide_messages(text,text),public.sp360_visible_messages(text,integer) from public,anon;
grant execute on function public.sp360_hide_messages(text,text),public.sp360_visible_messages(text,integer) to authenticated;

-- No duplicate charges for active individual or included access; valid upgrades allowed.
create or replace function public.sp360_check_purchase_access(p_user uuid,p_product text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.sp360_products; r jsonb; a text; current_rank integer; requested_rank integer;begin
 if auth.role()<>'service_role' then raise exception 'forbidden';end if;
 select * into p from public.sp360_products where code=p_product;
 if p.code is null then return;end if;
 if p.plan is null and coalesce(cardinality(p.app_ids),0)=0 then return;end if;
 if public.sp360_has_admin(p_user) then raise exception 'already_active_access';end if;
 if p.plan is not null then
 r:=public.sp360_access(null,p_user);
 current_rank:=case r->>'plan' when 'basic' then 1 when 'pro' then 2 when 'bundle' then 3 else 0 end;
 requested_rank:=case p.plan when 'basic' then 1 when 'pro' then 2 when 'bundle' then 3 else 99 end;
 if current_rank>=requested_rank then raise exception 'already_active_access';end if;
 else
 foreach a in array p.app_ids loop
 r:=public.sp360_access(a,p_user);
 if coalesce((r->>'pro')::boolean,false) then raise exception 'already_active_access';end if;
 end loop;end if;
end $$;
revoke all on function public.sp360_check_purchase_access(uuid,text) from public,anon,authenticated;
grant execute on function public.sp360_check_purchase_access(uuid,text) to service_role;

create or replace function public.sp360_admin_preview(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare i uuid; prev jsonb; begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 if p_action not in ('grant','revoke','extend','app','product','settings','email_settings','legacy_access','news','publish') then raise exception 'invalid_action'; end if;
 if length(trim(coalesce(p_payload->>'reason','')))<3 then p_payload:=p_payload||jsonb_build_object('reason','Adminisztrátori módosítás'); end if;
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
create or replace function public.sp360_admin_user_preview(p_user uuid,p_changes jsonb,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare changes jsonb:='{}';v jsonb;snapshot jsonb;expires timestamptz;i uuid;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 if length(trim(coalesce(p_reason,'')))<3 then p_reason:='Felhasználói csomag módosítása';end if;
 if not exists(select 1 from auth.users where id=p_user) then raise exception 'user_not_found';end if;
 if jsonb_typeof(p_changes) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_changes) k where k not in ('advertising','access')) then raise exception 'invalid_changes';end if;
 if p_changes?'advertising' then
  v:=p_changes->'advertising';
  if jsonb_typeof(v) is distinct from 'object' or coalesce(v->>'csomag','') not in ('alap','premium','extra') or nullif(v->>'expires_at','') is null then raise exception 'invalid_ad_package';end if;
  expires:=(v->>'expires_at')::timestamptz;
  if not exists(select 1 from public.user_packages p where user_id=p_user and csomag=v->>'csomag' and expires_at=expires) then
   changes:=changes||jsonb_build_object('advertising',jsonb_build_object('csomag',v->>'csomag','expires_at',expires,'sync_ads',coalesce((v->>'sync_ads')::boolean,false)));
  end if;
 end if;
 if p_changes?'access' then
  v:=p_changes->'access';
  if jsonb_typeof(v) is distinct from 'object' or coalesce(v->>'plan','') not in ('free','basic','pro','bundle') then raise exception 'invalid_plan';end if;
  if v->>'plan'='free' then
   if exists(select 1 from public.sp360_grants where source_key='legacy:'||p_user and revoked_at is null) then changes:=changes||jsonb_build_object('access',jsonb_build_object('plan','free','expires_at',null));end if;
  else
   if nullif(v->>'expires_at','') is null then raise exception 'expiry_required';end if;
   expires:=(v->>'expires_at')::timestamptz;
   if not exists(select 1 from public.sp360_grants where source_key='legacy:'||p_user and plan=v->>'plan' and expires_at=expires and revoked_at is null) then
    changes:=changes||jsonb_build_object('access',jsonb_build_object('plan',v->>'plan','expires_at',expires));
   end if;
  end if;
 end if;
 if changes='{}'::jsonb then return jsonb_build_object('no_changes',true);end if;
 snapshot:=public.sp360_user_package_snapshot(p_user,changes?'advertising',changes?'access',coalesce((changes#>>'{advertising,sync_ads}')::boolean,false));
 insert into public.sp360_commands(actor,action,payload,preview) values(auth.uid(),'user_package_changes',jsonb_build_object('user_id',p_user,'changes',changes,'reason',trim(p_reason)),snapshot) returning id into i;
 return jsonb_build_object('command_id',i,'before',snapshot,'after',changes,'expires_in_minutes',15);
end $$;
CREATE OR REPLACE FUNCTION public.sp360_prepare_checkout(p_user uuid, p_request uuid, p_product text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare c public.sp360_checkouts;p public.sp360_products; rights jsonb;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 if p_user is null or p_request is null then raise exception 'invalid_checkout';end if;
 perform pg_advisory_xact_lock(hashtextextended('checkout:'||p_user||':'||p_request,0));
 select * into c from public.sp360_checkouts where user_id=p_user and request_id=p_request;
 if c.id is not null then
  if c.product_code<>p_product then raise exception 'checkout_product_conflict';end if;
  perform public.sp360_check_purchase_access(p_user,p_product);
  -- PayPal's order creation replay window is limited. Never reuse an ambiguous old request.
  if c.provider_order_id is null and c.created_at<now()-interval '5 hours' then raise exception 'checkout_manual_review_required';end if;
  return to_jsonb(c);
 end if;
 select * into p from public.sp360_products where code=p_product and approved and active;
 if p.code is null or public.sp360_product_price(p)<=0 or p.code='plan_360_30d' then raise exception 'product_not_available';end if;
 perform public.sp360_check_purchase_access(p_user,p_product);
 insert into public.sp360_checkouts(user_id,request_id,product_code,product_snapshot) values(p_user,p_request,p_product,to_jsonb(p)||jsonb_build_object('amount',public.sp360_product_price(p),'list_amount',p.amount)) returning * into c;
 return to_jsonb(c);
end $function$;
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
  if p_kind in ('job','digest') then mail:=coalesce(pref.jobs_email,false) and (pref.jobs_mode='instant' or p_kind='digest'); push:=p_kind='job' and coalesce(pref.jobs_push,false) and pref.jobs_mode<>'off';
  elsif p_kind='ad' then mail:=false;push:=coalesce(pref.jobs_push,false) and pref.jobs_mode<>'off';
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
create or replace function public.sp360_delivery_valid(p_id uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.sp360_events;p public.sp360_preferences;g public.sp360_grants;l public.munkafigyelo_hirdetesek;o public.sp360_outbox;items jsonb;pkg record;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501'; end if;
 select * into o from public.sp360_outbox where id=p_id;
 select * into e from public.sp360_events where id=o.event_id;
 select * into p from public.sp360_preferences where user_id=o.user_id;
 if e.kind='ad' and (o.channel<>'push' or not coalesce(p.jobs_push,false) or p.jobs_mode='off') then return false; end if;
 if e.kind in ('news','job','digest') then
  if e.kind='news' and not coalesce(case when o.channel='email' then p.news_email else p.news_push end,false) then return false; end if;
  if e.kind='news' and e.payload->>'app_id' is not null and cardinality(p.news_apps)>0 and not (e.payload->>'app_id'=any(p.news_apps)) then return false;end if;
  if e.kind in ('job','digest') and (p.jobs_mode='off' or not coalesce(case when o.channel='email' then p.jobs_email else p.jobs_push end,false)) then return false; end if;
  if e.kind='job' then
   if o.channel='email' and p.jobs_mode<>'instant' then return false; end if;
   select * into l from public.munkafigyelo_hirdetesek where id=(e.payload->>'lead_id')::uuid;
   if l.id is null or not public.sp360_job_match(p,l) then return false; end if;
  end if;
  if e.kind='digest' then
   select jsonb_agg(x.item) into items from jsonb_array_elements(coalesce(e.payload->'items','[]')) x(item)
   join public.munkafigyelo_hirdetesek lead on lead.id=(x.item->>'id')::uuid where public.sp360_job_match(p,lead);
   if items is null then return false;end if;
   update public.sp360_events set payload=jsonb_set(payload,'{items}',items) where id=e.id;
  end if;
 end if;
 if e.kind in ('expiry','reminder') then
  select * into g from public.sp360_grants where id=(e.payload#>>'{grant,id}')::uuid;
  if g.id is null or g.revoked_at is not null or g.expires_at is distinct from (e.payload#>>'{grant,expires_at}')::timestamptz then return false; end if;
 end if;
 if e.kind in ('ad_package_reminder','ad_package_expiry') then
  select * into pkg from public.user_packages where user_id=o.user_id;
  if not found then return false;end if;
  if pkg.expires_at is distinct from (e.payload#>>'{package,expires_at}')::timestamptz then return false;end if;
 end if;
 return e.id is not null;
end $$;
 
create or replace function public.sp360_new_ad_event() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare u record;begin
 for u in select p.user_id from public.sp360_preferences p where p.jobs_push and p.jobs_mode<>'off' and p.user_id::text is distinct from new.user_id::text loop
 perform public.sp360_emit(u.user_id,'ad','ad:'||new.id::text,jsonb_build_object('title','Új SzakiPiac-hirdetés','body',new.cim,'location',new.varos,'url','/index.html#home'),false);
 end loop;return new;
end $$;
revoke all on function public.sp360_new_ad_event() from public,anon,authenticated;
drop trigger if exists sp360_new_ad_notify on public.hirdetesek;
create trigger sp360_new_ad_notify after insert on public.hirdetesek for each row execute function public.sp360_new_ad_event();
-- Expedite an already retryable failed item; never replay accepted/sent messages.
create or replace function public.sp360_retry_delivery(p_id uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.sp360_admin() then raise exception 'forbidden';end if;
 update public.sp360_outbox o set not_before=now() from public.sp360_events e where o.id=p_id and e.id=o.event_id
 and o.state='failed' and o.attempts<8 and (o.channel='push' or e.created_at>now()-interval '23 hours')
 and coalesce(o.last_error,'') not in ('manual_review_after_idempotency_window','push_subscription_inactive');
 if not found then raise exception 'Az értesítés nem küldhető újra biztonságosan.';end if;
 return true;
end $$;
revoke all on function public.sp360_retry_delivery(uuid) from public,anon;
grant execute on function public.sp360_retry_delivery(uuid) to authenticated;
commit;
