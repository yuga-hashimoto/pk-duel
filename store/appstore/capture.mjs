// The six screens behind the store pictures, taken from the running game in every language.
//
// Build the commit that is under review against a local server and serve it, then capture:
//   VITE_SERVER=http://localhost:8799 npm run build:store
//   npx wrangler dev --local --port 8799 --var MODERATION:off
//   node store/appstore/capture.mjs <outdir> [app languages…]
//
// The screens are the game's own. Only what a player has after a while (strong cards, two names for the
// face-off) is put into the page's state; the server is not told.
import { mkdirSync, existsSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { LISTING } from './listing.mjs'
import { appLang, DEVICES, SCENES } from './scenes.mjs'

const GAME = process.env.GAME ?? 'http://localhost:8799'
const [out, ...only] = process.argv.slice(2)
const browserLocale = new Map(Object.values(LISTING).map((t) => [appLang(t.ui), t.ui]))
for (const [lang, ui] of [['en', 'en-US'], ['es', 'es-ES'], ['pt', 'pt-BR'], ['fr', 'fr-FR']]) browserLocale.set(lang, ui)

const MINE = { keeper: 'leviathan', takers: ['ryuga', 'suzaku', 'zero', 'astra', 'amaterasu'] }
const THEIRS = { keeper: 'kerberos', takers: ['tsukuyomi', 'susano', 'byakko', 'lucion', 'chronos'] }
const ALBUM = ['suzaku', 'ryuga', 'zero', 'astra', 'amaterasu', 'tsukuyomi', 'susano', 'seiryu', 'byakko', 'lucion', 'chronos', 'omega', 'sofia_vale', 'tsurugi', 'hayate', 'vladis', 'nefer', 'leon', 'leviathan', 'kerberos', 'gaia', 'yeti', 'gran', 'regulus']

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })

async function phone(ui, [width, height, scale]) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: ui, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(ui, 'page error:', e.message))
  await page.goto(`${GAME}/?quality=high`)
  await page.waitForFunction(() => window.__pk && window.__pk.club.getState().net === 'online', null, { timeout: 90_000 })
  await page.evaluate(() => window.__pk.controller.saveSettings({ tutorialDone: true, ambience: 'night', master: 0, replay: 'off' }))
  await page.waitForTimeout(2500)
  return { context, page }
}

/** Where a point of the pitch is on the screen, in the page's own pixels. */
const onScreen = (page, x, y, z) => page.evaluate(([x, y, z]) => {
  const { camera } = window.__pk.view, v = camera.position.clone().set(x, y, z).project(camera)
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }
}, [x, y, z])
/** A finger, not a mouse: the game words its hints after what it was last touched with. */
async function swipe(page, finger, from, to) {
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
  for (let i = 1; i <= 10; i++) { await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10 }] }); await page.waitForTimeout(16) }
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const run = (page, fn, arg) => page.evaluate(fn, arg)
const pause = (page, s) => page.waitForTimeout(s * 1000)

