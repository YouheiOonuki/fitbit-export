'use strict';
// v3 の皮の読み物の頁（yorozu-plans Q-2391、D2013・D2017・D2032）: 頭・main.v3-read・脚の枠、皮の css の順、色の面を使わない（data-field・.v3-out が無い）、矢印つきのリンクが無い
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const PAGES = ['guide.html', 'en/guide.html'];
for (const f of PAGES) {
  test(`v3 の枠（読み物）: ${f}`, () => {
    const html = read(f), rel = '../'.repeat(f.split('/').length - 1) || './', main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const css = ['style.css', 'skin-v3.css'].map((s) => html.indexOf(`<link rel="stylesheet" href="${rel}${s}">`));
    assert.ok(css[0] > 0 && css[1] > css[0], '皮は style.css の後');
    assert.match(html, /<header class="v3-head">\s*<a class="v3-logo"/);
    assert.match(main, /^<main class="v3-read">\s*<h1\b/);
    assert.match(html, /<footer class="v3-foot">/);
    assert.doesNotMatch(html, /app-header|app-main|app-footer|data-field|v3-out/);
    assert.doesNotMatch(main, /<a[^>]*>\s*[▶→]/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    if (!/<html lang="en"/.test(html)) {
      assert.match(html, /<div class="yt-search" role="search" data-base="\/" data-lazy>/);
      assert.ok(html.includes(`<script src="${rel}screen-v3.js"></script>`), '探す窓の script');
    }
    if (/<html lang="en"/.test(html)) return;
    // 目次の 1 行は、ページの中の節へのリンク
    const toc = (main.match(/<p class="subtitle">([\s\S]*?)<\/p>/) || [])[1];
    if (toc && toc.includes('<a')) {
      const ids = [...toc.matchAll(/<a href="#([^"]+)">/g)].map((m) => m[1]);
      assert.ok(ids.length > 0, '目次のリンク');
      for (const id of ids) assert.ok(main.includes(` id="${id}"`), `目次の先 #${id}`);
    }
    // 額と単位が別の行に折れない: 表の額は、折らない印（.v3-nb）か、折らない表・列（.num・.fit）の中
    for (const [t] of main.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
      if (/^<table[^>]*class="[^"]*\b(num|fit|prefs)\b/.test(t)) continue;
      const bare = t.replace(/<span class="v3-nb">(?:<span[^>]*>[^<]*<\/span>)?[^<]*<\/span>/g, '').replace(/<a\b[\s\S]*?<\/a>/g, '').replace(/<[^>]+>/g, '');
      assert.deepEqual(bare.match(/\d[\d,.]*\s?(?:[万億千]\s?)?円/g), null, '折れる額');
    }
  });
}
