import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Reuse the original calculation engines. No replacement formulas.
import "../../../gipszkarton/ceiling-rules.js";
import "../../../gipszkarton/seam-layout.js";
import "../../../gipszkarton/engine.js";
import "../../../gipszkarton/advanced.js";
import "../../../gipszkarton/project-engine.js";
import "../../../burkolat/calculation-core.js";
import "./tile-engine.js";

const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}});
serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return json({error:'Csak POST kérés engedélyezett.'},405);
 try{
  const authorization=req.headers.get('Authorization');if(!authorization)return json({error:'A PRO funkcióhoz jelentkezz be a közös SzakiPiac-fiókodba.'},401);
  const client=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_ANON_KEY')||'',{global:{headers:{Authorization:authorization}}});
  const user=await client.auth.getUser();if(user.error||!user.data?.user)return json({error:'A bejelentkezés lejárt. Lépj be újra.'},401);
  const raw=await req.text();if(raw.length>2000000)return json({error:'Túl nagy projekt.'},413);
  let body;try{body=JSON.parse(raw)}catch{return json({error:'Hibás projektadat.'},400)}
  const app=body.action==='drywall-project'?'gipszkarton':['tile-optimization','tile-summary'].includes(body.action)?'burkolat':null;
  if(!app)return json({error:'Ismeretlen tervezési művelet.'},400);
  // The JWT owner is authoritative. Never accept a caller-supplied user id or plan.
  const rights=await client.rpc('sp360_access',{p_app:app});
  if(rights.error)return json({error:'A jogosultság most nem ellenőrizhető. A meglévő terv megmaradt.'},503);
  if(!rights.data?.allowed||rights.data.pro!==true)return json({error:'Ehhez aktív önálló PRO alkalmazás-, 360 PRO- vagy Digitális Csomag-hozzáférés szükséges.'},403);
  let result;
  try{
   if(app==='gipszkarton')result=(globalThis as any).DrywallProject.calculate(body.payload);
   else result=(globalThis as any).SP360_TILE_ENGINE.calculate(body.action,body.payload);
  }catch{return json({error:'Érvénytelen tervezési adat. Ellenőrizd a méreteket és a projektet.'},400)}
  return json({ok:true,result});
 }catch{return json({error:'A PRO számítás most nem fejezhető be. A meglévő terv megmaradt.'},503)}
});
