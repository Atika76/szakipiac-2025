begin;
grant execute on function public.sp360_admin() to anon;
create table public.sp360_digest_items(
 user_id uuid references auth.users(id) on delete cascade, lead_id uuid references public.munkafigyelo_hirdetesek(id) on delete cascade,
 digest_day date not null, created_at timestamptz not null default now(), sent_at timestamptz,
 primary key(user_id,lead_id)
);
alter table public.sp360_digest_items enable row level security;
revoke all on public.sp360_digest_items from anon,authenticated;
grant all on public.sp360_digest_items to service_role;
create table public.sp360_source_runs(
 id uuid primary key default gen_random_uuid(), source text not null, result jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.sp360_source_runs enable row level security;
revoke all on public.sp360_source_runs from anon,authenticated;
grant all on public.sp360_source_runs to service_role;
grant select on public.sp360_source_runs to authenticated;
create policy source_runs_admin on public.sp360_source_runs for select to authenticated using(public.sp360_admin());

create or replace function public.sp360_job_match(p public.sp360_preferences,l public.munkafigyelo_hirdetesek) returns boolean
language sql stable set search_path=public,pg_temp as $$
 select l.allapot='aktiv' and l.lejar_at>now()
 and (l.forras_tipus='megrendelo' or coalesce(trim(l.forras_url),'')<>'')
 and (cardinality(p.professions)=0 or l.szakma=any(p.professions))
 and (cardinality(p.counties)=0 or l.megye=any(p.counties) or l.megye='Országos' and p.national)
 and (p.national or l.megye<>'Országos')
 and (cardinality(p.urgencies)=0 or l.surgosseg=any(p.urgencies))
 and l.forras_tipus=any(p.job_types)
$$;
create or replace function public.sp360_job_event() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare u record; p public.sp360_preferences; eid uuid; begin
 if new.allapot<>'aktiv' or new.lejar_at<=now() then return new; end if;
 if tg_op='UPDATE' and old.allapot='aktiv' then return new; end if;
 -- All registered users have an inbox; e-mail/push stay opt-in.
 for u in select id from auth.users loop
  select * into p from public.sp360_preferences where user_id=u.id;
  if p.user_id is null then
   p.professions:='{}';p.counties:='{}';p.urgencies:='{}';p.job_types:=array['megrendelo','nyilvanos_forras','kozbeszerzes'];p.national:=true;
  end if;
  if public.sp360_job_match(p,new) then
   eid:=public.sp360_emit(u.id,'job','job:'||new.id,jsonb_build_object('title',case when new.forras_tipus='kozbeszerzes' then 'Új közbeszerzés' else 'Új munkalehetőség' end,'body',new.cim,'lead_id',new.id,'profession',new.szakma,'county',new.megye,'location',new.telepules,'deadline',new.lejar_at,'source',new.forras_url,'url','/index.html#munkafigyelo'),false);
   if eid is not null and p.jobs_mode='daily' and p.jobs_email then
    insert into public.sp360_digest_items(user_id,lead_id,digest_day) values(u.id,new.id,(now() at time zone 'Europe/Budapest')::date+case when (now() at time zone 'Europe/Budapest')::time>=time '17:00' then 1 else 0 end) on conflict do nothing;
   end if;
  end if;
 end loop;
 return new;
end $$;
create trigger sp360_new_job after insert or update of allapot on public.munkafigyelo_hirdetesek for each row execute function public.sp360_job_event();

create or replace function public.sp360_digest() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare u record; items jsonb; n integer:=0; day date:=(now() at time zone 'Europe/Budapest')::date; begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501'; end if;
 -- A daily batch is emitted after 17:00 Budapest time, independently of collection.
 if (now() at time zone 'Europe/Budapest')::time<time '17:00' then return 0; end if;
 for u in select distinct d.user_id from public.sp360_digest_items d join public.sp360_preferences p on p.user_id=d.user_id where d.sent_at is null and d.digest_day<=day and p.jobs_mode='daily' and p.jobs_email loop
  select jsonb_agg(jsonb_build_object('title',l.cim,'location',l.telepules,'source',l.forras_url,'deadline',l.lejar_at,'id',l.id)) into items
  from public.sp360_digest_items d join public.munkafigyelo_hirdetesek l on l.id=d.lead_id join public.sp360_preferences p on p.user_id=d.user_id
  where d.user_id=u.user_id and d.sent_at is null and d.digest_day<=day and public.sp360_job_match(p,l);
  if items is not null then
   perform public.sp360_emit(u.user_id,'digest','digest:'||day,jsonb_build_object('title','Napi SzakiPiac munkaösszefoglaló','items',items,'url','/index.html#munkafigyelo'),false);n:=n+1;
   update public.sp360_digest_items set sent_at=now() where user_id=u.user_id and digest_day<=day and sent_at is null;
  end if;
 end loop;
 return n;
end $$;

create or replace function public.sp360_delivery_valid(p_id uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.sp360_events;p public.sp360_preferences;g public.sp360_grants;l public.munkafigyelo_hirdetesek;o public.sp360_outbox;items jsonb;pkg record;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501'; end if;
 select * into o from public.sp360_outbox where id=p_id;
 select * into e from public.sp360_events where id=o.event_id;
 select * into p from public.sp360_preferences where user_id=o.user_id;
 if e.kind in ('news','job','digest') then
  if e.kind='news' and not coalesce(case when o.channel='email' then p.news_email else p.news_push end,false) then return false; end if;
  if e.kind='news' and e.payload->>'app_id' is not null and cardinality(p.news_apps)>0 and not (e.payload->>'app_id'=any(p.news_apps)) then return false;end if;
  if e.kind in ('job','digest') and (p.jobs_mode='off' or not coalesce(case when o.channel='email' then p.jobs_email else p.jobs_push end,false)) then return false; end if;
  if e.kind='job' then
   if p.jobs_mode<>'instant' then return false; end if;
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
revoke all on function public.sp360_job_match(public.sp360_preferences,public.munkafigyelo_hirdetesek),public.sp360_job_event(),public.sp360_digest(),public.sp360_delivery_valid(uuid) from public,anon,authenticated;
grant execute on function public.sp360_digest(),public.sp360_delivery_valid(uuid) to service_role;
commit;
