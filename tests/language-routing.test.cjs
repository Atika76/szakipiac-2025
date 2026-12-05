const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('About language switching retains the page on Netlify pretty URLs and original HTML URLs',()=>{
 for(const pathname of ['/rolunk','/rolunk/','/rolunk.html','/En/about','/En/about/','/En/about.html']){
  const links=[{lang:'hu'},{lang:'en'}],window={addEventListener(){}},document={documentElement:{lang:'hu'},querySelectorAll:s=>s==='.sp-site-language a'?links:[],getElementById(){return null},querySelector(){return null},readyState:'loading',addEventListener(){}};
  const context={window,document,location:{pathname,hash:''}};vm.createContext(context);
  const code=fs.readFileSync('360/shell.js','utf8');vm.runInContext(code.replace("window.addEventListener('hashchange',syncLanguageLinks);","window.addEventListener('hashchange',syncLanguageLinks);syncLanguageLinks();"),context);
  assert.equal(links[0].href,'/rolunk.html',pathname);assert.equal(links[1].href,'/En/about.html',pathname);
 }
});
