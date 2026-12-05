const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('360/about.js','utf8'),{window});const about=window.SP360_ABOUT;
test('A magyar és angol Rólunk ugyanazt a 12 tényleges szolgáltatást mutatja be',()=>{
 assert.equal(about.services.length,12);
 for(const lang of ['hu','en']){const html=about.render(lang);assert.equal([...html.matchAll(/data-service=/g)].length,12);for(const service of about.services){assert(html.includes(lang==='en'&&service[0]==='piacter'?'/En/index.html#home':service[2]));assert(fs.existsSync('360/icons/'+service[0]+'.svg'))}assert(html.includes('https://epitesi-naplo.eu/'));assert(html.includes('/fiokom.html'))}
 assert.match(about.render('hu'),/saját fiókját és kreditjeit/);assert.match(about.render('hu'),/regisztráció és előfizetés nélkül/);assert.match(about.render('en'),/without registration or a subscription/);
 assert.match(about.render('hu'),/jóváhagyásig nem vásárolhatók/);assert.match(about.render('en'),/unavailable until approved/);
});
test('A Rólunk nyilvános HTML-je JavaScript nélkül is teljes, saját SEO- és megosztási adatokkal',()=>{
 for(const lang of ['hu','en']){const data=about.seo[lang],html=fs.readFileSync(data.path.slice(1),'utf8').replace(/\r\n/g,'\n');assert(html.includes(about.render(lang)));assert(html.includes('<title>'+data.title+'</title>'));assert(html.includes('content="'+data.description+'"'));assert(html.includes('property="og:url" content="https://szakipiac-2025.hu'+data.path+'"'));assert(html.includes('hreflang="hu"'));assert(html.includes('hreflang="en"'));assert.match(html,/@type":"AboutPage/)}
});
test('A régi Rólunk útvonalak és a főoldalak az új platformbemutatót használják',()=>{
 assert.match(fs.readFileSync('index.html','utf8'),/SP360_ABOUT.render\('hu'\)/);assert.match(fs.readFileSync('En/index.html','utf8'),/SP360_ABOUT.render\('en'\)/);
 assert.match(fs.readFileSync('index.html','utf8'),/tervezők, kalkulátorok és ingyenes szakmai tudástár/);assert.match(fs.readFileSync('En/index.html','utf8'),/growing app centre and free professional library/);
});
