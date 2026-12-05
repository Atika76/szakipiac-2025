begin;
alter policy news_read on public.sp360_news using(public.sp360_admin() or (status='published' and (target_users is null or auth.uid()=any(target_users)) and (target_plan is null or (public.sp360_access(null,auth.uid())->>'plan')=target_plan)));
create or replace function public.sp360_ad_package_event() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid;before_row jsonb;after_row jsonb;begin
 u:=case when tg_op='DELETE' then old.user_id else new.user_id end;
 if not exists(select 1 from auth.users where id=u) then return null;end if;
 if tg_op='UPDATE' and new.csomag is not distinct from old.csomag and new.expires_at is not distinct from old.expires_at and new.note is not distinct from old.note then return null;end if;
 if tg_op<>'INSERT' then before_row:=to_jsonb(old);end if;
 if tg_op<>'DELETE' then after_row:=to_jsonb(new);end if;
 perform public.sp360_emit(u,'access','ad-package:'||gen_random_uuid(),jsonb_build_object('title','A hirdetési csomagod megváltozott','action',case when tg_op='DELETE' then 'revoke' else 'grant' end,'package',coalesce(after_row,before_row),'amount',0,'url','/fiokom.html'));
 insert into public.sp360_audit(actor,action,target,before_data,after_data,reason) values(auth.uid(),'ad_package_'||lower(tg_op),u::text,before_row,after_row,coalesce(after_row->>'note','Adminisztrátori hirdetési csomag-változás'));
 return null;
end $$;
revoke all on function public.sp360_ad_package_event() from public,anon,authenticated;
create trigger sp360_ad_package_changed after insert or update or delete on public.user_packages for each row execute function public.sp360_ad_package_event();

create or replace function public.sp360_packages_tick() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare p record;d integer;n integer:=0;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 for p in select * from public.user_packages where expires_at>=(select notifications_since from public.sp360_settings where id) loop
  if p.expires_at<=now() then
   perform public.sp360_emit(p.user_id,'ad_package_expiry','ad-package-expiry:'||p.user_id||':'||p.expires_at,jsonb_build_object('title','A hirdetési csomagod lejárt','package',to_jsonb(p),'url','/fiokom.html'));n:=n+1;
  else foreach d in array (select reminder_days from public.sp360_settings where id) loop
   if p.expires_at-now()<=make_interval(days=>d) and p.expires_at-now()>make_interval(days=>greatest(d-1,0)) then
    perform public.sp360_emit(p.user_id,'ad_package_reminder','ad-package-reminder:'||p.user_id||':'||p.expires_at||':'||d,jsonb_build_object('title','Hamarosan lejár a hirdetési csomagod','package',to_jsonb(p),'days',d,'url','/fiokom.html'));n:=n+1;
   end if;
  end loop;end if;
 end loop;
 return n;
end $$;
revoke all on function public.sp360_packages_tick() from public,anon,authenticated;
grant execute on function public.sp360_packages_tick() to service_role;
commit;
