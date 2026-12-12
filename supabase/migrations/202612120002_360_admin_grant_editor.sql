begin;
-- Edit precisely one manual grant. Paid records, purchase history and admin roles are not editable here.
create or replace function public.sp360_admin_grant_preview(p_id uuid,p_plan text,p_app text,p_expires_at timestamptz,p_revoke boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare g public.sp360_grants; p jsonb; cmd uuid; before_row jsonb;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into g from public.sp360_grants where id=p_id;
 if not found or g.source not in ('gift','admin','legacy') or g.revoked_at is not null then raise exception 'manual_grant_required';end if;
 if p_revoke is null then raise exception 'invalid_action';end if;
 if not p_revoke then
  if (p_plan is null)=(p_app is null) or (p_plan is not null and p_plan not in ('basic','pro','bundle')) then raise exception 'invalid_plan';end if;
  if g.source_key like 'legacy:%' and p_plan is null then raise exception 'legacy_plan_required';end if;
  if p_app is not null and p_app is distinct from g.app_id and not exists(select 1 from public.sp360_apps where id=p_app and status in ('active','beta') and id<>'tudastar') then raise exception 'unknown_app';end if;
  if p_expires_at is null and g.expires_at is not null or p_expires_at is not null and p_expires_at<=g.starts_at then raise exception 'invalid_expiry';end if;
  if p_plan is not distinct from g.plan and p_app is not distinct from g.app_id and p_expires_at is not distinct from g.expires_at then return jsonb_build_object('no_changes',true);end if;
 end if;
 before_row:=to_jsonb(g);
 p:=jsonb_build_object('id',p_id,'user_id',g.user_id,'plan',case when p_revoke then g.plan else p_plan end,'app_id',case when p_revoke then g.app_id else p_app end,'expires_at',case when p_revoke then g.expires_at else p_expires_at end,'status',case when p_revoke then 'revoked' else 'active' end,'reason',case when p_revoke then 'Kézi hozzáférés visszavonása' else 'Kézi hozzáférés módosítása' end,'revoke',p_revoke);
 insert into public.sp360_commands(actor,action,payload,preview) values(auth.uid(),'manual_grant_edit',p,before_row) returning id into cmd;
 return jsonb_build_object('command_id',cmd,'before',before_row,'after',p);
end $$;
create or replace function public.sp360_admin_grant_apply(p_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.sp360_commands;g public.sp360_grants;p jsonb;uid uuid;after_row jsonb;begin
 if not public.sp360_admin() then raise exception 'forbidden' using errcode='42501';end if;
 select * into c from public.sp360_commands where id=p_id and actor=auth.uid() and action='manual_grant_edit' for update;
 if not found then raise exception 'preview_required';end if;
 if c.applied_at is not null then return jsonb_build_object('ok',true,'already_applied',true);end if;
 if c.created_at<now()-interval '15 minutes' then raise exception 'preview_expired';end if;
 p:=c.payload;uid:=(p->>'user_id')::uuid;
 perform pg_advisory_xact_lock(hashtextextended('legacy_access:'||uid,362));
 perform pg_advisory_xact_lock(hashtextextended(uid::text,360));
 select * into g from public.sp360_grants where id=(p->>'id')::uuid for update;
 if not found or to_jsonb(g) is distinct from c.preview then raise exception 'stale_preview';end if;
 if g.source not in ('gift','admin','legacy') or g.revoked_at is not null then raise exception 'manual_grant_required';end if;
 if (p->>'revoke')::boolean then
  update public.sp360_grants set revoked_at=now() where id=g.id;
 else
  if p->>'app_id' is not null and p->>'app_id' is distinct from g.app_id and not exists(select 1 from public.sp360_apps where id=p->>'app_id' and status in ('active','beta') and id<>'tudastar') then raise exception 'unknown_app';end if;
  update public.sp360_grants set plan=p->>'plan',app_id=p->>'app_id',expires_at=(p->>'expires_at')::timestamptz,included_apps=case when p->>'plan' is null then null else included_apps end where id=g.id;
 end if;
 perform public.sp360_project_plan(uid);
 select to_jsonb(x) into after_row from public.sp360_grants x where id=g.id;
 perform public.sp360_emit(uid,'access','admin:'||p_id,jsonb_build_object('title','A SzakiPiac hozzáférésed megváltozott','action',case when (p->>'revoke')::boolean then 'revoke' else 'edit' end,'grant',after_row,'reason',p->>'reason','url','/fiokom.html'));
 insert into public.sp360_audit(actor,action,target,before_data,after_data,reason) values(auth.uid(),'manual_grant_edit',uid::text,c.preview,after_row,p->>'reason');
 update public.sp360_commands set applied_at=now() where id=p_id;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.sp360_admin_grant_preview(uuid,text,text,timestamptz,boolean),public.sp360_admin_grant_apply(uuid) from public,anon;
grant execute on function public.sp360_admin_grant_preview(uuid,text,text,timestamptz,boolean),public.sp360_admin_grant_apply(uuid) to authenticated;
commit;
