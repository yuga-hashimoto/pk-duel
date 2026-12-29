// The App Store listing in every language, merged from listing/*.json, and checked against Apple's limits.
// node store/appstore/listing.mjs  → prints one line per locale and fails on anything over a limit.
import { readdirSync, readFileSync } from 'node:fs'

export const SITE = 'https://pk-duel.soccer-hy620.workers.dev'
export const SUPPORT = 'https://github.com/yuga-hashimoto/pk-duel/issues'
const GEMS = { 'pkduel.gems120': 120, 'pkduel.gems650': 650, 'pkduel.gems1400': 1400, 'pkduel.gems3000': 3000 }
/** Locales that show another locale's text and pictures unchanged. */
const COPIES = { 'en-AU': 'en-GB', 'en-CA': 'en-US' }

const dir = new URL('./listing/', import.meta.url)
const raw = Object.assign({}, ...readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))))
const resolve = (locale) => {
  const own = raw[locale]
  return own.base ? { ...resolve(own.base), ...own } : own
}

export const LISTING = {}
for (const locale of Object.keys(raw)) LISTING[locale] = resolve(locale)
for (const [locale, from] of Object.entries(COPIES)) LISTING[locale] = { ...LISTING[from], copyOf: from }

/** The description as it goes to the store: the paragraphs, then the two links Apple wants to see. */
export const description = (t) => `${t.desc.join('\n\n')}\n\n${t.terms}: ${SITE}/legal/terms.html\n${t.privacy}: ${SITE}/privacy.html`

/** Display name and description of each purchase. */
export const purchases = (t) => ({
  'pkduel.pass': { name: t.pass[0], description: t.pass[1] },
  ...Object.fromEntries(Object.entries(GEMS).map(([id, n]) => [id, { name: t.gems[0].replace('{n}', n.toLocaleString('en-US')), description: t.gems[1] }])),
})

const length = (s) => [...s].length
export function problems() {
  const out = []
  const over = (locale, what, s, max) => { if (length(s) > max) out.push(`${locale} ${what} ${length(s)}/${max}: ${s.slice(0, 60)}`) }
  for (const [locale, t] of Object.entries(LISTING)) {
    over(locale, 'name', t.name, 30); over(locale, 'subtitle', t.subtitle, 30); over(locale, 'keywords', t.keywords, 100)
    over(locale, 'promo', t.promo, 170); over(locale, 'description', description(t), 4000)
    for (const [id, p] of Object.entries(purchases(t))) { over(locale, `${id} name`, p.name, 30); over(locale, `${id} description`, p.description, 45) }
    if (t.captions.length !== 6 || t.captions.some((c) => c.length !== 2)) out.push(`${locale} captions`)
    const words = t.keywords.split(',')
    const repeated = words.filter((w, i) => words.indexOf(w) !== i || w !== w.trim())
    if (repeated.length) out.push(`${locale} keywords repeated or padded: ${repeated}`)
    // Words already in the name or subtitle are searched anyway: listing them again only wastes room.
    const shown = `${t.name} ${t.subtitle}`.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u)
    const wasted = words.filter((w) => shown.includes(w.toLowerCase()))
    if (wasted.length) out.push(`${locale} keywords already in name or subtitle: ${wasted}`)
  }
  return out
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const [locale, t] of Object.entries(LISTING)) console.log(locale.padEnd(8), `name ${length(t.name)} sub ${length(t.subtitle)} kw ${length(t.keywords)} promo ${length(t.promo)} desc ${length(description(t))}`)
  const bad = problems()
  console.log(Object.keys(LISTING).length, 'locales;', bad.length, 'problems')
  if (bad.length) { console.log(bad.join('\n')); process.exitCode = 1 }
}
