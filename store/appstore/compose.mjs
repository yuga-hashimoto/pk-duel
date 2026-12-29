// The store pictures: a short headline over a screen of the game, the same colours and type in every language.
//   node store/appstore/compose.mjs <captures> <outdir> [locales…]
// Writes <outdir>/<locale>/<iphone|ipad>-<1…6>.jpg at Apple's sizes (6.9" iPhone and 13" iPad), without transparency.
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { LISTING } from './listing.mjs'
import { appLang, DEVICE_NAMES, SCENES } from './scenes.mjs'

/** Width, height, the screen's width and its top edge. */
const CANVAS = { iphone: { w: 1320, h: 2868, screen: 1096, top: 488, font: 132 }, ipad: { w: 2064, h: 2752, screen: 1650, top: 492, font: 150 } }
const RTL = ['ar', 'he']
/** Faces whose heaviest cut is not heavy enough next to the others. */
const THIN = ['zh-Hans', 'zh-Hant', 'th']
// System faces, so that every script has its own heavy cut.
const FONTS = {
  ja: "'Hiragino Sans'", 'zh-Hans': "'PingFang SC'", 'zh-Hant': "'PingFang TC'", ko: "'Apple SD Gothic Neo'", th: "'Thonburi'",
  hi: "'Kohinoor Devanagari'", bn: "'Kohinoor Bangla'", ar: 'system-ui', he: 'system-ui',
}

const [captures, out, ...only] = process.argv.slice(2)
const escape = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const data = (path) => `data:image/png;base64,${readFileSync(path).toString('base64')}`

const browser = await chromium.launch({ channel: 'chrome' })
const locales = only.length ? only : Object.keys(LISTING).filter((l) => !LISTING[l].copyOf)

for (const locale of locales) {
  const t = LISTING[locale], lang = appLang(t.ui)
  mkdirSync(`${out}/${locale}`, { recursive: true })
  for (const device of DEVICE_NAMES) {
    const c = CANVAS[device], page = await browser.newPage({ viewport: { width: c.w, height: c.h }, locale: t.ui })
    for (const [i, scene] of SCENES.entries()) {
      const [first, second] = t.captions[i]
      const screen = data(`${captures}/${lang}/${device}-${scene}.png`)
      await page.setContent(`<!doctype html><html lang="${t.ui}"><meta charset="utf-8"><style>
        *{margin:0;padding:0;box-sizing:border-box}
        body{width:${c.w}px;height:${c.h}px;overflow:hidden;position:relative;background:#070b14;color:#fff;font-family:${FONTS[lang] ?? '-apple-system'},system-ui,sans-serif;-webkit-font-smoothing:antialiased}
        .light{position:absolute;inset:0;background:radial-gradient(120% 45% at 50% 0,#17305a 0,transparent 70%),radial-gradient(90% 40% at 100% 100%,#1d4a2c 0,transparent 70%)}
        .stripe{position:absolute;left:-10%;width:120%;top:${c.top - 40}px;height:200px;background:#c8ff2e;transform:skewY(-6deg);opacity:.95}
        header{position:absolute;left:0;top:0;width:100%;height:${c.top - 24}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-weight:900;font-size:${c.font}px;line-height:1.16;letter-spacing:${['ar', 'he', 'th', 'hi', 'bn'].includes(lang) ? 'normal' : '-.015em'};z-index:2}
        header span{display:block;white-space:nowrap;-webkit-text-stroke:${THIN.includes(lang) ? 3 : 0}px currentColor}
        header span+span{color:#c8ff2e}
        figure{position:absolute;left:${(c.w - c.screen) / 2}px;top:${c.top}px;width:${c.screen}px;border:6px solid #2b3a5c;border-radius:56px;overflow:hidden;background:#000;box-shadow:0 30px 90px rgba(0,0,0,.65);z-index:1}
        img{display:block;width:100%}
      </style><div class="light"></div><div class="stripe"></div><header dir="${RTL.includes(lang) ? 'rtl' : 'ltr'}"><span>${escape(first)}</span><span>${escape(second)}</span></header><figure><img src="${screen}"></figure></html>`)
      // Long words: shrink both lines together until the longer one fits.
      const size = await page.evaluate(async (width) => {
        await document.images[0].decode(); await document.fonts.ready
        const header = document.querySelector('header'), lines = [...header.children]
        let size = parseFloat(getComputedStyle(header).fontSize)
        while (size > 60 && lines.some((l) => l.scrollWidth > width)) header.style.fontSize = `${(size -= 2)}px`
        return size
      }, c.w - 110)
      if (size < c.font * 0.7) console.log(`${locale} ${device} ${scene}: headline shrunk to ${size}px`)
      await page.screenshot({ path: `${out}/${locale}/${device}-${i + 1}.jpg`, type: 'jpeg', quality: 90 })
    }
    await page.close()
  }
  console.log('composed', locale)
}
await browser.close()
