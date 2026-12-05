'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {build}=require('../scripts/netlify-build.cjs');
const work=path.resolve(process.env.SP360_TEST_OUTPUT||path.join(__dirname,'local-results'));
fs.mkdirSync(work,{recursive:true});
function fixture(){
 const root=fs.mkdtempSync(path.join(work,'netlify-build-test-'));
 fs.mkdirSync(path.join(root,'scripts'));
 fs.writeFileSync(path.join(root,'scripts/build-360.cjs'),"const fs=require('node:fs'),path=require('node:path');const out=process.argv[2];if(fs.existsSync(out))throw Error('Fresh directory required');fs.mkdirSync(out);fs.writeFileSync(path.join(out,'index.html'),'new');");
 return root;
}
test('Netlify rebuild publishes fresh output and preserves the previous build',()=>{
 const root=fixture();build(root);fs.writeFileSync(path.join(root,'dist/stale.js'),'old');
 const before=new Set(fs.readdirSync(path.dirname(root)));build(root);
 assert.deepEqual(fs.readdirSync(path.join(root,'dist')),['index.html']);
 const staging=fs.readdirSync(path.dirname(root)).find(x=>x.startsWith('.sp360-netlify-')&&!before.has(x));
 assert.equal(fs.readFileSync(path.join(path.dirname(root),staging,'previous-public/stale.js'),'utf8'),'old');
});
test('Failed fresh build leaves the published directory unchanged',()=>{
 const root=fixture();fs.mkdirSync(path.join(root,'dist'));fs.writeFileSync(path.join(root,'dist/index.html'),'working');
 fs.writeFileSync(path.join(root,'scripts/build-360.cjs'),"process.exit(1)");
 assert.throws(()=>build(root));assert.equal(fs.readFileSync(path.join(root,'dist/index.html'),'utf8'),'working');
});
