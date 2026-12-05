-- NOT an automatic migration. Only after explicit production release approval.
-- Uses the existing Supabase pg_cron, pg_net and Vault; never paste credentials here.
-- Create Vault secrets in the approved environment: sp360_project_url and sp360_service_role.
do $$ begin
 if not exists(select 1 from pg_extension where extname='pg_cron') or not exists(select 1 from pg_extension where extname='pg_net') then raise exception 'Existing pg_cron and pg_net are required; do not activate paid infrastructure.';end if;
 if not exists(select 1 from vault.decrypted_secrets where name='sp360_project_url') or not exists(select 1 from vault.decrypted_secrets where name='sp360_service_role') then raise exception 'Configure the approved project URL and server credential in Vault first.';end if;
end $$;
select cron.schedule('spsp360-notifications-15min','*/15 * * * *',$job$
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='sp360_project_url')||'/functions/v1/sp360-notifications',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='sp360_service_role')),
  body:='{}'::jsonb
 );
$job$);
-- Inspect cron.job and net._http_response after a controlled test; scheduling alone is not delivery proof.
