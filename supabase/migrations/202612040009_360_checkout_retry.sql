begin;
-- Persist the server-approved contract BEFORE contacting PayPal. Never trust a client amount.
create table public.sp360_checkouts(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),
 request_id uuid not null,product_code text not null,product_snapshot jsonb not null,
 provider_order_id text unique,created_at timestamptz not null default now(),unique(user_id,request_id)
);
alter table public.sp360_checkouts enable row level security;
revoke all on public.sp360_checkouts from public,anon,authenticated;
grant all on public.sp360_checkouts to service_role;
create or replace function public.sp360_prepare_checkout(p_user uuid,p_request uuid,p_product text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.sp360_checkouts;p public.sp360_products;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 if p_user is null or p_request is null then raise exception 'invalid_checkout';end if;
 perform pg_advisory_xact_lock(hashtextextended('checkout:'||p_user||':'||p_request,0));
 select * into c from public.sp360_checkouts where user_id=p_user and request_id=p_request;
 if c.id is not null then
  if c.product_code<>p_product then raise exception 'checkout_product_conflict';end if;
  -- PayPal's order creation replay window is limited. Never reuse an ambiguous old request.
  if c.provider_order_id is null and c.created_at<now()-interval '5 hours' then raise exception 'checkout_manual_review_required';end if;
  return to_jsonb(c);
 end if;
 select * into p from public.sp360_products where code=p_product and approved and active;
 if p.code is null then raise exception 'product_not_available';end if;
 insert into public.sp360_checkouts(user_id,request_id,product_code,product_snapshot) values(p_user,p_request,p_product,to_jsonb(p)) returning * into c;
 return to_jsonb(c);
end $$;
create or replace function public.sp360_finish_checkout(p_id uuid,p_order text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.sp360_checkouts;p public.szakipiac_360_payments;begin
 if auth.role()<>'service_role' then raise exception 'service_role required' using errcode='42501';end if;
 if p_order is null or length(p_order) not between 1 and 100 then raise exception 'invalid_order';end if;
 select * into c from public.sp360_checkouts where id=p_id for update;
 if c.id is null then raise exception 'checkout_not_found';end if;
 if c.provider_order_id is not null and c.provider_order_id<>p_order then raise exception 'checkout_order_conflict';end if;
 insert into public.szakipiac_360_payments(user_id,provider,provider_order_id,product_code,amount,currency,status,product_snapshot)
 values(c.user_id,'paypal',p_order,c.product_code,(c.product_snapshot->>'amount')::numeric,c.product_snapshot->>'currency','pending',c.product_snapshot)
 on conflict(provider_order_id) do nothing;
 select * into p from public.szakipiac_360_payments where provider_order_id=p_order;
 if p.user_id is distinct from c.user_id or p.product_code<>c.product_code or p.product_snapshot is distinct from c.product_snapshot then raise exception 'checkout_payment_conflict';end if;
 update public.sp360_checkouts set provider_order_id=p_order where id=c.id;
 return jsonb_build_object('order_id',p_order,'payment_id',p.id);
end $$;
revoke all on function public.sp360_prepare_checkout(uuid,uuid,text),public.sp360_finish_checkout(uuid,text) from public,anon,authenticated;
grant execute on function public.sp360_prepare_checkout(uuid,uuid,text),public.sp360_finish_checkout(uuid,text) to service_role;
commit;
