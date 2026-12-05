-- Paid content edits must not block a customer's existing public quote link.
-- The original quote workflow guard continues to validate status transitions.
create or replace function public.sp360_guard_paid_write() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare app text; begin
 if auth.role()='service_role' or auth.uid() is null and session_user<>'authenticator' then return new; end if;
 if TG_TABLE_NAME='ajanlatok' and TG_OP='UPDATE' then
  if public.quote_content_v2(to_jsonb(new))=public.quote_content_v2(to_jsonb(old)) then return new; end if;
 end if;
 app:=case TG_TABLE_NAME when 'ajanlatok' then 'ajanlat' when 'kivitelezes_projektek' then 'kivitelezes' end;
 if not coalesce((public.sp360_access(app)->>'pro')::boolean,false) then
  raise exception 'paid_app_access_required' using errcode='42501';
 end if;
 return new;
end $$;
insert into public.sp360_audit(action,target,reason)
values('pricing_workflow_guard','ajanlatok','A meglévő ajánlatok ügyféloldali megtekintése és döntési folyamata megmarad; az új fizetős tartalomszerkesztés védett.');
