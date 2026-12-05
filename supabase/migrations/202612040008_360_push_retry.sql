begin;
alter table public.sp360_legacy_push_log add column attempts integer not null default 1;
create or replace function public.sp360_claim_legacy_push(p_lead uuid,p_subscription uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.sp360_legacy_push_log;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 insert into public.sp360_legacy_push_log(lead_id,subscription_id) values(p_lead,p_subscription) on conflict do nothing returning * into r;
 if r.lead_id is not null then return true;end if;
 update public.sp360_legacy_push_log set state='processing',attempts=attempts+1,lease_until=now()+interval '5 minutes'
 where lead_id=p_lead and subscription_id=p_subscription and attempts<8 and (state='failed' or state='processing' and lease_until<now()) returning * into r;
 return r.lead_id is not null;
end $$;

create or replace function public.sp360_job_matches_user(p_user uuid,p_lead uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.sp360_preferences;l public.munkafigyelo_hirdetesek;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 select * into p from public.sp360_preferences where user_id=p_user;
 select * into l from public.munkafigyelo_hirdetesek where id=p_lead;
 return coalesce(public.sp360_job_match(p,l),false);
end $$;
revoke all on function public.sp360_job_matches_user(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sp360_job_matches_user(uuid,uuid) to service_role;

create or replace function public.sp360_legacy_retry_jobs() returns setof uuid language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 return query select l.lead_id from public.sp360_legacy_push_log l
 join public.munkafigyelo_hirdetesek h on h.id=l.lead_id join public.munkafigyelo_push_feliratkozasok d on d.id=l.subscription_id
 join auth.users u on u.id=d.user_id cross join public.sp360_settings s
 where s.id and s.delivery_enabled and d.aktiv and h.allapot='aktiv' and h.lejar_at>now() and l.attempts<8
 and (l.state='failed' or l.state='processing' and l.lease_until<now())
 and (not s.test_mode or lower(u.email)=lower(s.test_email) or lower(u.email)=any(s.test_emails))
 group by l.lead_id order by min(l.lease_until) limit 5;
end $$;
revoke all on function public.sp360_legacy_retry_jobs() from public,anon,authenticated;
grant execute on function public.sp360_legacy_retry_jobs() to service_role;
commit;
