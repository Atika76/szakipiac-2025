(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.SP360_ADMIN_USER_PACKAGES=api;})(typeof window==='object'?window:null,function(){'use strict';
 const packageNames={alap:'Alap',premium:'Prémium',extra:'Extra'},planNames={free:'Ingyenes',basic:'360 Alap',pro:'360 PRO',bundle:'Szaki Digitális Csomag'};
 function changed(e){if(!e)throw Error('A felhasználói sor nem tölthető be.');const initial=e.tagName==='SELECT'?[...e.options].find(o=>o.defaultSelected)?.value??e.options[0]?.value:e.defaultValue;return e.value!==initial;}
 function expiry(e){if(!e?.value)throw Error('Adj meg lejárati dátumot.');const d=new Date(e.value+'T23:59:59');if(!Number.isFinite(d.getTime()))throw Error('Érvénytelen lejárati dátum.');return d.toISOString();}
 function collectChanges(doc,id){const el=p=>doc.getElementById(p+'-'+id),changes={};
  if(changed(el('pkg'))||changed(el('pkg-exp')))changes.advertising={csomag:el('pkg').value,expires_at:expiry(el('pkg-exp')),sync_ads:!!el('pkg-ads')?.checked};
  if(changed(el('plan360'))||changed(el('plan360-exp')))changes.access={plan:el('plan360').value,expires_at:el('plan360').value==='free'?null:expiry(el('plan360-exp'))};
  return changes;
 }
 function describe(changes){const lines=[];const date=s=>new Date(s).toLocaleDateString('hu-HU',{timeZone:'Europe/Budapest'});
  if(changes.advertising){const a=changes.advertising;lines.push('Hirdetési csomag: '+packageNames[a.csomag]+'\nLejárat: '+date(a.expires_at)+'\nAktív hirdetések frissítése: '+(a.sync_ads?'igen':'nem'));}
  if(changes.access){const a=changes.access;lines.push('Alkalmazás-hozzáférés: '+planNames[a.plan]+(a.plan==='free'?'':'\nLejárat: '+date(a.expires_at))+'\nA többi aktív alkalmazás- és vásárlási jog megmarad.');}
  return lines.join('\n\n');
 }
 function createSaveHandler({client,hasAdmin,showToast,refresh,doc=document,askReason=prompt,confirmChange=confirm}){const saving=new Set();return async function(id){
  if(saving.has(id))return;saving.add(id);const button=doc.getElementById('save-user-'+id);if(button)button.disabled=true;
  try{
   const changes=collectChanges(doc,id);if(!Object.keys(changes).length){showToast('Nincs mentendő változás.','info');return;}
   const session=await client.auth.getSession();if(session.error)throw session.error;if(!session.data.session||!await hasAdmin(client,session.data.session))throw Error('Nincs admin jogosultságod.');
   const reason=askReason('A módosítások indoka (legalább 3 karakter):');
   if(reason===null){showToast('A mentést megszakítottad. A változtatások nincsenek elmentve.','info');return;}
   if(!reason||reason.trim().length<3){showToast('Nem történt mentés: az indok legalább 3 karakter hosszú legyen. A beállításokat megtartottuk; kattints újra a mentésre.','error');return;}
   const preview=await client.rpc('sp360_admin_user_preview',{p_user:id,p_changes:changes,p_reason:reason.trim()});if(preview.error)throw preview.error;
   if(preview.data.no_changes){showToast('A beállítások már el vannak mentve.','info');await refresh();return;}
   if(!confirmChange('A következő módosításokat mentjük:\n\n'+describe(preview.data.after)+'\n\nMented a változtatásokat?')){showToast('A mentést megszakítottad. A változtatások nincsenek elmentve.','info');return;}
   const applied=await client.rpc('sp360_admin_user_apply',{p_id:preview.data.command_id});if(applied.error)throw applied.error;if(applied.data?.ok!==true)throw Error('A mentést a szerver nem igazolta vissza.');
   client.functions.invoke('sp360-dispatch',{body:{}}).catch(()=>{});
   showToast('A módosításokat elmentettük és naplóztuk.','success');await refresh();
  }catch(e){showToast(e.message==='stale_preview'?'Az adatok közben megváltoztak. Frissítsd az oldalt, és ellenőrizd újra a módosítást.':'Mentési hiba: '+e.message,'error');}
  finally{saving.delete(id);if(button)button.disabled=false;}
 };}
 return {collectChanges,describe,createSaveHandler};
});
