begin;
-- Every browser grant change now goes through a previewed, audited server transaction.
revoke insert,update,delete on public.szakipiac_360_entitlements from authenticated;
commit;
