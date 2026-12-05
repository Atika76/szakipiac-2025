-- Apply the same app-level right to direct REST writes and the legacy workspace RPC.
create or replace function public.sp360_guard_workspace_write() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.item_type in ('profit','document') and auth.uid() is not null
 and auth.role()<>'service_role' and not coalesce((public.sp360_access('eszkozok')->>'pro')::boolean,false) then
  raise exception 'paid_tools_access_required' using errcode='42501';
 end if;
 return new;
end $$;
create trigger sp360_workspace_paid_write before insert or update on public.szakipiac_360_workspace_items
for each row execute function public.sp360_guard_workspace_write();
insert into public.sp360_audit(action,target,reason)
values('pricing_workspace_guard','szakipiac_360_workspace_items','A profit- és dokumentumeszközök mentése szerveroldali csomagjogot ellenőriz; a meglévő mentések olvasása és az anyagszámítás megmarad.');
