'use strict';
// ファイルを受けて作る画面の形（yorozu-plans DESIGN.md 4.2、Q-2576・D2194）: 面（1 行と主のボタン 1 つ）→ 選んだファイル → 見本 → 折りたたみの設定。選ぶ前は見本を出さない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

for (const [f, rel, choose, save] of [['index.html', './', 'ファイルを選ぶ', '保存する'], ['en/index.html', '../', 'Choose zip', 'Download']]) {
  test('v3 の枠（ファイルを受けて作る）: ' + f, () => {
    const html = read(f);
    const at = ['<header class="v3-head">', '<main class="v3-make is-empty"', '<h1>', 'id="result-card"', '<p class="tm">', 'id="result"', 'id="result-sub"', 'class="btn-primary no-print" id="go">' + choose + '<', 'class="v3-set"', 'id="kind"', 'id="drop"', 'id="files"', 'id="pick-dir"', 'v3-sample" id="sample"', 'id="preview"', 'class="v3-fold"', 'id="opt-out"', 'id="charts" hidden>', 'class="v3-rest"', '<footer class="v3-foot">'].map((s) => html.indexOf(s));
    assert.ok(at.every((n) => n > 0), at.join());
    assert.deepEqual(at, [...at].sort((a, b) => a - b));
    assert.equal(html.split('btn-primary').length - 1, 1);
    assert.match(html, /<section class="card v3-sample" id="sample"[^>]* hidden>/);
    assert.ok(html.includes('<b id="fixbar-do">' + save + '</b>'));
    assert.ok(html.indexOf(rel + 'skin-v3.css') > html.indexOf(rel + 'style.css'));
    assert.doesNotMatch(html, /app-header|app-main|app-footer/);
  });
}

let hasPw = true;
try { require.resolve('playwright'); } catch (e) { hasPw = false; }
/** 手元のサーバーで画面を開いて fn(page) を呼ぶ。画面の例外が 1 つも無い事も見る */
async function withPage(fn, { url = '/', width = 390, init } = {}) {
  const { chromium } = require('playwright'), http = require('node:http');
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch();
  try {
    const page = await (await b.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', timezoneId: 'Asia/Tokyo' })).newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.route(/^https:/, (r) => r.abort());
    if (init) await page.addInitScript(init);
    await page.goto('http://127.0.0.1:' + srv.address().port + url);
    await fn(page);
    assert.deepEqual(errs, []);
  } finally { await b.close(); srv.close(); }
}
const PW = { skip: hasPw ? false : 'playwright が無い', timeout: 60000 };
const waitFace = (page, big, btn) => page.waitForFunction(([x, y]) => document.getElementById('result').textContent === x && document.getElementById('go').textContent === y, [big, btn]);

test('本物の画面で、選ぶ → 1 行とボタンが替わる → 保存した物が 1 行と同じ', PW, () => withPage(async (page) => {
  const face = (big, btn) => waitFace(page, big, btn);
  const save = async (id) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(id)]); return [d.suggestedFilename(), fs.readFileSync(await d.path())]; };
  const choose = async (files) => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#go')]); await fc.setFiles(files); };
  const dir = path.join(ROOT, 'tests/fixtures/takeout/Takeout/Fitbit/Global Export Data');
  await face('日ごとの CSV に', 'ファイルを選ぶ');
  assert.equal(await page.isVisible('#sample'), false); assert.equal(await page.isVisible('#kind'), false); assert.equal(await page.isVisible('#pick-dir'), true);
  // 読めるものが無いファイル: ボタンは「ファイルを選ぶ」のまま
  await choose([{ name: 'memo.json', mimeType: 'application/json', buffer: Buffer.from('[]') }]);
  await face('0 日分', 'ファイルを選ぶ');
  await choose(fs.readdirSync(dir).map((f) => path.join(dir, f)));
  await page.waitForFunction(() => document.getElementById('go').textContent === '保存する');
  const days = parseInt(await page.textContent('#result'), 10);
  const lines = (buf) => buf.toString('utf8').trim().split('\r\n').length - 1;
  const [n1, f1] = await save('#go');
  assert.match(n1, /^fitbit-daily_.*\.csv$/); assert.equal(lines(f1), days);
  await page.click('#kind label:nth-child(2)');
  const [n2, f2] = await save('#go');
  assert.match(n2, /^fitbit-markdown_.*\.zip$/); assert.equal(f2.readUInt16LE(f2.length - 12), days);
  await page.click('#kind-ex');
  const ex = (await page.textContent('#result')).match(/^運動 (\d+) 回$/);
  const [n3, f3] = await save('#go');
  assert.match(n3, /^fitbit-exercise_.*\.csv$/); assert.equal(lines(f3), +ex[1]);
  // 記録の無い期間: 保存できない
  await page.click('#opt-out > summary'); await page.fill('#from', '2030-01-01'); await page.dispatchEvent('#from', 'change');
  await face('0 日分', '保存する'); assert.equal(await page.isDisabled('#go'), true); assert.equal(await page.isVisible('#kind-ex'), false);
}));

test('キーボードで「サンプルで試す」を押した後、フォーカスが主のボタンに在る', PW, () => withPage(async (page) => {
  await page.focus('#try-sample'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('go').textContent === '保存する');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'go');
}));

test('狭い幅で、直近 7 日と読んだファイルの表が枠からはみ出さない（日英・390 と 320）', PW, async () => {
  for (const url of ['/', '/en/']) for (const width of [390, 320]) await withPage(async (page) => {
    await page.click('#try-sample'); await page.waitForSelector('#preview tr');
    // 6 つの値がそろい、桁がいちばん多い日でも入る
    await page.evaluate(() => [...document.querySelectorAll('#preview tr')].slice(1).forEach((r) => ['12-28', '23,456', '10:45', '88', '58', '165.6'].forEach((t, i) => { r.children[i].textContent = t; })));
    for (const id of ['preview', 'detail-table']) {
      const [w, box] = await page.evaluate((x) => { const e = document.getElementById(x).parentNode; return [e.scrollWidth, e.clientWidth]; }, id);
      assert.ok(box > 0 && w <= box, [url, width, id, w, box].join());
    }
  }, { url, width });
});
