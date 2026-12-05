begin;

-- One reviewed command, one transaction; the two entitlements stay independent.
create or replace function public.sp360_user_package_snapshot(p_user uuid,p_ad boolean,p_access boolean,p_sync boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb:='{}';begin
 if p_ad then
  result:=result||jsonb_build_object('advertising',(select to_jsonb(p) from public.user_packages p where user_id=p_user));
  if p_sync then
   result:=result||jsonb_build_object('ads',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'package',h.csomag,'expires_at',h."lejárati_datum") order by h.id) from public.hirdetesek h where h.user_id=p_user and h."lejárati_datum">=now()),'[]'::jsonb));
  end if;
 end if;
 if p_access then result:=result||jsonb_build_object('access',(select to_jsonb(g) from public.sp360_grants g where source_key='legacy:'||p_user));end if;
 return result;
end $$;
revoke all on function public.sp360_user_package_snapshot(uuid,boolean,boolean,boolean) from public,anon,authenticated;

create or replace function public.sp360_admin_user_preview(p_user uuid,p_changes jsonb,p_reason text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare changes jsonb:='{}';v jsonb;snapshot jsonb;expires timestamptz;i uuid;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 if length(trim(coalesce(p_reason,'')))<3 then raise exception 'reason_required';end if;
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
revoke all on function public.sp360_admin_user_preview(uuid,jsonb,text) from public,anon;
grant execute on function public.sp360_admin_user_preview(uuid,jsonb,text) to authenticated;

create or replace function public.sp360_admin_user_apply(p_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.sp360_commands;p jsonb;uid uuid;changes jsonb;snapshot jsonb;nested jsonb;v jsonb;inserted uuid;sync_count integer:=0;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into c from public.sp360_commands where id=p_id and actor=auth.uid() and action='user_package_changes' for update;
 if c.id is null then raise exception 'preview_required';end if;
 if c.applied_at is not null then return jsonb_build_object('ok',true,'already_applied',true);end if;
 if c.created_at<now()-interval '15 minutes' then raise exception 'preview_expired';end if;
 p:=c.payload;uid:=(p->>'user_id')::uuid;changes:=p->'changes';
 -- Same lock order as legacy_access, so old and new panels cannot deadlock.
 perform pg_advisory_xact_lock(hashtextextended('legacy_access:'||uid,362));
 perform pg_advisory_xact_lock(hashtextextended(uid::text,360));
 if changes?'advertising' then
  perform 1 from public.user_packages where user_id=uid for update;
  if (changes#>>'{advertising,sync_ads}')::boolean then perform 1 from public.hirdetesek where user_id=uid and "lejárati_datum">=now() order by id for update;end if;
 end if;
 if changes?'access' then perform 1 from public.sp360_grants where source_key='legacy:'||uid for update;end if;
 snapshot:=public.sp360_user_package_snapshot(uid,changes?'advertising',changes?'access',coalesce((changes#>>'{advertising,sync_ads}')::boolean,false));
 if snapshot is distinct from c.preview then raise exception 'stale_preview';end if;
 if changes?'advertising' then
  v:=changes->'advertising';
  if c.preview->'advertising'='null'::jsonb then
   insert into public.user_packages(user_id,csomag,expires_at,note,created_by) values(uid,v->>'csomag',(v->>'expires_at')::timestamptz,p->>'reason',auth.uid()) on conflict(user_id) do nothing returning user_id into inserted;
   if inserted is null then raise exception 'stale_preview';end if;
  else
   update public.user_packages set csomag=v->>'csomag',expires_at=(v->>'expires_at')::timestamptz,note=p->>'reason',created_by=auth.uid() where user_id=uid;
  end if;
  if (v->>'sync_ads')::boolean then
   update public.hirdetesek set csomag=v->>'csomag',"lejárati_datum"=(v->>'expires_at')::timestamptz where user_id=uid and "lejárati_datum">=now();
   get diagnostics sync_count=row_count;
  end if;
 end if;
 if changes?'access' then
  nested:=public.sp360_admin_preview('legacy_access',(changes->'access')||jsonb_build_object('user_id',uid,'reason',p->>'reason'));
  perform public.sp360_admin_apply((nested->>'command_id')::uuid);
 end if;
 insert into public.sp360_audit(actor,action,target,before_data,after_data,reason)
 values(auth.uid(),'user_package_changes',uid::text,c.preview,public.sp360_user_package_snapshot(uid,changes?'advertising',changes?'access',coalesce((changes#>>'{advertising,sync_ads}')::boolean,false)),p->>'reason');
 update public.sp360_commands set applied_at=now() where id=p_id;
 return jsonb_build_object('ok',true,'advertising_changed',changes?'advertising','access_changed',changes?'access','synced_ads',sync_count);
end $$;
revoke all on function public.sp360_admin_user_apply(uuid) from public,anon;
grant execute on function public.sp360_admin_user_apply(uuid) to authenticated;
commit;
