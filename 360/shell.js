/* Shared presentation only. Existing Auth and server-side roles remain authoritative. */
(function(){'use strict';
 const en=document.documentElement.lang==='en';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const text=(hu,english)=>en?english:hu;
 const localRoot=['/','/index.html','/En/index.html'].includes(location.pathname);
 const root=en?'/En/index.html':'/index.html';
 const route=hash=>localRoot?'#'+hash:root+'#'+hash;
 const icons=new Set(['gipszkarton','burkolat','ajanlat','kivitelezes','energia','napi-asszisztens','tudastar','naplo','haz3d','eszkozok','piacter','munkafigyelo']);
 function icon(id){return `<img src="/360/icons/${icons.has(id)?id:'eszkozok'}.svg" width="56" height="56" alt="" decoding="async">`}
 function header(active='',legacy=false){
  const link=(key,label,url)=>`<a href="${url}" ${url.startsWith('#')?'class="nav-link"':''} ${active===key?'aria-current="page"':''}>${label}</a>`;
  const main=[['home',text('Főoldal','Home'),route('home')],['apps',text('Alkalmazások','Apps'),'/alkalmazasok.html'],['book',text('Tudástár','Library'),'/tudastar/'],['jobs',text('Munkafigyelő','Job alerts'),route('munkafigyelo')]];
  const more=[['about',text('Rólunk','About us'),en?'/En/about.html':'/rolunk.html'],['contact',text('Kapcsolat','Contact'),route('kapcsolat')]];
  const auth=`<a href="/fiokom.html">${text('Bejelentkezés / Regisztráció','Sign in / Register')}</a>`;
  return `<div class="sp-site-header" role="banner" data-owner="${legacy?'legacy':'shared'}"><div class="sp-site-bar"><a class="sp-site-brand nav-link-logo" href="${route('home')}" aria-label="SzakiPiac 360 ${text('főoldal','home')}"><img src="/szakipiac-logo-promo.png" alt="SzakiPiac 360" width="44" height="44"><span>SzakiPiac <b>360</b></span></a><nav class="sp-site-nav" aria-label="${text('Fő navigáció','Main navigation')}">${main.map(a=>link(...a)).join('')}<details class="sp-site-more"><summary>${text('Továbbiak','More')}<span aria-hidden="true">⌄</span></summary><div class="sp-site-popover">${more.map(a=>link(...a)).join('')}</div></details></nav><div class="sp-site-end"><a class="sp-site-post nav-link" href="${route('feltoltes')}">${text('Hirdetés feladása','Post an ad')}</a><details class="sp-site-account"><summary>${text('Fiókom','My account')}<span aria-hidden="true">⌄</span></summary><div class="sp-site-popover"><a href="/fiokom.html">${text('Fiókom és munkáim','My account and projects')}</a><div id="nav-auth-section" class="sp-site-auth">${auth}</div></div></details><div class="sp-site-language" aria-label="${text('Nyelvválasztás','Language')}"><a href="/index.html#home" lang="hu" ${!en?'aria-current="true"':''}>HU</a><a href="/En/index.html#home" lang="en" ${en?'aria-current="true"':''}>EN</a></div><div class="sp-site-tools" data-shell-tools></div><button id="mobile-menu-button" class="sp-menu-toggle" type="button" aria-label="${text('Menü megnyitása','Open menu')}" aria-controls="mobile-menu" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button></div></div><div id="mobile-menu" class="sp-site-mobile hidden"><nav aria-label="${text('Mobil navigáció','Mobile navigation')}">${[...main,...more].map(a=>link(...a)).join('')}<a class="sp-site-post nav-link" href="${route('feltoltes')}">${text('Hirdetés feladása','Post an ad')}</a><a href="/fiokom.html">${text('Fiókom és munkáim','My account and projects')}</a><div id="mobile-nav-auth-section" class="sp-site-auth">${auth}</div></nav></div></div>`;
 }
 function footer(){return `<footer class="sp-site-footer"><div><a class="sp-site-footer-brand" href="/index.html#home">SzakiPiac <b>360</b></a><p>${text('Digitális eszközök a szakmádhoz.','Digital tools for your trade.')}</p></div><nav aria-label="${text('Lábléc','Footer')}"><a href="/alkalmazasok.html">${text('Alkalmazások','Apps')}</a><a href="/tudastar/">${text('Ingyenes szakmai könyv','Free professional book')}</a><a href="/index.html#munkafigyelo">${text('Munkafigyelő','Job alerts')}</a><a href="${en?'/En/about.html':'/rolunk.html'}">${text('Rólunk','About us')}</a><a href="/index.html#kapcsolat">${text('Kapcsolat','Contact')}</a><a href="/profilom.html">${text('Szakemberprofil','Profile')}</a><a href="/uzenetek.html">${text('Üzenetek','Messages')}</a></nav></footer>`}
 function syncLanguageLinks(){const page=location.pathname.replace(/\/$/,'').replace(/\.html$/,'');const about=['/rolunk','/En/about'].includes(page)||location.hash?.split('?')[0]==='#rolunk';document.querySelectorAll('.sp-site-language a').forEach(a=>a.href=about?(a.lang==='en'?'/En/about.html':'/rolunk.html'):(a.lang==='en'?'/En/index.html#home':'/index.html#home'))}
 window.addEventListener('hashchange',syncLanguageLinks);
 function mount(){const host=document.getElementById('sp-site-header')||document.getElementById('header');if(host&&!host.querySelector('.sp-site-header'))host.innerHTML=header(host.dataset.active||'',host.dataset.legacy==='true');const foot=document.getElementById('sp-site-footer');if(foot&&!foot.children.length)foot.innerHTML=footer()}
 let client=null,authEpoch=0;
 async function refreshAuth(){const h=document.querySelector('.sp-site-header');if(!h||h.dataset.owner==='legacy'||!client)return;const epoch=++authEpoch;
  try{const r=await client.auth.getSession();if(r.error)throw r.error;const user=r.data.session?.user;let html=`<a href="/fiokom.html">${text('Bejelentkezés / Regisztráció','Sign in / Register')}</a>`;
   if(user){const admin=await client.rpc('sp360_admin');html=`<span class="sp-site-user">${esc(user.email)}</span><a href="/profilom.html">${text('Profilom','My profile')}</a><a href="/uzenetek.html">${text('Üzeneteim','Messages')}</a><a href="/fiokom.html#inbox">${text('Értesítéseim','Notifications')}</a><a href="/fiokom.html#plan-catalog">${text('Csomagjaim','Packages')}</a>${!admin.error&&admin.data===true?'<a class="sp-site-admin" href="/admin360.html">Adminisztráció</a>':''}<button type="button" data-shell-logout>${text('Kilépés','Sign out')}</button>`}
   if(epoch===authEpoch)document.querySelectorAll('.sp-site-auth').forEach(el=>el.innerHTML=html);
  }catch{/* Anonymous/local preview keeps functional navigation without a hosted request. */}
 }
 function closeMenu(h){h?.querySelector('#mobile-menu')?.classList.add('hidden');h?.querySelector('#mobile-menu-button')?.setAttribute('aria-expanded','false')}
 document.addEventListener('click',async e=>{const h=e.target.closest('.sp-site-header'),toggle=e.target.closest('.sp-menu-toggle');
  if(toggle&&h?.dataset.owner!=='legacy'){const menu=h.querySelector('#mobile-menu'),open=menu.classList.toggle('hidden')===false;toggle.setAttribute('aria-expanded',String(open));if(open)menu.querySelector('a')?.focus()}
  if(h&&e.target.closest('a')){closeMenu(h);h.querySelectorAll('details[open]').forEach(d=>d.open=false)}
  document.querySelectorAll('.sp-site-header details[open]').forEach(d=>{if(!d.contains(e.target))d.open=false});
  const logout=e.target.closest('[data-shell-logout]');if(logout&&client){logout.disabled=true;const r=await client.auth.signOut();if(!r.error)location.reload();else logout.disabled=false}
 });
 document.addEventListener('keydown',e=>{const h=document.querySelector('.sp-site-header');if(!h)return;const menu=h.querySelector('#mobile-menu');if(e.key==='Escape'){const wasOpen=menu&&!menu.classList.contains('hidden');closeMenu(h);h.querySelectorAll('details[open]').forEach(d=>d.open=false);if(wasOpen)h.querySelector('.sp-menu-toggle').focus()}
  if(e.key==='Tab'&&menu&&!menu.classList.contains('hidden')){const all=[h.querySelector('.sp-menu-toggle'),...menu.querySelectorAll('a,button')];const first=all[0],last=all.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
 });
 window.addEventListener('resize',()=>{if(innerWidth>=1200)closeMenu(document.querySelector('.sp-site-header'))});
 async function warmFrameAssets(){try{
  if(!navigator.serviceWorker?.controller||!('caches'in window))return;
  const worker=new URL(navigator.serviceWorker.controller.scriptURL),parts=worker.pathname.split('/').filter(Boolean),app=parts.length===1?'root':parts[0];
  if(app!=='root'&&!icons.has(app))return;
  // Only the controlling application's existing namespace, never another app or user data.
  const own=(await caches.keys()).filter(k=>k.startsWith('sp360:'+app+':'));if(!own.length)return;
  const response=await fetch('/szakipiac-logo-promo.png',{cache:'force-cache'});if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/'))return;
  await Promise.all(own.map(async k=>(await caches.open(k)).put('/szakipiac-logo-promo.png',response.clone())));
 }catch{/* Its new worker also precaches the frame; a failed warm-up never blocks a planner. */}}
 async function start(){mount();syncLanguageLinks();window.SP360_SHELL.assetsReady=warmFrameAssets();const h=document.querySelector('.sp-site-header');if(!h||h.dataset.owner==='legacy')return;window.SP360_SHELL.setAuthClient(client||window.SP360?.client||((window.supabase&&window.SP360_CONFIG)?window.supabase.createClient(SP360_CONFIG.url,SP360_CONFIG.key):null));}
 window.SP360_SHELL={header,footer,mount,icon,refreshAuth,setAuthClient(c){if(!c||client===c)return;client=c;client.auth.onAuthStateChange(()=>setTimeout(refreshAuth,0));refreshAuth()}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
