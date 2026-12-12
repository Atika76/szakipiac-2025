/* One public, database-backed price catalog. No fallback amounts or stored customer data. */
(function(){'use strict';
 let pending=null,loaded=0,rows=[];
 const en=()=>document.documentElement.lang==='en';
 const text=(hu,english)=>en()?english:hu;
 const money=n=>new Intl.NumberFormat(en()?'en-GB':'hu-HU',{style:'currency',currency:'HUF',maximumFractionDigits:0}).format(Number(n));
 async function load(force=false){
  if(!force&&loaded&&Date.now()-loaded<30000)return rows;
  if(pending)return pending;
  pending=(async()=>{const cfg=window.SP360_CONFIG;if(!cfg)throw Error(text('Az árkatalógus beállítása hiányzik.','The price catalog configuration is unavailable.'));
   const response=await fetch(cfg.url+'/rest/v1/rpc/sp360_catalog',{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:'{}'});
   if(!response.ok)throw Error(text('Az aktuális árak most nem tölthetők be.','Current prices are unavailable.'));
   const data=await response.json();if(!Array.isArray(data))throw Error('Invalid price catalog');
   rows=data;loaded=Date.now();return rows;
  })();try{return await pending}finally{pending=null}
 }
 function label(p){return p?money(p.charge_amount??p.amount)+' / '+p.days+text(' nap',' days'):text('Ár átmenetileg nem elérhető','Price currently unavailable')}
 function forApp(id){return rows.find(p=>!p.plan&&p.code.startsWith('app_')&&p.app_ids?.includes(id))}
 async function renderPlans(host){
  if(!host||host.querySelector('[data-public-plans]'))return;
  const section=document.createElement('section');section.className='bg-white rounded-lg shadow-sm p-6 my-8';section.dataset.publicPlans='';
  const heading=document.createElement('h2');heading.className='text-2xl font-bold';heading.textContent=text('SzakiPiac 360 csomagok','SzakiPiac 360 packages');section.append(heading);host.append(section);
  try{const products=await load();const grid=document.createElement('div');grid.className='grid gap-4 md:grid-cols-3 mt-4';section.append(grid);
   for(const p of products.filter(p=>p.plan)){const card=document.createElement('article');card.className='border rounded-xl p-4';const h=document.createElement('h3');h.className='font-bold';h.textContent=p.name;const amount=document.createElement('p');amount.textContent=label(p);const note=document.createElement('p');note.className='text-sm text-gray-600';note.textContent=text('Egyszeri vásárlás, automatikus megújulás nélkül.','One-time payment. No automatic renewal.');const a=document.createElement('a');a.className='font-bold text-green-700';a.href='/fiokom.html?product='+encodeURIComponent(p.code)+'#plan-catalog';a.textContent=text('Részletek és hozzáférés','Details and access');card.append(h,amount,note,a);grid.append(card)}
  }catch(e){const p=document.createElement('p');p.textContent=e.message;section.append(p)}
 }
 async function appOffer(){
  const path=location.pathname;
  const id=path.startsWith('/gipszkarton/')?'gipszkarton':path.startsWith('/burkolat/')?'burkolat':path.startsWith('/energia/')?'energia':path==='/kalkulator.html'||path.startsWith('/ajanlat/')?'ajanlat':path.startsWith('/kivitelezes')?'kivitelezes':null;
  if(!id)return;
  const section=document.createElement('section');section.className='sp360-cloud';section.setAttribute('aria-label',text('Alkalmazás-hozzáférés','App access'));
  const h=document.createElement('h2');h.textContent=text('Közös SzakiPiac-hozzáférés','Shared SzakiPiac access');section.append(h);
  const p=document.createElement('p');p.setAttribute('role','status');p.textContent=text('Az aktuális hozzáférés és ár betöltése…','Loading access and price…');section.append(p);
  (document.querySelector('main')||document.body).append(section);
  try{await load();const product=forApp(id);p.textContent=(['gipszkarton','burkolat','energia'].includes(id)?text('Ingyenes alapfunkciók. PRO: ','Free basic features. PRO: '):'')+label(product)+text(' · Elérhető csomagok: ',' · Included in: ')+rows.filter(p=>p.plan&&p.app_ids?.includes(id)).map(p=>p.name).join(', ')+'.';
   const client=window.SP360?.client||(typeof supa!=='undefined'?supa:null);let owned=false;
   if(client){const current=await client.auth.getSession();if(!current.error&&current.data?.session){const r=await client.rpc('sp360_access',{p_app:id});if(!r.error&&r.data?.pro){owned=true;p.append(document.createTextNode(text(' Aktív hozzáférés.',' Active access.')))}}}
   if(product&&!owned){const a=document.createElement('a');a.className='button';a.href='/fiokom.html?product='+encodeURIComponent(product.code)+'#plan-catalog';a.textContent=text('Hozzáférés és csomagok','Access and packages');section.append(a)}
  }catch(e){p.textContent=e.message+text(' A helyi alapfunkciók tovább használhatók.',' Local basic features remain available.')}
 }
 async function refresh(root=document){let products;try{products=await load()}catch(e){root.querySelectorAll('[data-product-price]').forEach(n=>n.textContent=e.message);return}
  root.querySelectorAll('[data-product-price]').forEach(n=>n.textContent=label(products.find(p=>p.code===n.dataset.productPrice)));
  root.querySelectorAll('[data-product-option]').forEach(n=>{const p=products.find(p=>p.code===n.dataset.productOption);if(p)n.textContent=(n.dataset.productOption==='ad_premium'?text('Prémium','Premium'):'Extra')+' ('+label(p)+', '+n.dataset.images+text(' kép',' images')+')'});
 }
 window.SP360_PRICING={load,label,forApp,money,text,refresh,renderPlans};
 const start=()=>{refresh();appOffer();if(en())renderPlans(document.getElementById('home-page'))};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
