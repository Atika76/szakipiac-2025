/* Discrete board-end paths on actual profile axes, with 400 mm joint stagger. */
(function(root){
'use strict';
const EPS=.001;
function path(D,stock,support,blocked,minPiece=150){
  const nodes=[0,...support.filter(x=>x>EPS&&x<D-EPS&&blocked.every(y=>Math.abs(x-y)>=400-EPS)),D];
  const fullSheets=new Array(nodes.length).fill(-Infinity),counts=new Array(nodes.length).fill(Infinity),startsFull=new Array(nodes.length).fill(false),next=new Array(nodes.length).fill(-1);
  fullSheets[nodes.length-1]=0;counts[nodes.length-1]=0;
  for(let i=nodes.length-2;i>=0;i--){
    for(let j=i+1;j<nodes.length;j++){
      const size=nodes[j]-nodes[i];if(size>stock+EPS)break;
      if(size<Math.min(minPiece,D)-EPS||!Number.isFinite(fullSheets[j]))continue;
      const whole=Math.abs(size-stock)<EPS,full=fullSheets[j]+(whole?1:0),n=counts[j]+1;
      if(full>fullSheets[i]||(full===fullSheets[i]&&n<counts[i])||(full===fullSheets[i]&&n===counts[i]&&whole&&!startsFull[i])){fullSheets[i]=full;counts[i]=n;startsFull[i]=whole;next[i]=j;}
    }
  }
  if(!Number.isFinite(counts[0]))return null;
  const points=[];for(let i=next[0];i!==nodes.length-1;i=next[i])points.push(nodes[i]);return points;
}
function patterns(D,stock,support,layers){
  if(D<=stock+EPS)return Array.from({length:layers*2},()=>[]);
  const sets=[];
  for(let i=0;i<layers*2;i++){
    // Different rows within a layer, and every overlapping row in another layer,
    // use disjoint seam sets. 150 mm is only a preference, never a factory limit.
    const blocked=sets.flat();
    const candidates=[path(D,stock,support,blocked),path(D,stock,support,blocked,1)].filter(Boolean);
    candidates.sort((a,b)=>{
      const score=plan=>{const edges=[0,...plan,D],sizes=edges.slice(1).map((x,j)=>x-edges[j]);return{full:sizes.filter(n=>Math.abs(n-stock)<EPS).length,count:sizes.length,min:Math.min(...sizes)};};
      const x=score(a),y=score(b);return y.full-x.full||x.count-y.count||y.min-x.min;
    });
    const plan=candidates[0]||null;
    if(!plan)throw Error('A megadott lapmérettel és profilkiosztással nem készíthető legalább 40 cm-rel eltolt lapillesztés. Válassz hosszabb lapot vagy sűrűbb szerelőprofiltávot.');
    sets.push(plan);
  }
  return sets;
}
function candidates(D,stock,support,minPiece=400,limit=192){
  const nodes=[0,...support.filter(x=>x>EPS&&x<D-EPS),D],out=[];
  function visit(start,path){
    if(out.length>=limit)return;
    if(start===D){out.push(path.slice(1,-1));return;}
    for(let i=1;i<nodes.length;i++){
      const next=nodes[i],size=next-start;
      if(next<=start+EPS)continue;
      if(size>stock+EPS)break;
      if(size<minPiece-EPS)continue;
      visit(next,[...path,next]);
      if(out.length>=limit)return;
    }
  }
  visit(0,[0]);
  return out;
}
function verify(panels,L,H){
  const vertical=panels.filter(p=>p.x+p.w<L-EPS).map(p=>({x:p.x+p.w,y1:p.y,y2:p.y+p.h,layer:p.layer}));
  const horizontal=panels.filter(p=>p.y+p.h<H-EPS).map(p=>({y:p.y+p.h,x1:p.x,x2:p.x+p.w,layer:p.layer}));
  let min=Infinity;
  for(let i=0;i<vertical.length;i++)for(let j=i+1;j<vertical.length;j++){
    const a=vertical[i],b=vertical[j];
    const compare=a.layer===b.layer?(Math.abs(a.y2-b.y1)<EPS||Math.abs(b.y2-a.y1)<EPS):Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1)>EPS;
    if(compare)min=Math.min(min,Math.abs(a.x-b.x));
  }
  for(const a of horizontal)for(const b of horizontal)if(a.layer!==b.layer&&Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1)>EPS)min=Math.min(min,Math.abs(a.y-b.y));
  if(min<400-EPS)throw Error('Belső ellenőrzés: a végleges lapillesztések eltolása kisebb 40 cm-nél. Kiosztás nem adható ki.');
  return{minimum:Number.isFinite(min)?min:null,required:400};
}
const api={patterns,candidates,verify};
if(typeof module==='object'&&module.exports)module.exports=api;else root.DrywallSeamLayout=api;
})(typeof window!=='undefined'?window:globalThis);
