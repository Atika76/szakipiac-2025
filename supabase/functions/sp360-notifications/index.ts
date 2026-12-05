import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json"};
const json=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers});
const fmt=(x:unknown)=>x?new Date(String(x)).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'}):'Nincs lejárat';
// Text-only provider payload: names, news and job titles cannot inject HTML.
function message(e:any,token:string,origin:string){const p=e.payload||{};const grant=p.grant||{};const product=p.product||{};let lines=[p.title||'SzakiPiac 360 értesítés'];
 if(p.body)lines.push(String(p.body));if(product.name)lines.push('Termék: '+product.name);if(product.days)lines.push('Hozzáférés időtartama: '+product.days+' nap');if(p.plan||grant.plan)lines.push('Csomag: '+(p.plan||grant.plan));if(grant.app_id)lines.push('Alkalmazás: '+grant.app_id);
 if(product.app_ids?.length)lines.push('Alkalmazások: '+product.app_ids.join(', '));if(grant.starts_at)lines.push('Kezdet: '+fmt(grant.starts_at));lines.push('Változás időpontja: '+fmt(e.created_at));
 if(p.amount!==undefined&&p.amount!==null)lines.push('Összeg: '+p.amount+' Ft');if(p.action==='grant')lines.push('Ajándék hozzáférés: 0 Ft');
 if(p.package?.csomag)lines.push('Hirdetési csomag: '+p.package.csomag);
 const expires=p.expires_at||grant.expires_at||p.package?.expires_at;if(expires)lines.push('Lejárat: '+fmt(expires));if(p.reason)lines.push('Változás indoka: '+p.reason);if(p.location)lines.push('Helyszín: '+p.location);if(p.deadline)lines.push('Határidő: '+fmt(p.deadline));if(p.source)lines.push('Eredeti forrás: '+p.source);
 for(const item of p.items||[])lines.push([item.title,item.location,fmt(item.deadline),item.source].filter(Boolean).join(' · '));
 lines.push(new URL(p.url||'/fiokom.html',origin).href);
 if(['news','job','digest'].includes(e.kind))lines.push('Leiratkozás az önkéntes értesítésekről: '+origin+'/leiratkozas.html#'+token);
 else lines.push('Szolgáltatási értesítés. A 30 napos hozzáférés nem jelent automatikus ismétlődő terhelést.');
 return lines.join('\n\n');
}
serve(async req=>{if(req.method==='OPTIONS')return new Response('ok',{headers});if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const url=Deno.env.get('SUPABASE_URL')||'',key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',auth=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
 if(!key||!url)return json({error:'missing_server_configuration'},503);if(auth!==key)return json({error:'forbidden'},403);
 try{const admin=createClient(url,key);const tick=await admin.rpc('sp360_tick');if(tick.error)throw tick.error;const digest=await admin.rpc('sp360_digest');if(digest.error)throw digest.error;
 const packages=await admin.rpc('sp360_packages_tick');if(packages.error)throw packages.error;
 const {data:settings,error:se}=await admin.from('sp360_settings').select('*').eq('id',true).single();if(se)throw se;
 const legacy=await admin.rpc('sp360_legacy_retry_jobs');if(legacy.error)throw legacy.error;
 for(const leadId of Array.isArray(legacy.data)?legacy.data:[])await fetch(url+'/functions/v1/munkafigyelo-push',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({hirdetesId:leadId})}).catch(()=>undefined);
 const {data:queue,error:qe}=await admin.rpc('sp360_claim',{p_limit:20});if(qe)throw qe;let accepted=0,failed=0,cancelled=0;
 for(const item of queue||[]){try{const valid=await admin.rpc('sp360_delivery_valid',{p_id:item.id});if(valid.error)throw valid.error;
  if(!valid.data){await admin.from('sp360_outbox').update({state:'cancelled',lease_until:null}).eq('id',item.id).eq('lease_token',item.lease_token);cancelled++;continue}
  const {data:event,error:ee}=await admin.from('sp360_events').select('*').eq('id',item.event_id).single();if(ee)throw ee;
  // Re-read consent and recipient after claiming, immediately before sending.
  const {data:user,error:ue}=await admin.auth.admin.getUserById(item.user_id);if(ue||!user.user?.email||!user.user.email_confirmed_at)throw Error('confirmed_recipient_missing');
  const role=await admin.rpc('sp360_has_admin',{p_user:item.user_id});if(role.error)throw role.error;
  let recipient=item.email_to||user.user.email;
  if(!item.email_to&&role.data===true){
   if(['job','digest'].includes(event.kind))recipient=settings.jobs_recipient_email||recipient;
   else if(['test_news','test_email'].includes(event.kind))recipient=settings.test_email||recipient;
   else if(['access','purchase','reminder','expiry','system_admin'].includes(event.kind))recipient=settings.admin_notification_email||recipient;
  }
  const testRecipients=[...(settings.test_emails||[]),settings.test_email].filter(Boolean).map(s=>s.toLowerCase());
  if(settings.test_mode&&!testRecipients.includes(recipient.toLowerCase()))throw Error('test_recipient_blocked');
  let providerId='';
  if(item.channel==='email'){
   if(item.attempts>1&&Date.now()-Date.parse(event.created_at)>23*3600000)throw Error('manual_review_after_idempotency_window');
   const apiKey=Deno.env.get('RESEND_API_KEY')||'',from=settings.verified_from_email||Deno.env.get('SP360_MAIL_FROM')||'',origin=Deno.env.get('SP360_PUBLIC_URL')||'https://szakipiac-2025.hu';
   if(!apiKey||!from)throw Error('email_provider_not_configured');
   const senderName=String(settings.verified_from_name||'SzakiPiac 360').replace(/[<>"\r\n]/g,' ').trim();
   const replyTo=settings.support_email||settings.admin_notification_email||undefined;
   const {data:prefs}=await admin.from('sp360_preferences').select('unsubscribe_token').eq('user_id',item.user_id).maybeSingle();
   // Optional mail always has a real unsubscribe token; service mail needs no consent.
   if(['news','job','digest'].includes(event.kind)&&!prefs?.unsubscribe_token)throw Error('unsubscribe_token_missing');
   const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'sp360-'+item.id},body:JSON.stringify({from:senderName?senderName+' <'+from+'>':from,reply_to:replyTo,to:[recipient],subject:String(event.payload.title||'SzakiPiac 360'),text:message(event,prefs?.unsubscribe_token||'',origin)})});
   const result=await response.json().catch(()=>({}));if(!response.ok)throw Error('mail_provider_'+response.status);providerId=result.id||'';
  }else{
   const pub=Deno.env.get('MUNKAFIGYELO_VAPID_PUBLIC_KEY')||Deno.env.get('VAPID_PUBLIC_KEY'),priv=Deno.env.get('MUNKAFIGYELO_VAPID_PRIVATE_KEY')||Deno.env.get('VAPID_PRIVATE_KEY');
   if(!pub||!priv)throw Error('push_not_configured');const {data:sub,error}=await admin.from('munkafigyelo_push_feliratkozasok').select('*').eq('endpoint',item.destination).eq('user_id',item.user_id).eq('aktiv',true).maybeSingle();if(error)throw error;if(!sub)throw Error('push_subscription_inactive');
   webpush.setVapidDetails(Deno.env.get('MUNKAFIGYELO_VAPID_SUBJECT')||(settings.support_email?'mailto:'+settings.support_email:'https://szakipiac-2025.hu'),pub,priv);
   try{await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth_key}},JSON.stringify({title:event.payload.title,body:event.payload.body||'',url:event.payload.url||'/fiokom.html',tag:'sp360-'+event.id}))}catch(e){if([404,410].includes(Number((e as any).statusCode)))await admin.from('munkafigyelo_push_feliratkozasok').update({aktiv:false}).eq('id',sub.id);throw e}
  }
  const saved=await admin.from('sp360_outbox').update({state:'accepted',provider_id:providerId,accepted_at:new Date().toISOString(),lease_until:null,last_error:null}).eq('id',item.id).eq('lease_token',item.lease_token);if(saved.error)throw saved.error;accepted++;
 }catch(e){failed++;await admin.from('sp360_outbox').update({state:'failed',last_error:String((e as Error).message||'delivery_error').slice(0,250),lease_until:null,not_before:new Date(Date.now()+Math.min(3600,30*2**item.attempts)*1000).toISOString()}).eq('id',item.id).eq('lease_token',item.lease_token)}}
 return json({ok:true,accepted,failed,cancelled,delivery_enabled:settings.delivery_enabled,test_mode:settings.test_mode});
 }catch(e){return json({error:(e as Error).message||'notification_error'},500)}});
