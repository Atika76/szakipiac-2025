/* Gipszkarton tervező 1.8. Millimetre geometry, no external dependencies. */
(function(root){
'use strict';
const EPS=0.001;
const ceilingRules=typeof module==='object'&&module.exports?require('./ceiling-rules.js'):root.DrywallCeilingRules;
const seamLayout=typeof module==='object'&&module.exports?require('./seam-layout.js'):root.DrywallSeamLayout;
const defaults={kind:'ceiling',frame:'metal',grid:'double',ceilingSystem:'knauf',length:5,width:4,direction:'normal',profileDirection:'width',layoutMode:'auto',supportPositions:'',drop:20,hanger:'auto',base:'concrete',floorType:'concreteSolid',wallBase:'unknown',beamOrientation:'none',beamPositions:'',beamWidth:100,wallProfile:75,studStock:3,woodWidth:50,woodDepth:30,boardWidth:1200,boardLength:2000,boardType:'normál',layers:1,thickness:12.5,waste:0,insulation:0,membrane:'no',loadClass:30,mountSpacing:400,mainSpacing:1000,hangerSpacing:750,clearance:70,directMax:120,directMin:20,stock:3,edgeStock:3,edgeFixSpacing:800,screwPack:1000,fillerRate:0.3,fillerPack:25,woodCrossScrews:2,woodHangerScrews:2,woodSpliceScrews:8,woodSplicePlates:2};
const ranges={beamWidth:[40,350],loadClass:[15,30],length:[.3,20],width:[.3,20],drop:[1,300],wallProfile:[50,100],studStock:[1,8],woodWidth:[30,200],woodDepth:[20,200],boardWidth:[600,1500],boardLength:[1000,4000],layers:[1,2],thickness:[12.5,15],waste:[0,30],insulation:[0,300],mountSpacing:[150,625],mainSpacing:[200,1000],hangerSpacing:[200,1250],clearance:[30,150],directMax:[30,200],directMin:[5,80],stock:[3,4],edgeStock:[3,4],edgeFixSpacing:[200,800],screwPack:[50,2000],fillerRate:[.1,1],fillerPack:[5,25],woodCrossScrews:[1,8],woodHangerScrews:[1,8],woodSpliceScrews:[4,32],woodSplicePlates:[1,4]};
const enums={kind:['ceiling','lining','partition'],frame:['metal','wood'],grid:['single','double'],ceilingSystem:['knauf','rigips'],direction:['normal','rotate'],profileDirection:['length','width'],layoutMode:['auto','manual'],hanger:['auto','direct','rod','bracket','nonius'],base:['concrete','masonry','timber','other'],floorType:['concreteSolid','concreteBeam','timber','unknown'],wallBase:['unknown','solidMasonry','hollowMasonry','aac','concrete','timber','drywall'],beamOrientation:['none','parallel','perpendicular'],boardType:['normál','impregnált','tűzgátló'],membrane:['yes','no']};
defaults.ceilingWeight=0;ranges.ceilingWeight=[0,200];
function validate(input){
// 1.6/1.7 tervfájlok: külön födém- és faladat nem létezett. Soha ne
// feltételezzünk ebből bizonyított tömör téglafalat / monolit födémet.
const p={...defaults,...input};
// Régi mentésekben a profilirány még a karton irányából következett.
if(input&&!Object.hasOwn(input,'profileDirection'))p.profileDirection=p.direction==='rotate'?'length':'width';
if(input&&!Object.hasOwn(input,'floorType')&&Object.hasOwn(input,'base'))p.floorType=input.base==='concrete'?'concreteSolid':input.base==='timber'?'timber':'unknown';
if(input&&!Object.hasOwn(input,'wallBase'))p.wallBase='unknown';
for(const[k,[min,max]]of Object.entries(ranges)){p[k]=Number(p[k]);if(!Number.isFinite(p[k])||p[k]<min||p[k]>max)throw Error('Hibás érték: '+k+' ('+min+'–'+max+').');}for(const[k,v]of Object.entries(enums))if(!v.includes(p[k]))throw Error('Ismeretlen beállítás: '+k);for(const k of ['layers','screwPack','woodCrossScrews','woodHangerScrews','woodSpliceScrews','woodSplicePlates'])if(!Number.isInteger(p[k]))throw Error('Egész szám szükséges: '+k);if(![50,75,100].includes(p.wallProfile)||![3,4].includes(p.stock)||![3,4].includes(p.edgeStock)||![5,25].includes(p.fillerPack)||![12.5,15].includes(p.thickness))throw Error('Érvénytelen gyári méret.');if(typeof p.beamPositions!=='string'||p.beamPositions.length>1800)throw Error('Hibás gerendakiosztás. Pontosan mérj és pontosvesszővel válaszd el a távolságokat.');
 if(typeof p.supportPositions!=='string'||p.supportPositions.length>1800)throw Error('Hibás kartontartó-profilkiosztás. Pontosan mérj, és pontosvesszővel válaszd el a távolságokat.');
 return p;}
function anchoredGrid(D,maxStep,edge){if(D<=2*edge)return[D/2];const n=Math.ceil((D-2*edge)/maxStep);return Array.from({length:n+1},(_,i)=>edge+i*(D-2*edge)/n);}
function wallGrid(D,s){const a=[0];for(let x=s;x<D-EPS;x+=s)a.push(x);a.push(D);return a;}
// Knauf D11: approx. 100 mm board cantilever at the perimeter.
// Keep full spacing from the first axis; split a short final bay so CDs cannot overlap.
function ceilingGrid(D,s){
 const edge=Math.min(100,D/2);if(D<=2*edge)return[D/2];const end=D-edge,axes=[edge];
 // Start the spacing phase at the room datum. With 400 mm profiles,
 // 1200 and 2000 mm board joints naturally land on the 3rd and 5th axes.
 let first=Math.ceil((edge+60)/s)*s;if(first-edge>s+EPS)first=edge+s;
 for(let x=first;x<end-60;x+=s)axes.push(x);
 if(axes.length>1){
  const lastGap=end-axes.at(-1),adjusted=end-Math.min(200,s/2);
  if(lastGap<150){const last=axes.pop();if(adjusted-axes.at(-1)<=s&&adjusted-axes.at(-1)>=60)axes.push(adjusted);else axes.push(last);}
  else if(lastGap>s+EPS&&adjusted-axes.at(-1)<=s&&adjusted-axes.at(-1)>=60)axes.push(adjusted);
 }
 axes.push(end);
 if(axes.some((x,i)=>i&&(x-axes[i-1]>s+EPS||x-axes[i-1]<60-EPS)))throw Error('A profilsor nem alakítható ki a megadott tengelytávval és gyártói szélső távolsággal.');
 return axes;
}
function measuredSupportGrid(D,maxStep,raw,edgeLimit){
 if(!raw.trim())return null;
 const values=raw.split(/[;\s]+/).filter(Boolean).map(v=>Number(v.replace(',','.'))*10);
 if(!values.length||values.some(v=>!Number.isFinite(v)||v<=EPS||v>=D-EPS))throw Error('A profilsínek helye hibás vagy a mennyezet szélére esik. A faltól mért tengelyeket cm-ben add meg, pontosvesszővel elválasztva.');
 values.sort((a,b)=>a-b);
 if(values.some((v,i)=>i&&v-values[i-1]<10-EPS))throw Error('A megadott profil-tengelyek ismétlődnek vagy 1 cm-nél közelebb vannak egymáshoz.');
 edgeLimit=Math.min(edgeLimit,D/2);
 if(values[0]>edgeLimit+EPS||D-values.at(-1)>edgeLimit+EPS)throw Error('A legszélső kartontartó profil legfeljebb '+(edgeLimit/10)+' cm-re lehet a faltól ennél a gyártói mennyezeti rendszernél.');
 if(values.slice(1).some((v,i)=>v-values[i]>maxStep+EPS))throw Error('A megadott kartontartó profilok között '+(maxStep/10)+' cm-nél nagyobb távolság van. A kiválasztott gyártói rendszer határértékét tartsd be.');
 return values;
}
// Profil-toldások: minimum 1200 mm eltolt szomszédos sorok; a rövid,
// fal melletti toldási maradékot elkerüljük. Egy szálból álló elemhez nincs toldás.
function segments(D,stock,row,stagger=1200){
  if(D<=stock+EPS)return{parts:[D],joints:[]};
  const tail=Math.min(600,stock/3),even=[];
  for(let x=stock;x<D-EPS;x+=stock)even.push(x);
  if(D-even.at(-1)<tail)even[even.length-1]=D-tail;
  const joints=row%2===0?even:[...even.map(x=>x-stagger)];
  while(row%2===1&&D-joints.at(-1)>stock+EPS)joints.push(Math.min(joints.at(-1)+stock,D-tail));
  const parts=[],positions=[0,...joints,D];
  for(let i=1;i<positions.length;i++){
    const size=positions[i]-positions[i-1];
    if(size<1-EPS||size>stock+EPS)throw Error('Nem megfelelő CD toldási felosztás.');
    parts.push(size);
  }
  return{parts,joints};
}
function packCuts(parts,stock){const bins=[];for(const len of [...parts].sort((a,b)=>b-a)){if(len>stock+EPS)throw Error('A vágandó elem hosszabb a gyári szálnál.');let best=-1;for(let i=0;i<bins.length;i++)if(bins[i].left+EPS>=len&&(best<0||bins[i].left<bins[best].left))best=i;if(best<0){bins.push({left:stock-len,cuts:[len]});}else{bins[best].cuts.push(len);bins[best].left-=len;}}return bins;}
// A szórt, fal mellé zsúfolódó függesztőket elkerülő globális kiosztás.
// A 100 mm-es peremtartalék és a 200 mm-es kívánt legkisebb köz PROGRAMOS
// szerelhetőségi heurisztika, NEM gyártói minimális méret. Szigorúbb fogadóaljzati
// előírás esetén a rögzítési pontokat külön ellenőrizni kell.
function hangers(D,maxStep,edge,blocked=[],inset=100){
  const safeInset=D<700?Math.min(inset,20):inset;
  const min=safeInset,max=D-safeInset;
  if(min>max+EPS)throw Error('A helyiség túl keskeny a választott függesztési védőtávhoz.');
  const allowed=x=>x>=min-EPS&&x<=max+EPS&&blocked.every(z=>Math.abs(x-z.at)>=z.radius-EPS);
  const values=new Set([min,max,edge,D-edge,D/2]);
  for(let x=Math.ceil(min/10)*10;x<=max+EPS;x+=10)values.add(x);
  for(const z of blocked){values.add(z.at-z.radius);values.add(z.at+z.radius);}
  const candidates=[...values].filter(allowed).sort((a,b)=>a-b);
  const plan=(minimumGap)=>{
    const n=candidates.length,counts=new Array(n).fill(Infinity),penalties=new Array(n).fill(Infinity),parents=new Array(n).fill(-1);
    for(let i=0;i<n;i++){
      const x=candidates[i];
      if(x<=edge+EPS){counts[i]=1;penalties[i]=.5*((edge-x)/maxStep)**2;}
      for(let j=i-1;j>=0;j--){
        const gap=x-candidates[j];if(gap>maxStep+EPS)break;if(gap<minimumGap-EPS)continue;
        if(!Number.isFinite(counts[j]))continue;
        const count=counts[j]+1,penalty=penalties[j]+((maxStep-gap)/maxStep)**2;
        if(count<counts[i]||(count===counts[i]&&penalty<penalties[i]-1e-12)){
          counts[i]=count;penalties[i]=penalty;parents[i]=j;
        }
      }
    }
    let best=-1,bestCount=Infinity,bestPenalty=Infinity;
    for(let i=0;i<n;i++){
      const x=candidates[i];if(x<D-edge-EPS||!Number.isFinite(counts[i]))continue;
      const penalty=penalties[i]+.5*((x-(D-edge))/maxStep)**2;
      if(counts[i]<bestCount||(counts[i]===bestCount&&penalty<bestPenalty)){
        best=i;bestCount=counts[i];bestPenalty=penalty;
      }
    }
    if(best===-1)return null;
    const points=[];for(let i=best;i!==-1;i=parents[i])points.push(candidates[i]);
    return points.reverse();
  };
  const planned=plan(D>=800?200:100)||plan(100)||plan(10);
  if(!planned)throw Error('Nem oldható meg ütközésmentes függesztés a megadott profilkiosztással és védőtávokkal. Módosítsd a váz irányát vagy a védőtávot.');
  return planned;
}
// A gerendák tengelyei cm-ben, a rajz BAL illetve FELSŐ falától.
// A valós oldalrögzítést a felmért gerendaszélesség adja; az ábra vázlat,
// nem helyettesíti a csavarok tényleges rögzíthetőségének helyszíni vizsgálatát.
function beamInput(p,D){
 const raw=p.beamPositions.trim();
 if(!raw)throw Error('Fagerendás födém: hiányzik a gerendák felmért tengelyhelye. Add meg a faltól mért centimétereket pontosvesszővel elválasztva (pl. 20; 80; 140; 200).');
 const arr=raw.split(/[;\s]+/).filter(Boolean).map(a=>Number(a.replace(',','.'))*10);
 if(arr.length<2||arr.length>150||arr.some(n=>!Number.isFinite(n)||n<=p.beamWidth/2||n>=D-p.beamWidth/2))throw Error('A gerendák helye hiányos vagy a helyiségből kilóg. Legalább két tengely kell, a megadott irányra merőleges faltól mérve.');
 arr.sort((a,b)=>a-b);
 if(arr.some((a,i)=>i&&a-arr[i-1]<=p.beamWidth+1))throw Error('A felmért gerendatengelyek a gerendaszélességhez képest összeérnek. Ellenőrizd az adatokat.');
 return arr;
}
function beamFaces(positions,width){return positions.flatMap((center,i)=>[{at:center-width/2,beam:i,face:'bal/felső'},{at:center+width/2,beam:i,face:'jobb/alsó'}]);}
// Minimális számú, megengedett gerenda-oldalsíkra eső rögzítési pontot
// választunk. Ha az előírt első/utolsó függesztő és közök nem tarthatók,
// nincs rajz, hanem egyértelmű hibaüzenet jelenik meg.
function selectBeamSites(D,maxGap,edge,sites,blocked=[],minGap=150){
 const allowed=sites.filter(p=>p.at>=10&&p.at<=D-10&&blocked.every(z=>Math.abs(p.at-z.at)>=z.radius-EPS)).sort((a,b)=>a.at-b.at);
 const n=allowed.length,best=Array(n).fill(Infinity),parent=Array(n).fill(-1),cost=Array(n).fill(Infinity);
 for(let i=0;i<n;i++){
  if(allowed[i].at<=edge+EPS){best[i]=1;cost[i]=Math.abs(allowed[i].at-edge)/maxGap;}
  for(let j=0;j<i;j++){
   const gap=allowed[i].at-allowed[j].at;
   if(gap<minGap-EPS||gap>maxGap+EPS||allowed[i].beam===allowed[j].beam||!Number.isFinite(best[j]))continue;
   const cnt=best[j]+1,score=cost[j]+(maxGap-gap)/maxGap;
   if(cnt<best[i]||(cnt===best[i]&&score<cost[i])){best[i]=cnt;cost[i]=score;parent[i]=j;}
  }
 }
 let finish=-1;for(let i=0;i<n;i++)if(D-allowed[i].at<=edge+EPS&&Number.isFinite(best[i])&&(finish<0||best[i]<best[finish]||(best[i]===best[finish]&&cost[i]<cost[finish])))finish=i;
 if(finish<0)throw Error('A felmért fagerendákból nem alakítható ki megengedett függesztőkiosztás: hiányzik szélső vagy köztes rögzítési lehetőség, esetleg egy ütközés miatt nincs hely. Fordítsd meg a CD-k irányát, mérj fel további gerendát, vagy tervezz külön igazolt közbenső tartót.');
 const chosen=[];for(let i=finish;i>=0;i=parent[i])chosen.push(allowed[i]);return chosen.reverse();
}
function panelLayout(L,H,bw,bl,ceiling,support,shift,patterns,layer){const panels=[];const nominal=Math.max(0,...support.slice(1).map((v,i)=>v-support[i]));const seamShift=nominal?Math.ceil(400/nominal)*nominal:400;if(ceiling){
let y=0,row=0;
while(y<H-EPS){
 const h=Math.min(row===0&&shift?bw/2:bw,H-y),ends=[0,...patterns[layer*2+row%2],L];
 for(let i=1;i<ends.length;i++)panels.push({x:ends[i-1],y,w:ends[i]-ends[i-1],h});
 y+=h;row++;
}}

else{let x=0,col=0;while(x<L-EPS){let limit=Math.min(L,x+bw);if(col===0&&shift)limit=Math.min(L,Math.max(150,bw/2));let end=limit>=L-EPS?L:Math.max(...support.filter(v=>v>x+EPS&&v<=limit+EPS));if(!Number.isFinite(end))throw Error('A lapszélesség nem fér össze az oszlopkiosztással.');let y=0,idx=0;while(y<H-EPS){let h=Math.min(H<=bl?H:idx===0&&(col+shift)%2?bl-400:bl,H-y);panels.push({x,y,w:end-x,h});y+=h;idx++;}x=end;col++;}}return panels;}
function screwCount(panels,support,ceiling,spacing,axis='x'){let count=0;for(const b of panels){const start=axis==='x'?b.x:b.y,span=axis==='x'?b.w:b.h,run=axis==='x'?b.h:b.w,lim=start+span;const lines=support.filter(t=>t>=start-EPS&&t<=lim+EPS);for(const pos of lines)count+=Math.max(2,Math.ceil(Math.max(0,run-30)/spacing)+1);}return count;}
function seamLength(panels,L,H){let length=0;for(const b of panels){if(b.x+b.w<L-EPS)length+=b.h;if(b.y+b.h<H-EPS)length+=b.w;}return length;}
// Reuse rectangular offcuts without rotating the board's long edge through 90 degrees.
// Every internal tapered-edge joint must retain the original long factory edge.
function packBoards(panels,bw,bl,ceiling,L,H,boardRotated=false){
const W=ceiling?(boardRotated?bw:bl):bw,B=ceiling?(boardRotated?bl:bw):bl;
const pieces=panels.map((b,i)=>({...b,id:'P'+(i+1),index:i,first:b.first??(ceiling?(boardRotated?b.x>EPS:b.y>EPS):b.x>EPS),last:b.last??(ceiling?(boardRotated?b.x+b.w<L-EPS:b.y+b.h<H-EPS):b.x+b.w<L-EPS)}));
function trial(split,order){const boards=[];
for(const p of [...pieces].sort(order)){
let best=null;
function inspect(board,bi){for(let fi=0;fi<board.free.length;fi++){const f=board.free[fi];if(p.w>f.w+EPS||p.h>f.h+EPS)continue;
for(const x of [...new Set([f.x,f.x+f.w-p.w])])for(const y of [...new Set([f.y,f.y+f.h-p.h])]){
const first=ceiling?(boardRotated?Math.abs(x)<EPS:Math.abs(y)<EPS):Math.abs(x)<EPS,last=ceiling?(boardRotated?Math.abs(x+p.w-W)<EPS:Math.abs(y+p.h-B)<EPS):Math.abs(x+p.w-W)<EPS;
let flip=false;if((p.first&&!first)||(p.last&&!last)){flip=true;if((p.first&&!last)||(p.last&&!first))continue;}
const score=f.w*f.h-p.w*p.h;if(!best||score<best.score-EPS)best={bi,fi,x,y,flip,score};
}}}
for(let bi=0;bi<boards.length;bi++)inspect(boards[bi],bi);
if(!best){boards.push({id:boards.length+1,w:W,h:B,cuts:[],free:[{x:0,y:0,w:W,h:B}]});inspect(boards.at(-1),boards.length-1);}
if(!best)throw Error('A lapdarab nem vágható ki a gyári hosszanti élek megtartásával.');
const board=boards[best.bi],f=board.free.splice(best.fi,1)[0],x=best.x,y=best.y;
board.cuts.push({id:p.id,index:p.index,x,y,w:p.w,h:p.h,flipX:best.flip,flipY:best.flip});
const dx=f.w-p.w,dy=f.h-p.h,rx=Math.abs(x-f.x)<EPS?x+p.w:f.x,ry=Math.abs(y-f.y)<EPS?y+p.h:f.y;
const rest=split==='vertical'?[{x:rx,y:f.y,w:dx,h:f.h},{x,y:ry,w:p.w,h:dy}]:[{x:f.x,y:ry,w:f.w,h:dy},{x:rx,y,w:dx,h:p.h}];
board.free.push(...rest.filter(r=>r.w>EPS&&r.h>EPS));
}
return boards;}
const orders=[(a,b)=>b.w*b.h-a.w*a.h||a.index-b.index,(a,b)=>ceiling?b.h-a.h||b.w-a.w||a.index-b.index:b.w-a.w||b.h-a.h||a.index-b.index];
let boards=null;for(const split of ['vertical','horizontal'])for(const order of orders){const candidate=trial(split,order);if(!boards||candidate.length<boards.length)boards=candidate;}
const assigned=pieces.map(p=>({...panels[p.index],id:p.id}));for(const board of boards)for(const cut of board.cuts)Object.assign(assigned[cut.index],{sourceBoard:board.id,sourceX:cut.x,sourceY:cut.y,flipX:cut.flipX,flipY:cut.flipY});
return{boards,panels:assigned,used:boards.length,stockWidth:W,stockHeight:B,unusedArea:boards.length*W*B-pieces.reduce((s,p)=>s+p.w*p.h,0)};
}
function calculate(input){const p=validate(input),autoSkipped=p.layoutMode==='auto'&&p.kind==='ceiling'&&p.floorType==='timber'?'A felmért fagerendás váz irányát az automatikus kiosztás nem módosítja.':null;if(p.layoutMode==='auto'&&p.kind==='ceiling'&&!autoSkipped){const candidates=[],profileDirections=p.supportPositions.trim()?[p.profileDirection]:['width','length'];for(const profileDirection of profileDirections)for(const direction of ['normal','rotate']){try{candidates.push(calculate({...p,profileDirection,direction,layoutMode:'manual'}));}catch(error){candidates.push({direction,profileDirection,error});}}const valid=candidates.filter(c=>!c.error);if(!valid.length)throw candidates.find(c=>c.error)?.error||Error('A megadott vázon egyik kartonirány sem ad érvényes kiosztást.');const rank=r=>[r.boardPlan.used,r.cutGroups.reduce((n,g)=>n+g.bins.length,0),r.frameLength,r.items.filter(i=>i.group==='Rögzítők').reduce((n,i)=>n+i.qty,0),r.boardPieces];valid.sort((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++)if(Math.abs(x[i]-y[i])>EPS)return x[i]-y[i];return 0;});const chosen=valid[0];chosen.p.layoutMode='auto';chosen.layoutComparison=candidates.filter(c=>!c.error).map(r=>({direction:r.p.direction,usedBoards:r.boardPlan.used,profileDirection:r.p.profileDirection,profileBars:r.cutGroups.reduce((n,g)=>n+g.bins.length,0),profileLength:r.frameLength}));chosen.layoutChoiceReason=p.supportPositions.trim()?'Az egyedi profiltengelyeket változatlanul hagyja, és a két kartonirányt hasonlítja össze.':'A profil- és kartonirányok kombinációit hasonlítja össze. Elsőként a táblaszámot, utána a profilszálakat, beépülő profilt, rögzítőket és lapdarabokat csökkenti.';return chosen;}if(p.kind==='ceiling'&&p.frame==='metal'&&p.grid==='single')p.ceilingSystem='rigips';const ceiling=p.kind==='ceiling',wall=!ceiling,wood=p.frame==='wood',double=ceiling&&p.grid==='double',partition=p.kind==='partition';let L=p.length*1000,H=p.width*1000;if(ceiling&&p.profileDirection==='length')[L,H]=[H,L];const boardRotated=ceiling&&((p.direction==='rotate')!==(p.profileDirection==='length'));const area=L*H/1e6,perimeter=2*(L+H)/1000,sides=partition?2:1,rate=1+p.waste/100;
const measuredBeams=ceiling&&p.floorType==='timber'&&p.beamOrientation!=='none';
if(ceiling&&p.floorType==='timber'&&p.beamOrientation==='none')throw Error('Fagerendás födém: válaszd ki a gerendák és a felső tartó CD-k irányviszonyát, és add meg az összes gerenda mért tengelyhelyét. Enélkül nem adunk függesztési tervet.');
if(measuredBeams&&!double)throw Error('Gerendához igazított függesztést jelenleg csak kétszintes mennyezet felső tartóprofiljaihoz számolunk.');
const beamDirection=measuredBeams?p.beamOrientation:null;
const beamCenters=measuredBeams?beamInput(p,beamDirection==='parallel'?H:L):[];
const beamSites=measuredBeams?beamFaces(beamCenters,p.beamWidth):[];
const manufacturerCeiling=ceiling&&!wood,rigipsCeiling=manufacturerCeiling&&p.ceilingSystem==='rigips',knaufCeiling=manufacturerCeiling&&!rigipsCeiling,manufacturerWall=wall&&!wood;
if(manufacturerCeiling&&(L>15000+EPS||H>15000+EPS))throw Error('15 m felett mozgási hézag / dilatáció külön megtervezése szükséges. A program legfeljebb 15 × 15 m-es összefüggő fém mennyezetet kezel; bontsd a tervet megtervezett mezőkre.');
const rigipsRule=rigipsCeiling?ceilingRules.resolve(p):null;
if(rigipsRule&&p.insulation>p.drop*10-p.layers*p.thickness+EPS)throw Error('A kiválasztott Rigips szigetelés nem fér el a burkolat mögötti térben. Növeld a leengedést és ellenőrizd a függesztő beépítési tartományát.');
const effectiveMainSpacing=rigipsRule&&double?Math.min(p.mainSpacing,rigipsRule.mainSpacing):p.mainSpacing;
const hangerEdge=rigipsCeiling?(double?400:250):knaufCeiling?250:wall?Math.min(250,H/3):400;
const hangerLabel={direct:'direktfüggesztő',rod:'száras rugós függesztő',nonius:'nóniuszfüggesztő'};
const system={name:wood?'Egyedi faváz-becslés':rigipsCeiling?'Rigips · '+(double?'dupla':'szimpla')+' CD-váz · '+p.layers+' × '+rigipsRule.board+' · '+hangerLabel[rigipsRule.hanger]:knaufCeiling?'Knauf D112 · dupla CD-váz':partition?'Rigips · UW/CW válaszfal':'Rigips · CD/UD előtétfal, állítható kengyellel',source:rigipsCeiling?rigipsRule.source:knaufCeiling?'https://knauf.com/api/download-center/v1/assets/515cb1af-74a9-4873-bf0e-9e6344f06a44?country=hu&download=true&locale=hu-HU':manufacturerWall?'https://www.rigips.hu/tar/'+(partition?'szobat-akarok-levalasztani':'tul-hangos-szomszed'):'',manufacturer:manufacturerCeiling||manufacturerWall,rule:rigipsRule};
if(p.hanger==='nonius'&&(!rigipsRule||rigipsRule.hanger!=='nonius'))throw Error('A nóniusz választás ebben a programban csak a megfelelő Rigips dupla RF-rendszereknél használható.');

const warnings=[],notes=[],items=[],cutGroups=[],frameLines=[],hangerPoints=[],crossings=[],joints=[],backings=[];
function add(group,name,qty,unit,pack=0,note='',reserve=true){if(qty<=EPS)return;const checkOnly=group==='Ellenőrizendő',need=reserve?qty*rate:qty,order=checkOnly?null:pack?Math.ceil((need-EPS)/pack):unit==='db'?Math.ceil(need-EPS):Math.ceil((need-EPS)*10)/10,extra=unit==='db'&&reserve&&!pack&&!checkOnly?Math.max(0,Math.ceil(need-EPS)-qty):0;if(extra)note+=(note?' ':'')+'A beépülő mennyiségen felül '+extra+' db tartalék ('+p.waste+'%).';items.push({group,name,qty,qtyWith10:qty*1.1,unit,order,orderUnit:checkOnly?'':pack?(unit==='kg'?'zsák':unit==='m'?'tekercs':'doboz'):unit,pack,note});}
function profile(group,name,lengths,stock,note=''){const bins=packCuts(lengths,stock),quantity=lengths.reduce((a,b)=>a+b,0)/1000,byLength=Math.ceil((quantity*rate-EPS)/(stock/1000)),order=Math.max(bins.length,Math.ceil(bins.length*rate-EPS),byLength),extra=order-bins.length;items.push({group,name,qty:quantity,qtyWith10:quantity*1.1,unit:'fm',order,orderUnit:'szál',pack:stock/1000,note:note+' · '+(stock/1000)+' m/szál; '+bins.length+' szál a vágástervhez'+(extra?' + '+extra+' tartalék':'')});cutGroups.push({name,stock,bins});return quantity;}
if(ceiling&&p.mountSpacing>400)throw Error('Mennyezetnél ebben a programban legfeljebb 400 mm szerelőprofil-táv adható meg.');
if(knaufCeiling&&p.directMax>120)throw Error('A kiválasztott Knauf direktfüggesztő maximuma 12 cm. Más termékhez külön rendszer szükséges.');
if(p.directMin>=p.directMax)throw Error('A direktfüggesztő minimuma legyen kisebb a maximumnál.');

if(knaufCeiling&&! [15,30].includes(p.loadClass))throw Error('A Knauf alapmodellben 15 vagy 30 terhelési osztály választható.');
const hangerLimit=rigipsRule?rigipsRule.hangerSpacing:knaufCeiling?(p.loadClass===15?950:750):wall&&!wood?900:p.hangerSpacing;
const effectiveHangerSpacing=Math.min(p.hangerSpacing,hangerLimit);
if(knaufCeiling&&p.ceilingWeight*9.80665/1000>p.loadClass/100+1e-9)throw Error('A megadott '+p.ceilingWeight+' kg/m² össztömeg meghaladja a választott '+(p.loadClass/100).toFixed(2)+' kN/m² terhelési osztályt. Válassz megfelelő terhelési osztályt / gyártói rendszert; a tömeget ne csökkentsd valótlan értékre.');
if(knaufCeiling&&p.layers>1&&p.loadClass===15)throw Error('Két lapréteghez válaszd a legfeljebb 0,30 kN/m² terhelési osztályt, és ellenőrizd a teljes rétegrend súlyát.');
if(manufacturerCeiling&&p.hangerSpacing>hangerLimit)notes.push('A függesztőtávot a program a '+(rigipsCeiling?'Rigips útmutató':'Knauf terhelési táblázat')+' szerinti '+hangerLimit+' mm-re sűrítette.');
if(rigipsRule&&double&&p.mainSpacing>rigipsRule.mainSpacing)notes.push('A tartóprofil-táv a kiválasztott Rigips rendszer alapján '+rigipsRule.mainSpacing+' mm-re korlátozva.');
if(rigipsRule)notes.push('Gyártói geometriai referencia: Rigips 2026, '+rigipsRule.printedPage+'. oldal, '+rigipsRule.id+'. A lap '+rigipsRule.board+'; a konkrét csatlakozások és a teljes rendszer igazolása külön szükséges.');
if(wall&&p.mountSpacing>600)throw Error('Falon legfeljebb 600 mm oszlopkiosztást használj.');
if(ceiling&&p.ceilingWeight===0&&manufacturerCeiling)warnings.push('Hiányzik a tényleges össztömeg kg/m² értéke! A kiosztás terhelési osztálya önmagában nem jelenti a mennyezet tényleges teherbírásának ellenőrzését.');
if(ceiling&&p.floorType==='unknown')warnings.push('Födémtípus nincs megadva: add meg, hogy monolit vasbeton, betongerendás/béléstestes vagy fagerendás. Rögzítőtermék nem választható.');
if(ceiling&&p.floorType==='concreteBeam')warnings.push('Betongerendás/béléstestes födém: a gerendák típusa, iránya, helye, a felfüggesztésre alkalmas zónák és a gyártó által jóváhagyott rögzítés hiányzik. Monolit betonhoz való beütőék NEM választható automatikusan.');
if(p.wallBase==='unknown')warnings.push('Oldalfal anyaga nincs megadva: válaszd ki külön a tömör téglát, üreges falazatot, pórusbetont, betont, fát vagy gipszkarton falat. Addig nincs konkrét UD-rögzítőtermék.');
if(p.wallBase==='hollowMasonry'||p.wallBase==='aac'||p.wallBase==='drywall')warnings.push('A választott oldalfalnál hiányzik a falazóelem vagy laprendszer pontos típusa, vastagsága, állapota és a rögzítő gyártói engedélye. Ne használj automatikusan tömör falazatra megadott dübelt.');
if(measuredBeams)warnings.push('Gerendákhoz illesztett geometriai kiosztás: a gerendaszélesség/tengelyhely helyszíni mérés. A rögzítőcsavar átmérője, hossza, behajtási mélysége, szél- és végtávolsága, a gerenda állapota/teherbírása, valamint a csatlakozóelem oldalrögzíthetősége még ellenőrzendő.');
if(wood)warnings.push('Egyedi faváz-becslés. A megadott '+p.woodWidth+'×'+p.woodDepth+' mm keresztmetszet, kiosztás, függesztő és csavarkapcsolatok teherbírását a kiválasztott szerkezettel külön ellenőrizni kell. Fém CD-keresztösszekötőt a program favázhoz nem rendel.');
if(!manufacturerCeiling&&(p.layers>1||p.thickness>12.5||p.insulation>0))warnings.push('A lapok és a szigetelés többletterhe miatt a megengedett profiltávot és függesztőtávot a választott gyártói rendszerben ellenőrizd. A program ezekből anyagmennyiséget számol, terhet nem méretez.');
if((ceiling||manufacturerWall)&&p.layers>1&&p.boardWidth<800)throw Error('Két rétegnél ebben az alapmodellben legalább 80 cm lapszélesség kell a 40 cm-es hézageltoláshoz.');
if(p.boardType==='tűzgátló')warnings.push('A tűzgátló lap kiválasztása önmagában nem igazol tűzálló szerkezetet. A teljes minősített rendszerhez tartozó kötőelemeket és hézagolót használd.');
let spacing=ceiling?p.mountSpacing:p.boardWidth/Math.ceil(p.boardWidth/p.mountSpacing),boardAwareGrid=knaufCeiling&&double&&!p.supportPositions.trim(),mount=ceiling?ceilingGrid(L,spacing):wallGrid(L,spacing);
const profileInset=ceiling&&!wood?5:0,mountLength=H-(ceiling&&!wood?10:wall&&!wood?20:0);
// Merőleges gerendáknál a szerelőprofilok néha 5 cm-re esnének a
// gerenda oldalától. Ilyenkor a szerelőprofilok közét fokozatosan
// CSÖKKENTJÜK, és minden függesztősort újra ellenőrzünk.
if(beamDirection==='perpendicular'){
 let chosen=null;
 for(let space=spacing;space>=Math.max(150,spacing-180);space-=10){
  const trial=ceilingGrid(L,space);let fits=true;
  // Két szomszédos tartóprofil sor más-más toldási eltolással készül.
  for(let row=0;row<2;row++){
const joints=segments(L-2*profileInset,p.stock*1000,row).joints.map(x=>x+profileInset);
   const blocked=[...trial.map(at=>({at,radius:p.clearance})),...joints.map(at=>({at,radius:Math.max(120,p.clearance)}))];
   try{selectBeamSites(L,effectiveHangerSpacing,hangerEdge,beamSites,blocked);}catch(_){fits=false;break;}
  }
  if(fits){chosen={trial,space};break;}
 }
 if(!chosen)throw Error('A gerendák és az alsó CD-k keresztezése miatt nem alakítható ki biztonságos geometriai függesztőkiosztás. Próbálj másik tartóprofil-irányt vagy külön igazolt függesztőcsatlakozást.');
 if(chosen.space<spacing)notes.push('A szerelőprofilokat a gerendák miatti ütközések elkerülésére '+(chosen.space/10)+' cm kiosztásra sűrítettük (az eredeti '+(spacing/10)+' cm helyett).');
 mount=chosen.trial;spacing=chosen.space;
}
if(ceiling&&p.supportPositions.trim()){
 if(wood)throw Error('A felmért kartontartó-profil tengelyek megadása ebben a változatban fém álmennyezeti rendszerhez érhető el.');
 if(beamDirection==='perpendicular')throw Error('Egyedi kartontartó-profil tengelyekkel a merőleges fagerendás kiosztás itt nem kombinálható. Add meg a gerendákhoz igazított profiltengelyeket a faváz külön tervében.');
 mount=measuredSupportGrid(L,spacing,p.supportPositions,knaufCeiling?100:150);
 notes.push('A kartonlapok kiosztása a megadott szerelő CD-profil tengelyekhez igazodik ('+mount.map(x=>(x/10).toFixed(1)).join('; ')+' cm). A rajzban szereplő tényleges vázat a helyszínen egyeztesd a tervvel.');
}
if(boardAwareGrid&&double){try{
 seamLayout.patterns(L,p.boardLength,mount,p.layers);
 const zones=[...new Set(mount.flatMap((_,i)=>segments(mountLength,p.stock*1000,i).joints.map(y=>y+profileInset)))].map(at=>({at,radius:p.clearance}));
 const trialMain=hangers(H,effectiveMainSpacing,150,zones,100);
 for(let i=0;i<trialMain.length;i++){const sg=segments(L-2*profileInset,p.stock*1000,i),blocked=[...mount.map(at=>({at,radius:p.clearance})),...sg.joints.map(at=>({at,radius:Math.max(120,p.clearance)}))];try{hangers(L,effectiveHangerSpacing,hangerEdge,blocked);}catch(err){throw Error('T'+(i+1)+' tartóprofilnál ('+(trialMain[i]/10).toFixed(1)+' cm) '+err.message);}}
 }catch(err){throw Error('A lapélek profilra igazítása ennél a tervnél nem fér össze a gyártói függesztési geometriával. '+err.message);}}
const mountSpliceZones=[...new Set(mount.flatMap((_,i)=>segments(mountLength,p.stock*1000,i).joints.map(y=>y+profileInset)))].map(at=>({at,radius:p.clearance}));
const main=double?(beamDirection==='parallel'?selectBeamSites(H,effectiveMainSpacing,150,beamSites,mountSpliceZones,150).map(x=>x.at):hangers(H,effectiveMainSpacing,150,mountSpliceZones,100)):[];
const stock=p.stock*1000,edgeStock=p.edgeStock*1000;let frameLength=0,hangerType='none',connection=0,rodLength=0,edgeFix=0;
const edgeParts=partition?[L,L]:[L,L,H,H];const edgeSegments=edgeParts.flatMap(d=>segments(d,edgeStock,0).parts);const timberName=p.woodWidth+'×'+p.woodDepth+' mm';
if(partition){frameLength+=profile('Váz',wood?'Fa alsó/felső keretléc '+timberName:'UW '+p.wallProfile+' padló- és mennyezeti profil',edgeSegments,edgeStock);const studLength=wood?H:H-15;if(studLength>p.studStock*1000+EPS)throw Error('A falmagassághoz hosszabb oszlop kell. Állítsd az „Oszlop gyári hossza” mezőt legalább '+Math.ceil(studLength/100)/10+' m-re. A program a faloszlopokat nem toldja.');frameLength+=profile('Váz',wood?'Fa faloszlop '+timberName:'CW '+p.wallProfile+' faloszlop',mount.map(()=>studLength),p.studStock*1000,'Teljes hosszú oszlop, toldás nélkül');}
else frameLength+=profile('Váz',wood?'Fa kerületi léc '+timberName:knaufCeiling?'Knauf UD 28/27 kerületi profil':rigipsCeiling?'Rigips UD 30 kerületi profil':'UD 30 kerületi profil',edgeSegments,edgeStock);
const effectiveEdgeFixSpacing=rigipsCeiling?Math.min(p.edgeFixSpacing,300):p.edgeFixSpacing;
edgeFix=edgeSegments.reduce((sum,d)=>sum+anchoredGrid(d,effectiveEdgeFixSpacing,Math.min(200,d/4)).length,0);if(partition)edgeFix+=2*anchoredGrid(H,p.edgeFixSpacing,Math.min(200,H/4)).length;
let mountCuts=[],mainCuts=[],mountSegments=[];
for(let i=0;i<mount.length;i++){let sg=segments(H,stock,i);if(partition){sg={parts:[H],joints:[]};}else if(wall&&!wood){if(mountLength>p.studStock*1000+EPS)throw Error('Az előtétfalhoz hosszabb CD szál szükséges: legalább '+Math.ceil(mountLength/10)+' cm. Az oszlopokat a program nem toldja.');sg={parts:[mountLength],joints:[]};mountCuts.push(...sg.parts);}else{sg=segments(mountLength,stock,i);mountCuts.push(...sg.parts);sg.joints=sg.joints.map(y=>y+profileInset);}mountSegments.push(sg);frameLines.push({x1:mount[i],y1:profileInset,x2:mount[i],y2:ceiling?H-profileInset:wall&&!wood?H-20:H,type:'mount',id:'S'+(i+1)});if(!partition)joints.push(...sg.joints.map(y=>({x:mount[i],y,type:'mount'})));}
if(!partition)frameLength+=profile('Váz',wood?'Fa szerelőléc / oszlop '+timberName:(knaufCeiling?'Knauf ':rigipsCeiling?'Rigips ':'')+'CD 60/27 szerelőprofil / faloszlop',mountCuts,wall&&!wood?p.studStock*1000:stock);
if(double){for(let i=0;i<main.length;i++){const sg=segments(L-2*profileInset,stock,i);sg.joints=sg.joints.map(x=>x+profileInset);mainCuts.push(...sg.parts);frameLines.push({x1:profileInset,y1:main[i],x2:L-profileInset,y2:main[i],type:'main',id:'T'+(i+1)});joints.push(...sg.joints.map(x=>({x,y:main[i],type:'main'})));for(const x of mount)crossings.push({x,y:main[i]});}frameLength+=profile('Váz',wood?'Fa tartóléc '+timberName:knaufCeiling?'Knauf CD 60/27 tartóprofil':rigipsCeiling?'Rigips CD 60/27 tartóprofil':'CD 60/27 tartóprofil',mainCuts,stock);}
if(!partition){const depth=wood?p.woodDepth:27;connection=p.drop*10-p.layers*p.thickness-depth*(double?2:1);if(!(wall&&!wood)&&connection<p.directMin-EPS)throw Error('Túl kicsi a leengedés / kiállás: a lapok és a váz után '+connection.toFixed(1)+' mm marad. Legalább '+((p.layers*p.thickness+depth*(double?2:1)+p.directMin)/10).toFixed(1)+' cm szükséges a beállított függesztővel.');hangerType=wall&&!wood?(p.hanger==='rod'?'rod':'bracket'):rigipsRule?rigipsRule.hanger:p.hanger==='auto'?(connection<=p.directMax?'direct':'rod'):p.hanger;if(hangerType==='bracket'&&(!wall||wood))throw Error('A Rigips állítható kengyel itt csak fém előtétfalhoz választható.');if(hangerType==='bracket'&&connection<0)throw Error('A lap és a CD profil nem fér el a megadott kiállásban.');if(hangerType==='direct'&&connection>p.directMax+EPS)throw Error('A direktfüggesztő állítási tartománya kevés: '+connection.toFixed(1)+' mm szükséges, a megadott maximum '+p.directMax+' mm.');if(wall&&hangerType==='rod')throw Error('A fal '+p.drop+' cm kiállásához a direktfüggesztő nem elegendő. Mennyezeti száras függesztőt falhoz nem számolunk. Válassz hosszabb, igazolt fali konzolt a direkt határának megadásával, vagy tervezz külön önálló CW/UW előtétfalat.');
const edge=hangerEdge;let bracketSize='';if(hangerType==='bracket'){const equivalent=(p.drop*10-p.layers*p.thickness+12.5)/10;bracketSize=equivalent>=3&&equivalent<=6?'3–6':equivalent>6&&equivalent<=9?'6–9':equivalent>9&&equivalent<=12?'9–12':'';if(!bracketSize)throw Error('A kiállás kívül esik a Rigips 3–6 / 6–9 / 9–12 cm kengyelek tartományán. Nagyobb kiálláshoz önálló CW/UW előtétfal szükséges.');}
if(double){for(let i=0;i<main.length;i++){const sg=segments(L-2*profileInset,stock,i);sg.joints=sg.joints.map(x=>x+profileInset);const blocked=[...mount.map(at=>({at,radius:p.clearance})),...sg.joints.map(at=>({at,radius:Math.max(120,p.clearance)}))];const xs=beamDirection==='perpendicular'?selectBeamSites(L,effectiveHangerSpacing,hangerEdge,beamSites,blocked):hangers(L,effectiveHangerSpacing,hangerEdge,blocked).map(at=>({at}));hangerPoints.push(...xs.map(site=>({x:site.at,y:main[i],row:i+1,axis:site.at,beam:site.beam??null})));}}
else for(let i=0;i<mount.length;i++){const ys=hangers(H,effectiveHangerSpacing,edge,mountSegments[i].joints.map(at=>({at,radius:Math.max(120,p.clearance)})));hangerPoints.push(...ys.map(y=>({x:mount[i],y,row:i+1,axis:y})));}
rodLength=Math.ceil((connection+50)/50)*50;
const hname=hangerType==='bracket'?'Rigips állítható kengyel '+bracketSize+' cm':wood?(hangerType==='direct'?'Fa vázhoz jóváhagyott direktfüggesztő':'Fa vázhoz jóváhagyott gyorsfüggesztő'):(hangerType==='direct'?(knaufCeiling?'Knauf közvetlen felfüggesztő CD 60/27-hez':rigipsCeiling?'Rigips direktfüggesztő CD 60/27-hez':'Direktfüggesztő CD 60/27-hez'):(knaufCeiling?'Knauf Ankerfix gyorsfüggesztő CD 60/27-hez':rigipsCeiling?'Rigips rugós gyorsfüggesztő fémhez':'Rugós gyorsfüggesztő CD 60/27-hez'));if(hangerType!=='nonius')add('Függesztés',hname,hangerPoints.length,'db',0,'Szükséges csatlakozási távolság: '+connection.toFixed(1)+' mm');if(hangerType==='rod')add('Függesztés',(knaufCeiling?'Knauf szemes függesztőpálca':rigipsCeiling?'Rigips szemes függesztőhuzal':'Szemes függesztőszár')+' · előzetes hossz '+rodLength+' mm',hangerPoints.length,'db',0,'Hosszbecslés: csatlakozási táv + 50 mm ráhagyás. A gyári szárhosszt és a gyorsfüggesztő beépítési tartományát vásárlás előtt ellenőrizd; ez nem gyártói szárméret-előírás.');
if(hangerType==='nonius'){
 add('Függesztés','Rigips nóniuszfüggesztő alsó rész CD 60/27-hez',hangerPoints.length,'db',0,'A kiválasztott RF-rendszer függesztője.');
 add('Függesztés','Rigips nóniuszfüggesztő felső rész – beépítési részlet szerinti hossz',hangerPoints.length,'db',0,'A szükséges csatlakozási tér '+connection.toFixed(1)+' mm. A felső rész gyári hosszát és az összeépítés tartományát a termék beépítési rajzából kell kiválasztani.');
 add('Függesztés','Rigips sasszeg a nóniuszhoz',2*hangerPoints.length,'db',0,'2 db / alsó–felső rész kapcsolat, Rigips sasszeg termékelőírás.');
}
if(rigipsRule&&p.ceilingWeight>0){
 const lines=double?main:mount,D=double?L:H,crossD=double?H:L;
 let maximumArea=0;
 for(let i=0;i<lines.length;i++){
  const crossLow=i?(lines[i-1]+lines[i])/2:0,crossHigh=i+1<lines.length?(lines[i]+lines[i+1])/2:crossD;
  const points=hangerPoints.filter(h=>h.row===i+1).map(h=>double?h.x:h.y);
  for(let j=0;j<points.length;j++){
   const low=j?(points[j-1]+points[j])/2:0,high=j+1<points.length?(points[j]+points[j+1])/2:D;
   maximumArea=Math.max(maximumArea,(crossHigh-crossLow)*(high-low)/1e6);
  }
 }
 const estimatedForce=p.ceilingWeight*9.80665/1000*maximumArea;
 if(estimatedForce>rigipsRule.capacity+1e-9)throw Error('A megadott teljes mennyezettömeg a kiosztás alapján túlterhelné a Rigips függesztőt. A pontterhelés előszűrése nem teljes statikai igazolás; külön méretezett rendszer szükséges.');
 notes.push('Megadott teljes tömegből ellenőrzött előzetes pontterhelés: '+estimatedForce.toFixed(3)+' kN. Ez csak túlterhelési előszűrés, nem teljes statikai számítás.');
}

if(ceiling){
 if(p.floorType==='concreteSolid'&&rigipsCeiling)add('Rögzítők','Rigips UDN 6/35 acél beütőék · MONOLIT VASBETON',hangerPoints.length,'db',0,'Gyártói rögzítő: UDN 6/35. Csak megfelelő, igazolt vasbeton fogadóalapban a gyártói beépítési feltételekkel; 1 db/függesztő a rendszer szerinti rögzítésnél. SOHA ne helyettesítsd műanyag dübellel.');
 else add('Ellenőrizendő','Mennyezeti rögzítési helyek – TERMÉK MÉG NINCS KIVÁLASZTVA',hangerPoints.length,'db',0,'Ez csak helyszám, nem rendelhető rögzítőtermék. Födémtípus, pontos fogadóalap, függesztő, rögzítő típusa és teherbírás igazolása szükséges.');
}else add('Ellenőrizendő',hangerType==='bracket'?'Falhoz illő kengyelrögzítő':'Falhoz illő direktfüggesztő-rögzítő',hangerPoints.length*(hangerType==='bracket'?1:2),'db',0,'A fal anyaga és a jóváhagyott rögzítő kiválasztása szükséges; csak tervezett pontszám.');
if(hangerType==='bracket')add('Szalagok','Csatlakozó szivacscsík-alátét a kengyelekre',hangerPoints.length,'db',0,'1 levágott alátét / kengyel.');
if(hangerType==='direct'||hangerType==='bracket'||wood)add('Rögzítők',wood?'Fa függesztőkapcsolat szerkezeti csavar':hangerType==='bracket'?'Rigips 421 Opel lemezcsavar, kengyel–CD':rigipsCeiling?'Rigips 421 Opel lemezcsavar, direktfüggesztő–CD':'LN 3,5×9 lemezcsavar, direktfüggesztő–CD',hangerPoints.length*(wood?p.woodHangerScrews:2),'db',p.screwPack,wood?'A csavarméretet és kapcsolatot külön méretezd.':'2 db / függesztő vagy kengyel.');
}
if(double){if(wood)add('Rögzítők','Faváz keresztezés szerkezeti csavar',crossings.length*p.woodCrossScrews,'db',p.screwPack,'A megadott '+p.woodCrossScrews+' db/pont; méret és kapcsolat egyedileg ellenőrizendő.');else add('Váz',knaufCeiling?'Knauf CD keresztösszekötő (dupla váz)':rigipsCeiling?'Rigips CD keresztösszekötő (dupla váz)':'CD keresztösszekötő (dupla váz)',crossings.length,'db');}
if(!wood&&!partition)add('Váz',knaufCeiling?'Knauf CD hossztoldó':rigipsCeiling?'Rigips CD hossztoldó':'CD hossztoldó',joints.length,'db',0,'A CD vágáslista szerinti toldások, szomszédos sorban 1200 mm eltolással.');
if(wood&&joints.length){add('Váz','Fa hossztoldó lemez (egyedileg választott)',joints.length*p.woodSplicePlates,'db',0,p.woodSplicePlates+' db / toldás becslés; lemezméret a választott kapcsolat szerint.');add('Rögzítők','Fa hossztoldás szerkezeti csavar',joints.length*p.woodSpliceScrews,'db',p.screwPack,p.woodSpliceScrews+' db / toldás becslés; csavarméret egyedileg ellenőrizendő.');}
if(p.wallBase==='solidMasonry')add('Rögzítők','Rigips beütődübel 6/40 (műanyag hüvely + csavar) · UD falrögzítés',edgeFix,'db',0,'Gyártói termék falazott szerkezetekhez. Ép, megfelelően teherbíró TÖMÖR falazaton; a gyártói beépítés, peremtávolság és rögzítési táv külön ellenőrizendő. A peremprofilhoz való; mennyezeti teherviselő függesztőnek TILOS.');
else add('Ellenőrizendő',p.wallBase==='timber'?'Peremprofil falrögzítő facsavar – méret még nincs meghatározva':p.wallBase==='drywall'?'UD-peremprofil CW-vázhoz való csavaros csatlakozása – termék nélkül':p.wallBase==='unknown'?'UD peremprofil falrögzítési pontjai – falanyag hiányzik':'UD peremprofil dübeles rögzítési helyei – termék nélkül',edgeFix,'db',0,'Falanyag: '+p.wallBase+'. A gyártói jóváhagyással, mérettel, tényleges rögzíthetőséggel rendelkező termék kiválasztása szükséges; ez nem kész vásárlási tétel.');
if(wood&&partition)add('Rögzítők','Fa oszlop–keret szerkezeti csavar',mount.length*4,'db',p.screwPack,'2 db / oszlopvég tervezési becslés; méret és kapcsolat egyedileg ellenőrizendő.');
add('Szalagok','Csatlakozó / akusztikai szalag',perimeter,'m',30,'Teljes kerület; profilhoz megfelelő szélesség.');
// If the selected sheet direction runs parallel to the furring channels,
// use the owner's practical staggered 2 m + 2 m + 1 m layout. The board ends
// cross the existing furring channels; do not force them onto the upper
// carrying-channel grid, which was creating unnecessary 180/190 cm pieces.
const parallelFurringLayout=ceiling&&boardRotated&&p.layoutMode==='manual'&&p.profileDirection==='length'&&p.direction==='normal'&&p.layers===1&&p.boardLength===2000&&H>=4000-EPS&&H<=6000+EPS;
let boardPieces=0,totalTape=0,allPanels=[],layerScrews=[];const boardSupport=boardRotated?main:mount;let seamPatterns=ceiling&&!parallelFurringLayout?seamLayout.patterns(boardRotated?H:L,p.boardLength,boardSupport,p.layers):null;
if(parallelFurringLayout)seamPatterns=[[2000,4000],[1000,3000]];
if(boardRotated&&ceiling&&!double&&!parallelFurringLayout)throw Error('Egysoros mennyezetnél ez a párhuzamos kartonkiosztás csak 1 rétegű, 200 cm-es táblával, 400–600 cm-es méretben támogatott; válassz másik kartonirányt vagy kétsoros vázat.');
// A low-joint-count pattern is not always the pattern that uses the fewest
// stock boards. For manageable single-layer ceilings, compare supported,
// staggered seam pairs after packing the actual rectangles into factory sheets.
const seamRun=boardRotated?H:L;
if(ceiling&&p.layers===1&&!parallelFurringLayout&&seamRun>p.boardLength+EPS&&seamRun<=6000+EPS&&boardSupport.length<=24){
 const options=seamLayout.candidates(seamRun,p.boardLength,boardSupport,400,192);let best=null;
 for(const first of options)for(const second of options){
  if(first.some(x=>second.some(y=>Math.abs(x-y)<400-EPS)))continue;
  const candidatePatterns=[first,second];
  let panels=boardRotated
   ?panelLayout(H,L,p.boardWidth,p.boardLength,true,boardSupport,0,candidatePatterns,0).map(b=>({x:b.y,y:b.x,w:b.h,h:b.w}))
   :panelLayout(L,H,p.boardWidth,p.boardLength,true,boardSupport,0,candidatePatterns,0);
  const packed=packBoards(panels,p.boardWidth,p.boardLength,true,L,H,boardRotated);
  const fullSheets=panels.filter(b=>Math.abs((boardRotated?b.h:b.w)-p.boardLength)<EPS).length;
  // Avoid adding seams just to save one stock sheet: preserve full-length
  // pieces, then minimize the number of installed pieces before sheet count.
  const score=[-fullSheets,panels.length,packed.used,packed.unusedArea];
  if(!best||score.some((v,i)=>v<best.score[i]-EPS&&score.slice(0,i).every((n,j)=>Math.abs(n-best.score[j])<EPS)))best={patterns:candidatePatterns,score};
 }
 if(best)seamPatterns=best.patterns;
}
for(let side=0;side<sides;side++)for(let layer=0;layer<p.layers;layer++){const shift=(side+layer)%2;let panels;if(boardRotated){const rotated=panelLayout(H,L,p.boardWidth,p.boardLength,true,boardSupport,shift,seamPatterns,layer);panels=rotated.map(b=>({x:b.y,y:b.x,w:b.h,h:b.w}));}else panels=panelLayout(L,H,p.boardWidth,p.boardLength,ceiling,boardSupport,shift,seamPatterns,layer);boardPieces+=panels.length;totalTape+=seamLength(panels,L,H)/1000;allPanels.push(...panels.map(b=>({...b,side,layer})));layerScrews[layer]=(layerScrews[layer]||0)+screwCount(panels,parallelFurringLayout?mount:boardSupport,ceiling,ceiling?170:250,parallelFurringLayout?'x':boardRotated?'y':'x');
if(wall&&wood)for(const b of panels)if(b.y+b.h<H-EPS)backings.push({x1:b.x,y1:b.y+b.h,x2:b.x+b.w,y2:b.y+b.h,type:'backing'});
}
if(wall&&backings.length){const unique=new Map(backings.map(b=>[[b.x1,b.y1,b.x2].map(v=>v.toFixed(3)).join(':'),b]));backings.splice(0,backings.length,...unique.values());const len=backings.map(b=>b.x2-b.x1);frameLength+=profile('Váz',wood?'Fa vízszintes hézagalátámasztás '+timberName:'Fali vízszintes hézagalátámasztó profil (egyedi részlet)',len,stock,'Vízszintes laphézagoknál; a kapcsolatot a választott falrendszerhez igazítsd.');add('Rögzítők',wood?'Hézagalátámasztás fa szerkezeti csavar':'Hézagalátámasztás LN lemezcsavar',backings.length*4,'db',p.screwPack,'4 db / alátámasztó elem tervezési becslés; egyedi kapcsolat szerint.');if(!wood)add('Váz','Hézagalátámasztás kapcsolószög',backings.length*2,'db',0,'2 db / alátámasztó elem tervezési becslés; részlet a választott falrendszer szerint.');warnings.push('A lap rövidebb a falmagasságnál: a vízszintes hézagok eltolva készülnek, alátámasztásuk, kapcsolóik és csavarjaik külön becsült tételek. A gyári él–vágott él találkozást a lapválasztással és élképzéssel el kell kerülni.');}
const seamCheck=ceiling?boardRotated?seamLayout.verify(allPanels.map(b=>({x:b.y,y:b.x,w:b.h,h:b.w})),H,L):seamLayout.verify(allPanels,L,H):null;
if(ceiling&&!parallelFurringLayout){const axes=boardRotated?main:mount,startAxis=boardRotated?'y':'x',axisLimit=boardRotated?H:L;for(const b of allPanels){const edges=boardRotated?[b.y,b.y+b.h]:[b.x,b.x+b.w];for(const edge of edges)if(edge>EPS&&edge<axisLimit-EPS&&!axes.some(axis=>Math.abs(axis-edge)<EPS))throw Error('A kiválasztott kartonirányban egy lapvég nem esik tartóprofilra ('+(edge/10).toFixed(1)+' cm). Adj meg megfelelő profilkiosztást vagy válaszd a másik kartonirányt.');}}
const boardPlan=packBoards(allPanels,p.boardWidth,p.boardLength,ceiling,L,H,boardRotated);allPanels=boardPlan.panels;
const boardArea=p.boardWidth*p.boardLength/1e6,boardOrder=Math.max(boardPlan.used,Math.ceil(boardPlan.used*rate-EPS));boardPlan.reserve=boardOrder-boardPlan.used;
items.push({group:'Lapok',name:(rigipsRule?rigipsRule.board:p.boardType[0].toUpperCase()+p.boardType.slice(1)+' gipszkarton')+' '+p.thickness+' mm · '+p.boardWidth+'×'+p.boardLength+' mm',qty:area*sides*p.layers,qtyWith10:area*sides*p.layers*1.1,exactBoards:boardPlan.used,boardsWith10:Math.ceil(boardPlan.used*1.1-EPS),unit:'m²',order:boardOrder,orderUnit:'tábla',pack:0,note:boardPieces+' lapdarab; a szabástervhez pontosan '+boardPlan.used+' tábla kell. A szabásterv maradék-újrafelhasználást és gyári élmegtartást figyelembe vevő, használható kiosztás; nem garantált matematikai minimum. Elméleti felületi minimum: '+Math.ceil(area*sides*p.layers/boardArea)+' tábla.'});
if(allPanels.some(b=>Math.min(b.w,b.h)<150-EPS))warnings.push('A lapkiosztásban 15 cm-nél keskenyebb szélső darab is van. Ez gyakorlati figyelmeztetési határ, nem gyártói minimum: ellenőrizd a szabhatóságot és a rögzítést, vagy válassz más lapméretet / profiltávot.');
let heightCheck=null;if(partition&&!wood){
const limit=p.thickness===12.5&&p.boardType==='normál'?(p.layers===2?{50:3.5,75:5,100:5.75}:{75:3.75,100:4.25})[p.wallProfile]:null;
heightCheck={limit:limit||null,exceeded:!!limit&&H>limit*1000+EPS,source:'https://rigipskalkulator.hu/hu/kalkulatorok/valaszfal'};
if(heightCheck.exceeded)warnings.push('A '+p.width+' m falmagasság meghaladja a Rigips referencia '+limit+' m-es határát (II. alkalmazási terület, 600 mm CW-táv, '+p.layers+' réteg/oldal, 12,5 mm RB lap). Ez a kiosztás így nem igazolt kivitelezési terv; válassz megfelelő teljes gyártói rendszert.');
else warnings.push(limit?'Falmagasság: '+p.width+' m; referenciahatár '+limit+' m (Rigips, II. alkalmazási terület, 600 mm CW-táv, '+p.layers+' réteg/oldal, 12,5 mm RB). A konkrét profil, lap, gyapot és csatlakozások rendszeradatát is ellenőrizd; ez nem tűzvédelmi igazolás.':'Ehhez a falprofil / laptípus / rétegszám összeállításhoz nincs beépített gyártói falmagassági határ. A '+p.width+' m-es magasság megfelelőségét a teljes gyártói rendszerből ellenőrizd.');
}
for(let i=0;i<p.layers;i++){const penetration=wood?Math.max(20,p.thickness):10;const min=(i+1)*p.thickness+penetration;const lengths=wood?[35,45,55,65,75]:[25,35,45,55,65,75];const chosen=lengths.find(n=>n>=min)||Math.ceil(min/5)*5;add('Rögzítők',(wood?'TD famenetű':knaufCeiling?'Knauf TN':'Rigips 212 fémvázas')+' lapcsavar '+chosen+' mm · '+(i+1)+'. réteg',layerScrews[i],'db',p.screwPack,'A lapkiosztás és a szerelővonalak alapján, '+(ceiling?170:250)+' mm köz; minden rétegnél teljes sűrűség.');}
add('Felületképzés',knaufCeiling?'Knauf papír hézagerősítő szalag':'Hézagerősítő szalag',totalTape,'m',50,'Minden réteg belső laphézagai; a választott rendszer előírása szerint.');
add('Felületképzés',knaufCeiling?'Knauf Fugenfüller Leicht hézagoló':'Rigips rendszerhez való hézagolóanyag',area*sides*p.layers*p.fillerRate,'kg',p.fillerPack,'Tervezési becslés '+p.fillerRate+' kg/m²/réteg. Teljes felületi glettelés és festés nincs benne.');
add('Szalagok','Peremcsatlakozás elválasztó szalag',perimeter*sides,'m',50,'A csatlakozási részlethez választandó.');
if(p.insulation>0){
 const akustoLayers=rigipsRule&&rigipsRule.id==='RF12-single'&&p.insulation===100?2:1;
 const insulationName=akustoLayers===2?'Isover Akusto · 50 mm · 2 réteg':rigipsRule&&rigipsRule.insulation?'Isover Akusto · '+p.insulation+' mm':p.insulation+' mm ásványgyapot';
 add('Szigetelés',insulationName,area*akustoLayers,'m²',0,akustoLayers===2?'Két réteg 50 mm; a mennyiség a két réteg összesített 50 mm-es anyagfelülete.':'Egyszeri vázkitöltés, kétoldali falnál sem kétszerezve.');
 if(!partition&&p.insulation>p.drop*10-p.layers*p.thickness)warnings.push('A megadott szigetelés vastagabb a burkolat mögötti teljes térnél. A rétegrendet módosítani kell.');
 if(partition&&p.insulation>(wood?p.woodDepth:p.wallProfile))warnings.push('A szigetelés vastagsága nagyobb a váz mélységénél.');
}
if(p.membrane==='yes'){add('Szigetelés','Párafékező / párazáró fólia',area*1.15,'m²',0,'15% átlapolás + anyagtartalék. Típus a rétegrend szerint.');add('Szigetelés','Fólia rendszeréhez való ragasztó / tömítőszalag',perimeter+area,'m',25,'Becslés: kerület + 1 m/m²; áttörések nincsenek benne.');}
const checks=[];
if(seamCheck)checks.push('Lapillesztések eltolása ellenőrizve: '+(seamCheck.minimum===null?'nincs összehasonlítandó belső illesztés':Math.round(seamCheck.minimum)+' mm; követelmény legalább 400 mm')+'.');
if(rigipsRule){
 checks.push('Rigips '+rigipsRule.id+': szerelőprofilköz legfeljebb '+rigipsRule.mountSpacing+' mm; '+(double?'tartóprofilköz legfeljebb '+rigipsRule.mainSpacing+' mm; ':'')+'függesztőköz legfeljebb '+rigipsRule.hangerSpacing+' mm; '+hangerLabel[rigipsRule.hanger]+'.');
 checks.push('Szélső szerelőprofil legfeljebb 100 mm (programkiosztás); '+(double?'szélső tartóprofil legfeljebb 150 mm; ':'')+'szélső függesztő legfeljebb '+hangerEdge+' mm (beépített peremkiosztás).');
}else if(knaufCeiling){
 checks.push('Knauf D112: szerelőprofil a faltól legfeljebb 100 mm; tartóprofil legfeljebb 150 mm; szélső függesztő legfeljebb '+hangerEdge+' mm.');
 checks.push('Választott terhelési osztály: legfeljebb '+(p.loadClass===15?'0,15':'0,30')+' kN/m². Függesztőtáv legfeljebb '+hangerLimit+' mm.');
}
if(manufacturerCeiling)warnings.push('A teljes mennyezetsúly, a kiválasztott függesztő beépítési tartománya és a födémrögzítés helyszíni ellenőrzése szükséges. A gyártói geometriának megfelelő kiosztás nem tűzvédelmi vagy teljes teherbírási igazolás.');
if(manufacturerWall)checks.push('Rigips: peremrögzítés legfeljebb 800 mm, saroktól legfeljebb 200 mm; oszlopok legfeljebb 600 mm, lapcsavarok legfeljebb 250 mm.');if(double){for(const y of main)for(const z of mountSpliceZones)if(Math.abs(y-z.at)<p.clearance-EPS)throw Error('Belső hiba: keresztezés és szerelőprofil-toldás.');}
if(double){const maxGap=Math.max(0,...main.slice(1).map((v,i)=>v-main[i]));if(maxGap>effectiveMainSpacing+EPS)throw Error('Belső hiba: tartóprofil-táv.');let minCross=Infinity,minJoint=Infinity,maxHanger=0;for(let i=0;i<main.length;i++){const row=hangerPoints.filter(h=>h.row===i+1).map(h=>h.x);if(row[0]>hangerEdge+EPS||L-row.at(-1)>hangerEdge+EPS)throw Error('Belső hiba: szélső függesztő.');for(let j=1;j<row.length;j++)maxHanger=Math.max(maxHanger,row[j]-row[j-1]);for(const x of row){for(const c of mount)minCross=Math.min(minCross,Math.abs(x-c));for(const jt of joints.filter(t=>t.type==='main'&&Math.abs(t.y-main[i])<EPS))minJoint=Math.min(minJoint,Math.abs(x-jt.x));}}if(maxHanger>effectiveHangerSpacing+EPS||minCross<p.clearance-EPS||minJoint<120-EPS)throw Error('Belső hiba: ütközési ellenőrzés.');checks.push('Keresztkötések és függesztők ellenőrizve: legalább '+Math.round(minCross)+' mm távolság.');checks.push('Legnagyobb függesztőtáv: '+Math.round(maxHanger)+' mm; tartóprofil-táv: '+Math.round(maxGap)+' mm.');if(Number.isFinite(minJoint))checks.push('Függesztő és tartóprofil-toldás: legalább '+Math.round(minJoint)+' mm.');}
else if(!partition){let maxGap=0;for(const h of hangerPoints){const prev=hangerPoints.filter(q=>q.row===h.row&&q.y<h.y).at(-1);if(prev)maxGap=Math.max(maxGap,h.y-prev.y);}checks.push('Kiosztás ellenőrizve; legnagyobb függesztő / konzoltáv: '+Math.round(maxGap)+' mm.');}else checks.push('Oszlopok toldás nélkül; legnagyobb oszloptáv: '+Math.round(Math.max(...mount.slice(1).map((x,i)=>x-mount[i])))+' mm.');
if(measuredBeams){notes.push('Gerendák ('+(beamDirection==='parallel'?'a felső tartó CD-vel párhuzamosak':'a felső tartó CD-re merőlegesek')+'), tengelyek a rajz '+(beamDirection==='parallel'?'felső':'bal')+' falától: '+beamCenters.map(n=>(n/10).toFixed(1)).join(' · ')+' cm. Szélesség: '+(p.beamWidth/10).toFixed(1)+' cm. A pontok a gerendák számolt oldalsíkjaihoz igazodnak; a tényleges rögzítést külön ellenőrizd.');checks.push('Fagerendához igazított pontok: '+hangerPoints.length+' db.');}
notes.push('Tartalék: '+p.waste+'%. A gyári szálak vágásai egy anyagcsoporton belül újrafelhasználhatók; a faváz kapcsolatait külön kell ellenőrizni.');
notes.push('A függesztőknél alkalmazott 10 cm-es fal melletti szerelési tartalék (70 cm alatti méretnél kisebb), a 20 cm-es előnyben részesített függesztőköz és a toldás körüli 12 cm szabad hely programos tervezési megfontolás, NEM gyártói minimum. A rögzítőelem valódi szükséges szél- és tengelytávolsága külön ellenőrizendő.');
if(manufacturerCeiling)notes.push('CD vágáshossz: helyiségméret mínusz 10 mm (végenként 5 mm szerelési hézag); UD 28 mm mélységnél legalább 20 mm felfekvés marad.');
if(knaufCeiling&&p.ceilingWeight>0)checks.push('Megadott teljes tömeg: '+p.ceilingWeight+' kg/m²; számított teher: '+(p.ceilingWeight*9.80665/1000).toFixed(3)+' kN/m², a választott osztály határán belül. Ez a megadott adatot ellenőrzi; a termékadatok helyességét nem igazolja.');
return{beamDirection,beamCenters,beamSites,effectiveEdgeFixSpacing,system,seamCheck,effectiveMainSpacing,effectiveHangerSpacing,hangerEdge,p,L,H,area,perimeter,sides,spacing,mount,main,frameLines,hangerPoints,crossings,joints,backings,allPanels,boardPlan,heightCheck,frameLength,hangerType,connection,rodLength,edgeFix,items,cutGroups,warnings,checks,notes,boardPieces,layoutComparison:null,layoutChoiceReason:null,layoutSkippedReason:autoSkipped};}
const api={defaults,calculate,beamInput,beamFaces,selectBeamSites,hangers,packCuts,packBoards,segments,validate,ceilingRules};root.DrywallEngine=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
