begin;
-- Default preferences are already central preferences. Route their push through
-- the central worker, so the legacy collector cannot also send the same alert.
-- This routing flag is distinct from an explicit user choice/consent.
alter table public.sp360_preferences alter column jobs_configured set default true;
update public.sp360_preferences set jobs_configured=true
where not jobs_configured and not notifications_configured
 and jobs_email and jobs_push and jobs_mode='instant';
commit;
