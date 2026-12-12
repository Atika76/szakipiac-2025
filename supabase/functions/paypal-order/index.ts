import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "Csak POST kérés engedélyezett." }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader) return json({ ok: false, error: "A fizetéshez jelentkezz be." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const paypalClientId = Deno.env.get("PAYPAL_CLIENT_ID") || "";
    const paypalSecret = Deno.env.get("PAYPAL_CLIENT_SECRET") || "";
    const paypalEnv = (Deno.env.get("PAYPAL_ENV") || "live").toLowerCase();
    if (!supabaseUrl || !anonKey || !serviceKey) return json({ ok: false, error: "Hiányzó Supabase-beállítás." }, 500);
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "create");
    if (action === "status") return json({ ok: true, configured: Boolean(paypalClientId && paypalSecret) });
    if (!paypalClientId || !paypalSecret) return json({ ok: false, configured: false, error: "A szerveroldali PayPal-ellenőrzés még nincs aktiválva." }, 503);

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) return json({ ok: false, error: "Érvénytelen bejelentkezés." }, 401);

    const admin = createClient(supabaseUrl, serviceKey);
    const apiBase = paypalEnv === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
    const basic = btoa(`${paypalClientId}:${paypalSecret}`);
    const tokenResponse = await fetch(`${apiBase}/v1/oauth2/token`, {
      method: "POST",
      headers: { "Authorization": `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokenData?.access_token) return json({ ok: false, error: "A PayPal-hitelesítés nem sikerült." }, 502);

    const accessToken = String(tokenData.access_token);

    if (action === "create") {
      const productCode = String(body?.product_code || "");
      const requestId = body?.request_id ? String(body.request_id) : '';
      let checkout:any=null, product:any=null;
      if(requestId){
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))return json({ok:false,error:'Érvénytelen rendeléskérés.'},400);
        const prepared=await admin.rpc('sp360_prepare_checkout',{p_user:userData.user.id,p_request:requestId,p_product:productCode});
        if(prepared.error)return json({ok:false,error:'A rendelés nem készíthető elő: '+prepared.error.message},409);
        checkout=prepared.data;product=checkout.product_snapshot;
        if(checkout.provider_order_id)return json({ok:true,configured:true,order_id:checkout.provider_order_id});
      }else{
        // Compatibility with already installed older clients, until they update.
        const found=await admin.from('sp360_products').select('*').eq('code',productCode).eq('approved',true).eq('active',true).maybeSingle();
        if(found.error)return json({ok:false,error:'A szerveroldali termékkatalógus nem érhető el.'},503);
        product=found.data;
        if(product){
          const guard=await admin.rpc("sp360_check_purchase_access",{p_user:userData.user.id,p_product:productCode});
          if(guard.error)return json({ok:false,error:guard.error.message==="already_active_access"?"A hozzáférés már aktív.": "A hozzáférés nem ellenőrizhető."},409);
          // Older installed clients also receive today's server-calculated sale price.
          const price=await admin.rpc('sp360_product_price',{p:product});
          if(price.error)return json({ok:false,error:'A termék aktuális ára nem ellenőrizhető.'},503);
          product={...product,list_amount:product.amount,amount:Number(price.data)};
        }
      }
      if(product&&(product.code==='plan_360_30d'||Number(product.amount)<=0))return json({ok:false,error:'Ez a termék nem vásárolható meg.'},409);
      if(!product)return json({ok:false,error:'Ismeretlen fizetési termék.'},400);

      const orderResponse = await fetch(`${apiBase}/v2/checkout/orders`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "PayPal-Request-Id": checkout ? `sp360-create-${checkout.id}` : crypto.randomUUID(),
        },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [{
            reference_id: productCode,
            description: product.name,
            amount: { currency_code: product.currency, value: String(product.amount) },
          }],
        }),
      });
      const order = await orderResponse.json().catch(() => ({}));
      if (!orderResponse.ok || !order?.id) return json({ ok: false, error: order?.message || "A PayPal-rendelés létrehozása nem sikerült." }, 502);

      if(checkout){
        const saved=await admin.rpc('sp360_finish_checkout',{p_id:checkout.id,p_order:order.id});
        if(saved.error)return json({ok:false,error:'A rendelés naplózása nem sikerült. Ugyanazzal a kéréssel biztonságosan újrapróbálható.'},503);
        return json({ok:true,configured:true,order_id:order.id});
      }
      const { error: insertError } = await admin.from("szakipiac_360_payments").insert({
        user_id: userData.user.id,
        provider: "paypal",
        provider_order_id: order.id,
        product_code: productCode,
        amount: Number(product.amount),
        currency: product.currency,
        status: "pending",
        product_snapshot: product,
      });
      if (insertError) return json({ ok: false, error: "A fizetési napló mentése nem sikerült: " + insertError.message }, 500);
      return json({ ok: true, configured: true, order_id: order.id });
    }

    if (action === "capture") {
      const orderId = String(body?.order_id || "").trim();
      if (!orderId) return json({ ok: false, error: "Hiányzó PayPal-rendelésazonosító." }, 400);
      const { data: payment, error: paymentError } = await admin
        .from("szakipiac_360_payments")
        .select("*")
        .eq("provider_order_id", orderId)
        .eq("user_id", userData.user.id)
        .maybeSingle();
      if (paymentError || !payment) return json({ ok: false, error: "A fizetés nem található." }, 404);
      if (payment.activated_at) return json({ok:true,verified:true,product_code:payment.product_code,already_activated:true});
      if (payment.status === "refunded") return json({ok:false,error:"A fizetést visszatérítették."},409);
      if (!payment.product_snapshot) return json({ok:false,error:"A korábbi fizetés kézi ellenőrzést igényel; új terhelést nem indítottunk."},409);
      // Retrieve first: a previous capture may have succeeded despite a lost response.
      const requestHeaders = {"Authorization":`Bearer ${accessToken}`,"Content-Type":"application/json"};
      let verifiedResponse = await fetch(`${apiBase}/v2/checkout/orders/${encodeURIComponent(orderId)}`,{headers:requestHeaders});
      let capture = await verifiedResponse.json().catch(()=>({}));
      if (!verifiedResponse.ok) return json({ok:false,error:"A fizetés állapota most nem ellenőrizhető. Biztonságosan újrapróbálható."},502);
      if (capture.status !== "COMPLETED") {
        if (capture.status !== "APPROVED") return json({ok:false,error:"A fizetést még nem hagytad jóvá a PayPalon."},409);
        verifiedResponse=await fetch(`${apiBase}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,{
          method:"POST",headers:{...requestHeaders,"PayPal-Request-Id":`sp360-${payment.id}`},body:"{}"
        });
        capture=await verifiedResponse.json().catch(()=>({}));
        if (!verifiedResponse.ok) {
          // Includes ORDER_ALREADY_CAPTURED after a concurrent or interrupted request.
          const recovered=await fetch(`${apiBase}/v2/checkout/orders/${encodeURIComponent(orderId)}`,{headers:requestHeaders});
          capture=await recovered.json().catch(()=>({}));
          if(!recovered.ok || capture.status!=="COMPLETED") return json({ok:false,error:"A fizetés ellenőrzése nem zárult le. Újrapróbálható, ismételt jóváírás nélkül."},502);
        }
      }
      const {data: activation,error: activationError}=await admin.rpc("sp360_finalize_payment",{p_order:orderId,p_user:userData.user.id,p_capture:capture});
      if(activationError) return json({ok:false,paid_pending_activation:true,error:"A fizetés aktiválása nem fejeződött be. Az ellenőrzés biztonságosan újrapróbálható."},503);
      // Durable outbox was committed with activation; a dispatch failure cannot revoke it.
      const dispatch=fetch(supabaseUrl+"/functions/v1/sp360-notifications",{method:"POST",headers:{Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},body:"{}"}).catch(()=>undefined);
      (globalThis as any).EdgeRuntime?.waitUntil(dispatch);
      return json({ok:true,...activation});
    }

    return json({ ok: false, error: "Ismeretlen fizetési művelet." }, 400);
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
  }
});
