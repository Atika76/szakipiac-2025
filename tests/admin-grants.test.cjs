const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {effective,status,editable,adStatus,sources}=require('../360/admin-users.js');
const now=Date.parse('2026-12-12T12:00:00Z'),g=(plan,extra={})=>({plan,starts_at:'2026-12-01',expires_at:'2027-01-03',source:'legacy',...extra});
test('Highest active plan, not longest expiry; lower independent grant is preserved',()=>{
 const rows=[g('pro'),g('bundle',{expires_at:'2027-01-06',source:'gift'}),g('bundle',{expires_at:'2027-01-31',revoked_at:'2026-12-11'}),g('basic',{expires_at:'2028-01-01'})];
 assert.deepEqual(effective(rows,null,now),{plan:'bundle',expires_at:'2027-01-06'});
 assert.deepEqual(effective(rows.slice(0,1),null,now),{plan:'pro',expires_at:'2027-01-03'});
});
test('Expired and revoked grants are not effective, independent app not a package, pending is distinct',()=>{
 const rows=[g('bundle',{expires_at:'2026-12-11'}),g('pro',{revoked_at:'2026-12-11'}),g('bundle',{starts_at:'2027-01-01'}),g(null,{app_id:'gipszkarton'})];
 assert.deepEqual(effective(rows,null,now),{plan:'free',expires_at:null});
 assert.deepEqual(rows.map(x=>status(x,now)),['Lejárt','Visszavonva','Később indul','Aktív']);
});
test('Source is separate from real admin status, and paid records are read-only',()=>{
 assert.equal(sources.admin,'Adminisztrátor által biztosított csomag');assert.equal(sources.gift,'Ajándékcsomag');
 assert(editable(g('pro',{source:'gift'})));assert(!editable(g('pro',{source:'paypal'})));assert(!editable(g('pro',{revoked_at:'2026-12-01'})));assert.equal(adStatus(null,now),'Nincs külön hirdetési csomag');assert.equal(adStatus(g('pro'),now),'Aktív');
});
test('Unified tab and legacy route redirection; separate product-price tab remains',()=>{
 const s=fs.readFileSync('360/admin.js','utf8'),i=fs.readFileSync('index.html','utf8');
 assert(s.includes("['users','Felhasználók és jogosultságok']"));assert(!s.includes("['grants','Jogosultságok']"));assert(s.includes("if(tab==='grants')tab='users'"));assert(i.includes("location.replace('/admin360.html?tab=users')"));assert(s.includes("['products','Csomagok és árak']"));
});
