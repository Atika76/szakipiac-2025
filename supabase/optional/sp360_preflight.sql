-- Read-only preflight. Compare this with the reviewed schema before applying the nine new migrations.
select current_user, current_setting('transaction_read_only') as read_only;
select table_name,column_name,data_type,is_nullable from information_schema.columns
where table_schema='public' and table_name in ('szakipiac_360_entitlements','szakipiac_360_payments','user_packages','munkafigyelo_hirdetesek','munkafigyelo_push_feliratkozasok') order by table_name,ordinal_position;
select schemaname,tablename,policyname,cmd,qual,with_check from pg_policies where schemaname='public' order by tablename,policyname;
select tablename from pg_tables where schemaname='public' and tablename like 'sp360_%';
