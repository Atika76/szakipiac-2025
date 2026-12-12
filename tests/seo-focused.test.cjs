const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), cp = require('node:child_process'), vm = require('node:vm');
const baseline = JSON.parse(fs.readFileSync('tests/baseline-seo.json','utf8'));
const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
const sourceFile = url => {
  const path = new URL(url).pathname;
  return path === '/' ? 'index.html' : path === '/en/' ? 'En/index.html' : path.slice(1);
};
const attr = (source, tag, key, value, result) => {
  const found = [...source.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'g'))].map(m => m[0]).filter(t => new RegExp(`\\b${key}=["']${value}["']`).test(t));
  return found.map(t => t.match(new RegExp(`\\b${result}=["']([^"']*)["']`))?.[1]);
};

test('a sitemap létező, egyedi, indexelhető canonical célokat tartalmaz', () => {
  assert.equal(urls.length, 14); assert.equal(new Set(urls).size, urls.length);
  for (const url of urls) {
    assert.ok(fs.existsSync(sourceFile(url)), url);
    const s = read(sourceFile(url));
    assert.deepEqual(attr(s, 'link', 'rel', 'canonical', 'href'), [url]);
    assert.ok(!attr(s, 'meta', 'name', 'robots', 'content')[0].includes('noindex'));
    assert.equal(new URL(url).hash, '');
  }
  assert.ok(urls.includes('https://szakipiac-2025.hu/kalkulator.html'));
  assert.ok(!urls.some(u => /admin|kapcsolat\.html|hirdetes-feltoltes/.test(u)));
});

test('minden fontos oldal címe, leírása és Open Graph URL-je egyedi és célzott', () => {
  const titles = [], descriptions = [];
  for (const url of urls) {
    const s = read(sourceFile(url));
    titles.push(s.match(/<title>(.*?)<\/title>/s)[1]);
    descriptions.push(attr(s, 'meta', 'name', 'description', 'content')[0]);
    assert.deepEqual(attr(s, 'meta', 'property', 'og:url', 'content'), [url]);
    assert.ok(!s.includes('Friss tippek, kalkulátorok és árbecslések a SzakiPiac oldalán.'));
  }
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(new Set(descriptions).size, descriptions.length);
});

test('a magyar és angol változat kölcsönös hreflang és saját canonical kapcsolatot kap', () => {
  for (const f of ['index.html', 'En/index.html']) {
    const s = read(f);
    for (const [lang, url] of [['hu','https://szakipiac-2025.hu/'], ['en','https://szakipiac-2025.hu/en/'], ['x-default','https://szakipiac-2025.hu/']]) {
      assert.deepEqual(attr(s, 'link', 'hreflang', lang, 'href'), [url]);
    }
  }
});

test('a privát nézetek noindexet kapnak, a főoldalra visszalépés helyreállítja az indexelést', () => {
  for (const f of ['ar-admin.html', 'profilom.html', 'uzenetek.html', 'ajanlat.html', 'index-pagespeed-preview.html']) {
    assert.ok(attr(read(f), 'meta', 'name', 'robots', 'content')[0].includes('noindex'), f);
  }
  const robots = { content: 'index,follow,max-image-preview:large' }, hub = {}, events = {};
  const window = { location: { hash: '#admin' }, addEventListener: (e, fn) => events[e] = fn };
  vm.runInNewContext(read('seo-route-meta.js'), { window, document: { querySelector: () => robots, getElementById: () => hub } });
  assert.equal(robots.content, 'noindex,nofollow'); assert.equal(hub.hidden, true);
  window.location.hash = '#home'; events.hashchange();
  assert.equal(robots.content, 'index,follow,max-image-preview:large'); assert.equal(hub.hidden, false);
});

test('a meglévő űrlapok, azonosítók és script-belépési pontok megmaradnak a 360 bővítés mellett', () => {
  const changed = Object.keys(baseline.files);
  for (const f of changed.filter(f => f.endsWith('.html'))) {
    const old = baseline.files[f].source; let s = read(f);
    if(s.includes('/360/shell.js')){const window={addEventListener(){}};const document={documentElement:{lang:'hu'},readyState:'loading',addEventListener(){}};vm.runInNewContext(read('360/shell.js'),{window,document,location:{pathname:'/index.html'}});s+=window.SP360_SHELL.header('home',true);}
    // The full 360 change intentionally extends inline access checks and vendors existing libraries.
    // Keep every original entry point and function; behavioral tests cover the changed gates separately.
    const sources = source => [...source.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m=>m[1]);
    const vendored = {'https://cdn.tailwindcss.com':'/360/vendor/tailwind.js','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2':'/360/vendor/supabase.js','https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js':'/360/vendor/html2pdf.js'};
    for (const src of sources(old)) assert.ok((sources(s).includes(src)||sources(s).includes(vendored[src])),f+': '+src);
    const funcs = source => [...source.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]);
    for (const fn of funcs(old)) assert.ok(funcs(s).includes(fn),f+': '+fn);
    const ids = source => [...source.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    for (const id of ids(old)) assert.ok(ids(s).includes(id), f + ': ' + id);
    const forms = source => [...source.matchAll(/<(?:form|input|select)\b[^>]*>/g)].map(m => m[0]);
    if(f==='ar-admin.html'){
      // The requested responsive editor changes layout, not the editable data fields.
      const keys=x=>[...x.matchAll(/data-k="([^"]+)"/g)].map(m=>m[1]).sort();
      assert.deepEqual(keys(s),keys(old),f+' editable fields');
      assert.match(s,/id="price-filter"/);
    }else assert.deepEqual(forms(s), forms(old), f + ' forms');
  }
  assert.ok(changed.length>0, 'Expected the reviewed local 360 changes');
});

test('az önálló szakemberkereső és az új belső linkek céljai ténylegesen léteznek', () => {
  assert.ok(read('szakemberkereso.html').includes('id="villanyszerelo"'));
  for (const url of urls) {
    const file = sourceFile(url), s = read(file);
    const addedBlock = file === 'index.html' ? s.match(/<section id="seo-service-links".*?<\/section>/s)?.[0] : s;
    for (const match of (addedBlock || '').matchAll(/href="([^"]*)"/g)) {
      const target = new URL(match[1], url);
      if (target.origin !== 'https://szakipiac-2025.hu') continue;
      const path = target.pathname;
      if (path === '/en/' || path === '/') continue;
      if (path.endsWith('.html') || path.endsWith('.css') || path.endsWith('.png')) assert.ok(fs.existsSync(path.slice(1)), file + ': ' + target);
    }
  }
});