async function scenes(page, partner, save) {
  const want = (scene) => !process.env.ONLY || process.env.ONLY.split(',').includes(scene)
  const finger = await page.context().newCDPSession(page)
  const aim = async () => swipe(page, finger, await onScreen(page, 0, 0.11, 11), await onScreen(page, -2.6, 1.7, 0))

  // 1: the ball on its way, the keeper diving (the clock stops a fifth of a second after the boot)
  if (want('shoot')) {
    await run(page, () => { const c = window.__pk.controller; c.setSeed(3); c.startMatch({ mode: 'shooter', difficulty: 'pro', opponent: 'adeyemi' }); c.freeze(0.2) })
    await pause(page, 7)
    await aim(); await pause(page, 6)
    await save('shoot')
    await run(page, () => { window.__pk.controller.freeze(null); window.__pk.controller.quit() }); await pause(page, 1)
  }

  // 2: the two tells, marked by the game's own practice
  if (want('read')) {
    await run(page, () => { const c = window.__pk.controller; c.setSeed(7); c.startPractice({ human: 'keeper', view: 'keeper', shooter: 'draven', keeper: 'gorilla', difficulty: 'beginner', patch: {}, scale: 1, marks: 'shooter', gaze: false }); c.freeze(-0.16) })
    await pause(page, 7)
    await save('read')
    await run(page, () => { window.__pk.controller.freeze(null); window.__pk.controller.quit() }); await pause(page, 1)
  }

  // 3: in goal as the run-up arrives
  if (want('save')) {
    await run(page, () => { const c = window.__pk.controller; c.setSeed(11); c.startMatch({ mode: 'keeper', difficulty: 'pro', opponent: 'ragna' }); c.freeze(-0.3) })
    await pause(page, 9)
    await save('save')
    await run(page, () => { window.__pk.controller.freeze(null); window.__pk.controller.quit() }); await pause(page, 1)
  }

  // 4: a real friendly match between two pages, at its face-off
  if (want('duel')) {
    await run(page, () => void window.__pk.controller.seek({ mode: 'friend' }))
    await page.waitForFunction(() => window.__pk.store.getState().duel?.code, null, { timeout: 30_000 })
    const code = await run(page, () => window.__pk.store.getState().duel.code)
    await run(partner, (code) => void window.__pk.controller.seek({ mode: 'friend', code }), code)
    await page.waitForFunction(() => window.__pk.store.getState().duel?.match, null, { timeout: 30_000 })
    await run(page, ([mine, theirs]) => {
      const { store } = window.__pk, { duel } = store.getState(), m = duel.match
      const dress = (p, squad, name, rating) => ({ ...p, name, rating, avatar: '', squad, levels: Object.fromEntries([squad.keeper, ...squad.takers].map((id, i) => [id, 4 + (i * 3) % 6])) })
      const players = m.seat === 0 ? [dress(m.players[0], mine, 'REN', 1486), dress(m.players[1], theirs, 'LEO', 1502)] : [dress(m.players[0], theirs, 'LEO', 1502), dress(m.players[1], mine, 'REN', 1486)]
      store.getState().set({ duel: { ...duel, match: { ...m, players } } })
    }, [MINE, THEIRS])
    await pause(page, 1.6)
    await save('duel')
    await run(page, () => window.__pk.controller.quit()); await run(partner, () => window.__pk.controller.quit()); await pause(page, 1.5)
  }

  // 5: the cards of somebody who has played for some weeks
  if (want('team')) {
    await run(page, ([squad, album]) => {
      const { club } = window.__pk, profile = club.getState().profile
      club.getState().set({ news: null, profile: { ...profile, coins: 4250, rating: 1486, rookie: 0, streak: 2, squad, owned: Object.fromEntries(album.map((id, i) => [id, 3 + (i * 3) % 7])) } })
      window.__pk.store.getState().set({ screen: 'team' })
    }, [MINE, ALBUM])
    await pause(page, 2.5)
    await save('team')
  }

  // 6: a goal in the daily challenge
  if (want('daily')) {
    // The moment of the swipe is not the same on every run, so neither is the kick: take it again until it goes in.
    // Hold the camera on the goal: left alone it cuts to the scorer's face after a moment.
    await run(page, () => Object.defineProperty(window.__pk.controller, 'cut', { get: () => Infinity, set: () => { /* stays */ } }))
    let outcome = null
    for (let tries = 0; tries < 6 && outcome !== 'goal'; tries++) {
      await run(page, () => { const c = window.__pk.controller; c.quit(); c.startDaily() })
      await pause(page, 6)
      await swipe(page, finger, await onScreen(page, 0, 0.11, 11), await onScreen(page, -2.4, 1.3, 0))
      await page.waitForFunction(() => window.__pk.store.getState().hud.outcome, null, { timeout: 30_000 })
      outcome = await run(page, () => window.__pk.store.getState().hud.outcome)
    }
    if (outcome !== 'goal') throw new Error(`the daily kick never went in (${outcome})`)
    await pause(page, Number(process.env.GOAL_WAIT ?? 0.5))
    await save('daily')
  }
}

const queue = (only.length ? only : [...browserLocale.keys()]).flatMap((lang) => Object.keys(DEVICES).map((device) => [lang, device]))
const failed = []
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 3) }, async () => {
  const partner = await phone('en-US', DEVICES.iphone)
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [lang, device] = next, dir = `${out}/${lang}`
    if (!process.env.AGAIN && !process.env.ONLY && SCENES.every((s) => existsSync(`${dir}/${device}-${s}.png`))) continue
    mkdirSync(dir, { recursive: true })
    let me
    try {
      me = await phone(browserLocale.get(lang), DEVICES[device])
      const shown = await run(me.page, () => document.documentElement.lang)
      if (shown !== lang) throw new Error(`the page shows ${shown}`)
      await scenes(me.page, partner.page, (scene) => me.page.screenshot({ path: `${dir}/${device}-${scene}.png` }))
      console.log('done', lang, device)
    } catch (e) {
      failed.push(`${lang} ${device}: ${e.message.split('\n')[0]}`)
      console.log('FAILED', lang, device, e.message.split('\n')[0])
      await run(partner.page, () => window.__pk.controller.quit()).catch(() => undefined)
    } finally { await me?.context.close() }
  }
  await partner.context.close()
}))
await browser.close()
if (failed.length) { console.log(failed.join('\n')); process.exitCode = 1 }
