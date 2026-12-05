begin;
-- Owner requested on-by-default notifications with an explicit opt-out.
-- Existing preferences and unsubscribe tokens are preserved; never manufacture consent_at.
alter table public.sp360_preferences alter column news_email set default true;
alter table public.sp360_preferences alter column news_push set default true;
alter table public.sp360_preferences alter column jobs_email set default true;
alter table public.sp360_preferences alter column jobs_push set default true;
alter table public.sp360_preferences alter column jobs_mode set default 'instant';
alter table public.sp360_preferences add column notifications_configured boolean not null default false;
update public.sp360_preferences set notifications_configured=true where jobs_configured or consent_at is not null;
insert into public.sp360_preferences(user_id) select id from auth.users on conflict(user_id) do nothing;

create or replace function public.sp360_initialize_preferences() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$begin
 insert into public.sp360_preferences(user_id) values(new.id) on conflict(user_id) do nothing;
 return new;
end $$;
revoke all on function public.sp360_initialize_preferences() from public,anon,authenticated;
create trigger sp360_new_user_preferences after insert on auth.users for each row execute function public.sp360_initialize_preferences();

create or replace function public.sp360_unsubscribe(p_token uuid) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$begin
 update public.sp360_preferences set news_email=false,news_push=false,jobs_email=false,jobs_push=false,jobs_mode='off',jobs_configured=true,notifications_configured=true,updated_at=now() where unsubscribe_token=p_token;
 return true;
end $$;
commit;
