/* Gipszkarton 1.8: browser-local plans, view modes and pointer-driven drawings. */
(function(){
'use strict';
const $=id=>document.getElementById(id),app=window.GipszkartonApp,data=window.DrywallPlans;
const KEY='gipszkarton-tervezo.library.v1',VERSION_KEY=KEY+'.appVersion';
let library=data.empty(),storage=null,storageProblem='',saveTimer,applying=false,migratedDraft=false;
function status(message,error=false){$('planStatus').textContent=message;$('planStatus').classList.toggle('status-error',error);}
function storageNotice(){
  $('storageNotice').hidden=!storageProblem;
  $('storageNotice').textContent=storageProblem;
}
try{
  storage=window.localStorage;library=data.library(storage.getItem(KEY));
  const migration=data.migrateLegacyDraft(library.draft,storage.getItem(VERSION_KEY));
  if(migration.migrated){library.draft=migration.draft;migratedDraft=true;}
}
catch(e){storage=null;storageProblem='A böngészőben mentés most nem érhető el, vagy a korábbi tervtár nem olvasható. A korábbi adatokat nem írjuk felül. Használd a Tervfájl letöltése gombot.';}
storageNotice();
function persist(){
  if(!storage)return false;
  try{storage.setItem(KEY,JSON.stringify(library));storage.setItem(VERSION_KEY,data.APP_VERSION);return true;}
  catch(e){storageProblem='A böngésző nem tudta elmenteni a változást (például megtelt a tárhely). Töltsd le a tervfájlt a megőrzéshez.';storageNotice();return false;}
}
function refreshPlans(selected=''){
  const select=$('savedPlans');select.replaceChildren();
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Válassz egy korábban mentett tervet';select.append(placeholder);
  for(const plan of library.plans){const option=document.createElement('option');option.value=plan.id;option.textContent=plan.name+' · '+new Date(plan.updatedAt).toLocaleString('hu-HU');select.append(option);}
  select.value=selected;updatePlanButtons();
}
function updatePlanButtons(){const selected=library.plans.some(plan=>plan.id===$('savedPlans').value);$('loadPlan').disabled=!selected;$('deletePlan').disabled=!selected;}
function setMode(mode,save=true){
  library.viewMode=mode;document.body.classList.toggle('simple-mode',mode==='simple');
  $('simpleMode').setAttribute('aria-pressed',String(mode==='simple'));
  $('detailedMode').setAttribute('aria-pressed',String(mode==='detailed'));
  $('advanced').open=mode==='detailed';
  $('viewModeHint').textContent=mode==='simple'?'Egyszerű nézet: az alapadatokból számolunk. Az egyedi profil- és csavarbeállításokat a Részletes nézetben éred el.':'Részletes nézet: a profilok, függesztők és csavarok egyedi beállításai is elérhetők.';
  if(save)queueSave();updateCustomHint();
}
function updateCustomHint(){
  const r=app.getResult();
  const custom=r&&Array.from($('advanced').querySelectorAll('[name]')).some(el=>r.p[el.name]!==window.DrywallEngine.defaults[el.name]);
  $('customSettingsHint').hidden=!(library.viewMode==='simple'&&custom);
}
function current(){
  const r=app.getResult();if(!r)throw Error('A mentés előtt javítsd a számításnál jelzett hibát.');
  // Read current fields too: a pending recalculation must never save an older result.
  return data.snapshot({name:$('planName').value,parameters:app.getParameters(),viewMode:library.viewMode});
}
function saveDraft(){
  clearTimeout(saveTimer);
  try{library.draft=current();const ok=persist();status(ok?'Az utolsó érvényes terv automatikusan mentve ebben a böngészőben.':'A terv ebben az ablakban elérhető. A megőrzéshez töltsd le a tervfájlt.',!ok);}
  catch(e){status('Nincs új automatikus mentés: '+e.message+' A korábbi mentés megmaradt.',true);}
}
function queueSave(){if(applying)return;clearTimeout(saveTimer);saveTimer=setTimeout(saveDraft,600);}
if(migratedDraft)persist();
function applyPlan(plan,message){
  const checked=data.snapshot(plan,true); // Preserve old local plans; invalid geometry must show an error, never a drawing.
  clearTimeout(saveTimer);applying=true;
  try{app.restoreParameters(checked.parameters);$('planName').value=checked.name;setMode(checked.viewMode,false);}
  finally{applying=false;}
  const valid=!!app.getResult();if(valid)library.draft=checked;const ok=valid?persist():!!storage;
  status(app.getResult()?message+(ok?' A munkaterv automatikusan mentve.':' Töltsd le a tervfájlt a megőrzéshez.'):'A terv beállításai betöltve, de az 1.8-as ellenőrzés javítást kér. Nézd meg a számítás hibaüzenetét; addig nem készült rajz.',!ok||!app.getResult());
}
function report(action){try{action();}catch(e){status(e.message,true);}}
$('simpleMode').addEventListener('click',()=>setMode('simple'));
$('detailedMode').addEventListener('click',()=>setMode('detailed'));
$('planName').addEventListener('input',queueSave);
$('savedPlans').addEventListener('change',updatePlanButtons);
$('savePlan').addEventListener('click',()=>report(()=>{
  const snapshot=current();
  if(library.plans.length>=data.MAX_PLANS)throw Error('Legfeljebb 50 terv tárolható. Töltsd le, majd töröld a már nem szükséges tervet.');
  const plan={id:typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2),updatedAt:new Date().toISOString(),...snapshot};
  library.plans.unshift(plan);library.draft=snapshot;const ok=persist();refreshPlans(plan.id);
  status(ok?'Új példány mentve: '+plan.name+'. A korábbi tervek megmaradtak.':'A terv csak ebben az ablakban lett eltárolva. Töltsd le a tervfájlt.',!ok);
}));
$('loadPlan').addEventListener('click',()=>report(()=>{const plan=library.plans.find(p=>p.id===$('savedPlans').value);if(plan)applyPlan(plan,'Betöltve: '+plan.name+'.');}));
$('deletePlan').addEventListener('click',()=>report(()=>{
  const plan=library.plans.find(p=>p.id===$('savedPlans').value);if(!plan)return;
  if(!window.confirm('Törlöd a névvel mentett tervet: „'+plan.name+'”? Az aktuális számítás megmarad.'))return;
  library.plans=library.plans.filter(p=>p.id!==plan.id);const ok=persist();refreshPlans();status(ok?'A kiválasztott mentés törölve. Az aktuális számítás megmaradt.':'A törlés nem menthető a böngészőbe.',!ok);
}));
$('newPlan').addEventListener('click',()=>report(()=>{
  saveDraft();
  if(!window.confirm('Új tervet kezdesz alapbeállításokkal? A névvel mentett tervek megmaradnak. A jelenlegi munkát előtte a Terv mentése vagy Tervfájl letöltése gombbal őrizheted meg.'))return;
  applyPlan({name:'Új terv',parameters:{...window.DrywallEngine.defaults},viewMode:library.viewMode},'Új terv megnyitva.');$('savedPlans').value='';updatePlanButtons();
}));
function download(name,text){const url=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('exportPlan').addEventListener('click',()=>report(()=>{
  const plan=current(),filename=plan.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'terv';
  download('gipszkarton-'+filename+'.json',data.makeFile(plan));status('A tervfájl letöltése elindult. Másik gépen a Tervfájl megnyitása gombbal folytathatod.');
}));
$('importPlan').addEventListener('click',()=>$('planFile').click());
$('planFile').addEventListener('change',async()=>{
  const file=$('planFile').files[0];if(!file)return;
  try{if(file.size>data.MAX_BYTES)throw Error('A tervfájl legfeljebb 256 KB lehet.');const plan=data.readFile(await file.text());applyPlan(plan,'Tervfájl megnyitva: '+plan.name+'.');$('savedPlans').value='';updatePlanButtons();}
  catch(e){status('A fájl nem tölthető be: '+e.message+' A jelenlegi terv megmaradt.',true);}
  finally{$('planFile').value='';}
});
app.subscribe(()=>{updateCustomHint();queueSave();});
window.addEventListener('pagehide',saveDraft);
window.addEventListener('storage',event=>{
  if(event.key!==KEY&&event.key!==null)return;
  clearTimeout(saveTimer);storage=null;storageProblem='Másik ablakban megváltozott a tervtár. Az ütközés elkerüléséhez az automatikus mentés ebben az ablakban leállt. Töltsd le az aktuális tervfájlt, majd frissítsd az oldalt.';storageNotice();status('A tervtár másik ablakban megváltozott. Az aktuális rajz megmaradt.',true);
});
refreshPlans();setMode(library.viewMode,false);
if(library.draft){report(()=>applyPlan(library.draft,migratedDraft?'A régi alapbeállítások frissítve: automatikus kiosztás, 0% tartalék.':'Az utolsó érvényes munkaterv visszaállítva.'));}
else{status(storage?'A változásokat automatikusan mentjük ebben a böngészőben. Névvel külön példányt is menthetsz.':'A böngészőben mentés nem érhető el. Tervfájlként megőrizheted a munkát.',!storage);}

// Both drawings share a dialog, while their original DOM and event handlers are retained.
const dialog=$('drawingViewer');let activeView=null,placeholder=null,opener=null;
const views={frame:{viewport:$('diagramViewport'),label:'Vázkiosztási rajz'},panels:{viewport:$('panelViewport'),label:'Kartonlapok kiosztása'}};
function zoomLabel(){if(activeView)$('viewerZoom').textContent=Math.round(app.getZoom(activeView)*100)+'%';}
function setScale(kind,value,oldAnchor,newAnchor=oldAnchor){
  const viewport=views[kind].viewport,old=app.getZoom(kind),beforeX=viewport.scrollLeft,beforeY=viewport.scrollTop;
  const next=app.setZoom(kind,value),ratio=next/old;
  if(oldAnchor){viewport.scrollLeft=(beforeX+oldAnchor.x)*ratio-newAnchor.x;viewport.scrollTop=(beforeY+oldAnchor.y)*ratio-newAnchor.y;}
  zoomLabel();return next;
}
function fit(kind){
  const viewport=views[kind].viewport,svg=viewport.querySelector('svg');
  if(!svg)return;
  const box=svg.viewBox.baseVal;
  setScale(kind,Math.min(1,(viewport.clientHeight-4)/(viewport.clientWidth*box.height/box.width)));
  viewport.scrollLeft=0;viewport.scrollTop=0;
}
function openView(kind,button){
  if(!app.getResult()){status('A rajz megnyitása előtt javítsd a számítási hibát.',true);return;}
  activeView=kind;opener=button;const viewport=views[kind].viewport;placeholder=document.createComment('drawing-home');viewport.before(placeholder);$('viewerHost').append(viewport);$('viewerTitle').textContent=views[kind].label;dialog.showModal();document.body.classList.add('viewer-open');fit(kind);$('closeViewer').focus();
}
function restoreView(){
  if(activeView&&placeholder){placeholder.replaceWith(views[activeView].viewport);fit(activeView);}
  document.body.classList.remove('viewer-open');activeView=null;placeholder=null;if(opener)opener.focus({preventScroll:true});
}
dialog.addEventListener('close',restoreView);
$('closeViewer').addEventListener('click',()=>dialog.close());
$('viewerZoomIn').addEventListener('click',()=>{if(activeView)setScale(activeView,app.getZoom(activeView)+.25);});
$('viewerZoomOut').addEventListener('click',()=>{if(activeView)setScale(activeView,app.getZoom(activeView)-.25);});
$('viewerFit').addEventListener('click',()=>{if(activeView)fit(activeView);});
$('frameFullscreen').addEventListener('click',()=>openView('frame',$('frameFullscreen')));
$('panelsFullscreen').addEventListener('click',()=>openView('panels',$('panelsFullscreen')));
$('frameFit').addEventListener('click',()=>fit('frame'));
$('panelsFit').addEventListener('click',()=>fit('panels'));
function center(points){return{x:points.reduce((sum,p)=>sum+p.x,0)/points.length,y:points.reduce((sum,p)=>sum+p.y,0)/points.length};}
function distance(points){return Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y);}
for(const [kind,{viewport}] of Object.entries(views)){
  const pointers=new Map();viewport.classList.add('interactive-viewport');
  viewport.addEventListener('pointerdown',event=>{
    if(event.pointerType==='mouse'&&event.button!==0)return;
    viewport.focus({preventScroll:true});pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});viewport.setPointerCapture(event.pointerId);viewport.classList.add('is-dragging');
  });
  viewport.addEventListener('pointermove',event=>{
    if(!pointers.has(event.pointerId))return;
    const before=[...pointers.values()];pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});const after=[...pointers.values()],oldCenter=center(before),newCenter=center(after);
    if(before.length===2){
      const rect=viewport.getBoundingClientRect(),oldDistance=distance(before);
      if(oldDistance>5)setScale(kind,app.getZoom(kind)*distance(after)/oldDistance,{x:oldCenter.x-rect.left,y:oldCenter.y-rect.top},{x:newCenter.x-rect.left,y:newCenter.y-rect.top});
    }else{viewport.scrollLeft-=newCenter.x-oldCenter.x;viewport.scrollTop-=newCenter.y-oldCenter.y;}
    event.preventDefault();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(type,event=>{pointers.delete(event.pointerId);if(!pointers.size)viewport.classList.remove('is-dragging');});
  viewport.addEventListener('wheel',event=>{if(!event.ctrlKey)return;event.preventDefault();const rect=viewport.getBoundingClientRect();setScale(kind,app.getZoom(kind)*Math.exp(-event.deltaY*.01),{x:event.clientX-rect.left,y:event.clientY-rect.top});},{passive:false});
  viewport.addEventListener('keydown',event=>{
    if(event.key==='+'||event.key==='='){event.preventDefault();setScale(kind,app.getZoom(kind)+.25);}
    else if(event.key==='-'){event.preventDefault();setScale(kind,app.getZoom(kind)-.25);}
    else if(event.key==='0'){event.preventDefault();fit(kind);}
  });
  viewport.addEventListener('dragstart',event=>event.preventDefault());
}
// Retain the former printed assembly guide, even when it is collapsed onscreen.
let printDetails=[];
window.addEventListener('beforeprint',()=>{
  if(activeView){restoreView();dialog.close();}
  printDetails=Array.from(document.querySelectorAll('.guide-details')).map(el=>({el,open:el.open}));
  for(const item of printDetails)item.el.open=true;
});
window.addEventListener('afterprint',()=>{for(const item of printDetails)item.el.open=item.open;printDetails=[];});
})();
