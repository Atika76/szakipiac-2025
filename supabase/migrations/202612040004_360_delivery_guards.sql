begin;
alter table public.sp360_products add constraint sp360_huf_whole check(amount=trunc(amount));
alter table public.sp360_preferences add column jobs_configured boolean not null default false;
alter table public.sp360_settings add column offline_paid_hours integer check(offline_paid_hours between 1 and 720);
-- Disabled by default: a business decision and a signed server licence are prerequisites.
create or replace function public.sp360_test_news(p_id uuid) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare n public.sp360_news;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into n from public.sp360_news where id=p_id and status='draft';if n.id is null then raise exception 'draft_required';end if;
 return public.sp360_emit(auth.uid(),'test_news','test-news:'||p_id||':'||gen_random_uuid(),jsonb_build_object('title','TESZT: '||n.title,'body',n.body,'news_id',n.id,'app_id',n.app_id,'version',n.version,'url','/admin360.html'),true);
end $$;
revoke all on function public.sp360_test_news(uuid) from public,anon;
grant execute on function public.sp360_test_news(uuid) to authenticated;

create table public.sp360_legacy_push_log(
 lead_id uuid references public.munkafigyelo_hirdetesek(id) on delete cascade,
 subscription_id uuid references public.munkafigyelo_push_feliratkozasok(id) on delete cascade,
 state text not null default 'processing', lease_until timestamptz not null default now()+interval '5 minutes',
 primary key(lead_id,subscription_id)
);
alter table public.sp360_legacy_push_log enable row level security;
revoke all on public.sp360_legacy_push_log from anon,authenticated;
grant all on public.sp360_legacy_push_log to service_role;
create or replace function public.sp360_claim_legacy_push(p_lead uuid,p_subscription uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.sp360_legacy_push_log;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 insert into public.sp360_legacy_push_log(lead_id,subscription_id) values(p_lead,p_subscription) on conflict do nothing returning * into r;
 if r.lead_id is not null then return true;end if;
 update public.sp360_legacy_push_log set state='processing',lease_until=now()+interval '5 minutes' where lead_id=p_lead and subscription_id=p_subscription and (state='failed' or state='processing' and lease_until<now()) returning * into r;
 return r.lead_id is not null;
end $$;
revoke all on function public.sp360_claim_legacy_push(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sp360_claim_legacy_push(uuid,uuid) to service_role;
commit;
