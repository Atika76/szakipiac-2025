const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function page() {
  const elements = new Map();
  function find(sel) {
    if (!elements.has(sel)) elements.set(sel, {
      value: '', isConnected: true, querySelector: find, querySelectorAll: () => [],
      addEventListener(event, fn) { this[event] = fn; }
    });
    return elements.get(sel);
  }
  return {find, document:{getElementById:id=>find('#'+id),querySelector:find,readyState:'loading',addEventListener(){}}};
}

async function dashboard(plan, legacy = plan) {
  const {find,document}=page(), buttons={}, orders=[], messages=[];
  const access={plan};
  const client={
    auth:{getSession:async()=>({data:{session:{user:{id:'local'}}}})},
    rpc:async n=>n==='sp360_access' ? access.plan ? {data:access} : {error:true} : {data:false},
    functions:{invoke:async(n,{body})=>{
      if(body.action==='status')return {data:{configured:true}};
      orders.push(body.product_code);return {data:{order_id:'local'}};
    }},
    from(table){
      const response={data:table==='szakipiac_360_entitlements'?{plan:legacy}:[],count:0};
      return {select(){return this},eq(){return this},order(){return this},limit(){return response},
        maybeSingle:async()=>response,then:fn=>fn(response)};
    }
  };
  const window={SP360_PRICING:{refresh(){},load:async()=>['plan_360_basic_30d','plan_360_pro_30d','plan_bundle_30d'].map(code=>({code,active:true}))},
    SP360_CHECKOUT:{request:()=> 'synthetic'},paypal:{Buttons:opts=>({render:sel=>buttons[sel]=opts})}};
  vm.runInNewContext(fs.readFileSync('szakipiac-360-tools.js','utf8'),{window,document});
  await window.SzakiPiac360Tools.render(find('root'),{client,session:{user:{id:'local'}},showToast:s=>messages.push(s)});
  return {buttons,orders,access,messages,find};
}
for(const [plan,allowed] of [['free',['basic','pro','bundle']],['basic',['pro','bundle']],['pro',['bundle']],['bundle',[]],['admin',[]],[null,[]]]){
  test('360 checkout options for '+(plan||'unverified access'),async()=>{
    const r=await dashboard(plan);
    assert.deepEqual(Object.keys(r.buttons),allowed.map(p=>'#sp360-'+p+'-buttons'));
    if(plan==='bundle')assert.match(r.find('#sp360-bundle-buttons').textContent,/aktív/);
    if(allowed.length)assert.equal(await Object.values(r.buttons)[0].createOrder(),'local');
  });
}
test('An active grant blocks duplicate purchase even without the old entitlement',async()=>{
  assert.deepEqual((await dashboard('bundle','free')).buttons,{});
});
test('Access gained after loading prevents an order before payment',async()=>{
  const r=await dashboard('free');r.access.plan='bundle';
  await assert.rejects(r.buttons['#sp360-bundle-buttons'].createOrder(),/aktív/);
  assert.deepEqual(r.orders,[]);
});

async function device(owner,accept=true,denied=false){
  const {document,find}=page(), user='new', actions=[];
  const db=new Map(owner?[['old',{user_id:owner,id:'one',aktiv:true,szakmak:['old-filter']}]]:[]);
  const sub=endpoint=>({endpoint,toJSON:()=>({endpoint,keys:{auth:'fake',p256dh:'fake'}}),
    unsubscribe:async()=>{actions.push('unsubscribe');return true}});
  const reg={pushManager:{getSubscription:async()=>sub('old'),subscribe:async()=>sub('fresh')}};
  const client={auth:{getSession:async()=>({data:{session:{user:{id:user}}}})},from(table){
    if(table==='munkafigyelo_nyilvanos')return {select(){return this},order(){return this},limit:()=>({data:[]})};
    assert.equal(table,'munkafigyelo_push_feliratkozasok');
    const filters={};let change;
    return {select(){return this},eq(k,v){filters[k]=v;return this},
      update(p){change=p;return this},
      single(){return this.maybeSingle()},
      maybeSingle(){
        assert.equal(filters.user_id,user);
        const row=db.get(filters.endpoint);
        if(row?.user_id!==filters.user_id)return {data:null};
        if(change)Object.assign(row,change);
        return {data:row};
      },
      insert(p){
        if(denied)return {error:{code:'42501',message:'new row violates row-level security policy'}};
        if(db.has(p.endpoint))return {error:{code:'23505'}};
        db.set(p.endpoint,p);return {error:null};
      }
    };
  }};
  const scope={document,window:{PushManager:true},navigator:{serviceWorker:{register:async()=>reg,getRegistration:async()=>reg}},
    localStorage:{getItem:()=>null},Notification:{requestPermission:async()=>'granted'},atob,
    confirm:()=>{actions.push('confirm');return accept},MutationObserver:class{observe(){}}};
  vm.runInNewContext(fs.readFileSync('munkafigyelo.js','utf8').replace('export function createMunkafigyelo','function createMunkafigyelo'),scope);
  await scope.createMunkafigyelo({client}).showPage();
  return {db,actions,find,click:action=>find('[data-'+action+'-push]').click(),status:()=>find('[data-push-status]').textContent};
}
test('Existing own device can update its filters',async()=>{
  const r=await device('new');r.find('[data-push-megye]').value='Pest';await r.click('enable');
  assert.equal(r.db.get('old').megyek[0],'Pest');assert.deepEqual(r.actions,[]);assert.match(r.status(),/bekapcsolva/);
});
test('Switching account requires consent and creates a separate endpoint',async()=>{
  const r=await device('previous');assert.equal(r.find('[data-push-szakma]').value,'');await r.click('enable');
  assert.deepEqual(r.actions,['confirm','unsubscribe']);assert.equal(r.db.get('old').user_id,'previous');
  assert.equal(r.db.get('fresh').user_id,'new');assert.match(r.status(),/bekapcsolva/);
});
test('Refusing a switch and disabling from another account leave the other device intact',async()=>{
  const r=await device('previous',false);await r.click('enable');await r.click('disable');
  assert.deepEqual(r.actions,['confirm']);assert.equal(r.db.size,1);assert.equal(r.db.get('old').aktiv,true);
});
test('Genuine permission failure never unsubscribes or prints SQL',async()=>{
  const r=await device(null,true,true);await r.click('enable');assert.match(r.status(),/nem jogosult/);
  assert.doesNotMatch(r.status(),/row-level|bekapcsolva/);assert.deepEqual(r.actions,[]);assert.equal(r.db.size,0);
});
