const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('kalkulator.html','utf8'),source=fs.readFileSync('arakalkulator-pro.js','utf8');
async function load(session,admin,visible=false){
 const nodes={pricesUpdated:{textContent:''},priceAdminLink:{classList:{toggle(name,hidden){assert.equal(name,'hidden');visible=!hidden}}}};let calls=0;
 const q={select(){return q},eq(){return q},order(){return q},then(resolve,reject){return Promise.resolve({data:[{id:'one',frissitve:'2026-12-05'}],error:null}).then(resolve,reject)}};
 const c={window:{},document:{getElementById:id=>nodes[id]},catalog:[],supa:{from:t=>{assert.equal(t,'epitoipari_arak');return q},auth:{getSession:async()=>({data:{session}})},rpc:async name=>{assert.equal(name,'sp360_admin');calls++;return {data:admin,error:null}}}};
 vm.createContext(c);vm.runInContext(html.slice(html.indexOf('let adminUserId ='),html.indexOf('/* =========================',html.indexOf('let adminUserId ='))),c);
 vm.runInContext(html.slice(html.indexOf('async function refreshSession()'),html.indexOf('\n}',html.indexOf('async function refreshSession()'))+2),c);
 vm.runInContext(source.slice(source.indexOf('async function loadCatalog()'),source.indexOf('const oldRenderItems')),c);
 await c.loadCatalog();return {visible,calls,updated:nodes.pricesUpdated.textContent};
}
test('live catalog with anonymous visitor loads without the removed ADMIN_EMAIL global',async()=>{const r=await load(null,false);assert.equal(r.visible,false);assert.equal(r.calls,0);assert.match(r.updated,/1 aktív tétel/)});
test('server role keeps the price admin link available after login email changes',async()=>{const r=await load({user:{id:'owner-uuid',email:'changed@example.test'}},true);assert.equal(r.visible,true);assert.equal(r.calls,1)});
test('a matching legacy email does not grant price administration without the server role',async()=>{const r=await load({user:{id:'member-uuid',email:'atika.76@windowslive.com'}},false,true);assert.equal(r.visible,false);assert.equal(r.calls,1)});
