const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
test('Arculati frissítés: a backend, fizetés, jogok, e-mail, munkafigyelő, számítási motorok és könyvtartalom byte szerint változatlan',()=>{
 const baseline=JSON.parse(fs.readFileSync('tests/ui-preservation-baseline.json','utf8'));
 assert(baseline.length>70);
 for(const row of baseline){const bytes=fs.readFileSync(row.file),hash=data=>crypto.createHash('sha256').update(data).digest('hex');assert(hash(bytes)===row.sha256||row.sha256_lf&&hash(Buffer.from(bytes.toString('utf8').replace(/\r\n/g,'\n'),'utf8'))===row.sha256_lf,row.file)}
});
test('A közös fejléc a beépített alkalmazások index.html oldalairól is a SzakiPiac főoldalára vezet',()=>{
 const vm=require('node:vm');
 for(const pathname of ['/gipszkarton/index.html','/burkolat/index.html','/ajanlat/index.html','/energia/index.html','/tudastar/index.html','/index-pagespeed-preview.html']){
  const window={addEventListener(){}},document={documentElement:{lang:'hu'},readyState:'loading',addEventListener(){}};
  vm.runInNewContext(fs.readFileSync('360/shell.js','utf8'),{window,document,location:{pathname}});
  const header=window.SP360_SHELL.header('apps');assert.match(header,/href="\/index.html#home"/,pathname);assert.doesNotMatch(header,/href="#home"/,pathname);
 }
});
