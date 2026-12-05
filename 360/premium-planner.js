/* Paid calculations are authorized and executed by the existing Supabase backend.
   Local basic calculations, existing project reads and exports stay independent. */
(function(){'use strict';
 async function calculate(action,payload){const S=window.SP360;if(!S?.client)throw Error('A PRO számításhoz internetkapcsolat és közös SzakiPiac-bejelentkezés szükséges.');
  const session=await S.session();if(!session)throw Error('A PRO funkcióhoz jelentkezz be a közös SzakiPiac-fiókodba.');
  const r=await S.client.functions.invoke('premium-planner',{body:{action,payload}});
  if(r.error){let message;try{message=(await r.error.context?.json())?.error}catch{}throw Error(message||'A PRO számítás nem végezhető el. Ellenőrizd az aktív hozzáférésedet és az internetkapcsolatot. A meglévő terved megmaradt.')}
  if(!r.data?.ok||!r.data.result)throw Error(r.data?.error||'Hiányzó számítási eredmény. A meglévő terved megmaradt.');return r.data.result;
 }
 let timer=null,serial=0;
 function tileOptimization(payload){const id=++serial;clearTimeout(timer);const output=document.getElementById('optimizationResults');if(!output)return;output.textContent='PRO szabásjavaslat ellenőrzése…';
  timer=setTimeout(async()=>{try{const result=await calculate('tile-optimization',payload);if(id===serial)output.innerHTML=result.html}catch(e){if(id===serial)output.textContent=e.message}},350);
 }
 window.SP360_PREMIUM={calculate,tileOptimization};
 if(location.pathname.startsWith('/burkolat/')&&typeof window.calculate==='function')window.calculate();
})();
