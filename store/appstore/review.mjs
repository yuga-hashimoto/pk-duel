// One page to read the whole listing before it goes to Apple: every locale's text and pictures.
//   node store/appstore/review.mjs <composed pictures> <outdir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { description, LISTING, purchases } from './listing.mjs'
import { DEVICE_NAMES, SCENES } from './scenes.mjs'

const [pictures, out] = process.argv.slice(2)
mkdirSync(`${out}/sheets`, { recursive: true })

/** One strip per locale: the six iPhone pictures over the six iPad ones. */
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
const data = (path) => `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`
for (const [locale, t] of Object.entries(LISTING)) {
  if (t.copyOf) continue
  const rows = DEVICE_NAMES.map((d) => `<div>${SCENES.map((_, i) => `<img src="${data(`${pictures}/${locale}/${d}-${i + 1}.jpg`)}">`).join('')}</div>`).join('')
  await page.setContent(`<style>body{margin:0;background:#fff;width:1500px}div{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;padding:4px 8px;align-items:start}img{width:100%;display:block}</style>${rows}`)
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
  await page.screenshot({ path: `${out}/sheets/${locale}.jpg`, type: 'jpeg', quality: 78, fullPage: true })
}
await browser.close()

const names = new Intl.DisplayNames(['ja'], { type: 'language' })
const locales = Object.entries(LISTING).map(([locale, t]) => ({
  locale, label: names.of(locale === 'no' ? 'nb' : locale), sheet: `sheets/${t.copyOf ?? locale}.jpg`,
  name: t.name, subtitle: t.subtitle, keywords: t.keywords, promo: t.promo, description: description(t),
  purchases: Object.entries(purchases(t)).map(([id, p]) => [id, p.name, p.description]), captions: t.captions,
}))
writeFileSync(`${out}/listing.json`, JSON.stringify(locales, null, 1))
writeFileSync(`${out}/index.html`, `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ピケスタ App Store 掲載案</title>
<meta name="claude:search" content="App Store の掲載文とスクリーンショットの確認ページ。言語を選ぶと、名前、サブタイトル、キーワード、説明、アプリ内商品の文言と画像が表示される。">
<style>
  :root{--bg:#fff;--fg:#1a2030;--muted:#667;--line:#dde1ea;--box:#f5f7fb}
  @media(prefers-color-scheme:dark){:root{--bg:#0b0f19;--fg:#e8ecf4;--muted:#9aa3b8;--line:#263049;--box:#121a2b}}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.7 system-ui,sans-serif}
  main{max-width:1180px;margin:0 auto;padding:20px 16px 64px}
  h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 8px}
  select{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid var(--line);background:var(--box);color:var(--fg);max-width:100%}
  img{max-width:100%;border:1px solid var(--line);border-radius:8px}
  .field{background:var(--box);border-radius:8px;padding:10px 14px;margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}
  .k{color:var(--muted);font-size:12px;display:block}
  .scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
  a{color:inherit}
</style></head><body><main>
<h1>ピケスタ App Store 掲載案</h1>
<p class="k">${locales.length}ロケール。画像は上段が iPhone 6.9インチ、下段が iPad 13インチ。まだ App Store Connect には反映していません。</p>
<p><label>言語 <select id="pick"></select></label></p>
<div id="one"></div>
<h2>全言語の名前とサブタイトル</h2>
<div class="scroll"><table id="all"><tr><th>言語</th><th>名前</th><th>サブタイトル</th></tr></table></div>
</main>
<script type="module">
const list = await (await fetch('listing.json')).json()
const pick = document.getElementById('pick'), one = document.getElementById('one'), table = document.getElementById('all')
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e }
const field = (label, value) => { const d = el('div', undefined, 'field'); const k = el('span', label, 'k'); const v = el('span', value); v.dir = 'auto'; d.append(k, v); return d }
function show(code) {
  const t = list.find((x) => x.locale === code) ?? list[0]
  pick.value = t.locale
  const img = el('img'); img.src = t.sheet; img.alt = t.label + ' のスクリーンショット'
  one.replaceChildren(img,
    field('名前（' + [...t.name].length + '/30）', t.name), field('サブタイトル（' + [...t.subtitle].length + '/30）', t.subtitle),
    field('キーワード（' + [...t.keywords].length + '/100）', t.keywords), field('宣伝文（' + [...t.promo].length + '/170）', t.promo),
    field('説明（' + [...t.description].length + '/4000）', t.description), field('アプリ内商品', t.purchases.map((p) => p[1] + ' — ' + p[2]).join('\\n')))
}
for (const t of list) {
  const o = el('option', t.label + '（' + t.locale + '）'); o.value = t.locale; pick.append(o)
  const row = el('tr'); const a = el('a', t.label); a.href = '#' + t.locale; const td = el('td'); td.append(a)
  const n = el('td', t.name), s = el('td', t.subtitle); n.dir = s.dir = 'auto'; row.append(td, n, s); table.append(row)
}
pick.addEventListener('change', () => { location.hash = pick.value })
addEventListener('hashchange', () => { show(location.hash.slice(1)); scrollTo(0, 0) })
show(location.hash.slice(1) || 'ja')
</script></body></html>
`)
console.log('review page in', out, locales.length, 'locales')
