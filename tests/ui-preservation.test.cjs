const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
test('A védett tartalom változatlan a dokumentált élesítési kompatibilitási javításokon kívül',()=>{
 const baseline=JSON.parse(fs.readFileSync('tests/ui-preservation-baseline.json','utf8'));
 const followup=JSON.parse(fs.readFileSync('tests/admin-notification-preservation.json','utf8'));
 const pricing=JSON.parse(fs.readFileSync('tests/pricing-preservation.json','utf8'));
 const usability=JSON.parse(fs.readFileSync('tests/usability-preservation.json','utf8'));
 assert(baseline.length>70);
 for(const row of baseline){
  // Supabase's CLI rejected digit-leading function names at first production deployment.
  // Keep the accepted baseline intact and normalize ONLY this required route rename.
  const file=row.file.replace('supabase/functions/360-dispatch/','supabase/functions/sp360-dispatch/').replace('supabase/functions/360-notifications/','supabase/functions/sp360-notifications/');
  const raw=fs.readFileSync(file);let text=raw.toString('utf8');
  // Only the old price-admin link changed to the shared server-role helper.
  // The baseline still protects every calculation statement byte for byte.
  if(row.file==='arakalkulator-pro.js')text=text.replace('document.getElementById("priceAdminLink")?.classList.toggle("hidden", !isAdminSession(session));','if ((session?.user?.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase()) document.getElementById("priceAdminLink")?.classList.remove("hidden");');
  // The actual supabase-js browser preflight also sends x-client-info. Normalize
  // only that exact header addition in these two notification endpoints; their
  // authentication, processing and all protected calculation code stay checked.
  if(['supabase/functions/360-dispatch/index.ts','supabase/functions/360-notifications/index.ts'].includes(row.file))text=text.replace('"authorization,apikey,content-type,x-client-info"','"authorization,apikey,content-type"');
  const bytes=text===raw.toString('utf8')&&!text.includes('sp360-notifications')&&!text.includes('sp360-dispatch')?raw:Buffer.from(text.replaceAll('sp360-notifications','360-notifications').replaceAll('sp360-dispatch','360-dispatch'),'utf8');
  const hash=data=>crypto.createHash('sha256').update(data).digest('hex');const approved=usability[row.file]||pricing[row.file]||followup[row.file];assert(hash(bytes)===row.sha256||row.sha256_lf&&hash(Buffer.from(bytes.toString('utf8').replace(/\r\n/g,'\n'),'utf8'))===row.sha256_lf||approved&&hash(Buffer.from(raw.toString('utf8').replace(/\r\n/g,'\n'),'utf8'))===approved.sha256_lf,row.file)
 }
});
test('A közös fejléc a beépített alkalmazások index.html oldalairól is a SzakiPiac főoldalára vezet',()=>{
 const vm=require('node:vm');
 for(const pathname of ['/gipszkarton/index.html','/burkolat/index.html','/ajanlat/index.html','/energia/index.html','/tudastar/index.html','/index-pagespeed-preview.html']){
  const window={addEventListener(){}},document={documentElement:{lang:'hu'},readyState:'loading',addEventListener(){}};
  vm.runInNewContext(fs.readFileSync('360/shell.js','utf8'),{window,document,location:{pathname}});
  const header=window.SP360_SHELL.header('apps');assert.match(header,/href="\/index.html#home"/,pathname);assert.doesNotMatch(header,/href="#home"/,pathname);
 }
});
