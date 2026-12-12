const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

for (const page of ['index.html', 'En/index.html']) {
  test(page + ' renders an external website for historical ads with a bare domain', () => {
    const html = fs.readFileSync(page, 'utf8');
    const source = html.match(/^([ \t]*)function adWebsiteHref\(value\) \{[\s\S]*?^\1\}$/m)[0];
    const fn = vm.runInNewContext('(' + source + ')', { URL });
    assert.equal(fn('www.szakipiac-2025.hu'), 'https://www.szakipiac-2025.hu/');
    assert.equal(fn('http://example.hu/munka'), 'http://example.hu/munka');
    assert.equal(fn('/nincs-weboldal'), '');
    assert.equal(fn('mailto:info@example.hu'), '');
    assert.match(html, /href="\$\{websiteHref\}"/);
  });
}
