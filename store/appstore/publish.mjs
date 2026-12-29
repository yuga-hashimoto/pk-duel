// Puts listing/*.json and the composed pictures on App Store Connect.
//   node store/appstore/publish.mjs check                 what is there now (changes nothing)
//   node store/appstore/publish.mjs withdraw              takes the waiting submission out of review
//   node store/appstore/publish.mjs text                  names, descriptions, keywords and the purchases' names
//   node store/appstore/publish.mjs shots <dir> [locales] pictures: replaces each locale's iPhone and iPad sets
//   node store/appstore/publish.mjs settings              primary language en-US and age rating 13+
//   node store/appstore/publish.mjs submit                sends the version and the five purchases to review
import { existsSync } from 'node:fs'
import { all, api, APP, uploadScreenshot } from './asc.mjs'
import { description, LISTING, problems, purchases, SITE, SUPPORT } from './listing.mjs'

const [command, ...args] = process.argv.slice(2)
const SETS = { iphone: 'APP_IPHONE_67', ipad: 'APP_IPAD_PRO_3GEN_129' }
/** States in which a version's page can still be changed. */
const EDITABLE = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED']
const failures = []
const attempt = async (what, work) => { try { return await work() } catch (e) { failures.push(`${what}: ${e.message}`); console.log('✗', what, e.message) } }

const version = async () => (await all(`/v1/apps/${APP}/appStoreVersions`))[0]
const appInfo = async () => {
  const infos = await all(`/v1/apps/${APP}/appInfos`)
  return infos.find((i) => EDITABLE.includes(i.attributes.state)) ?? infos[0]
}
const editableVersion = async () => {
  const v = await version()
  if (!EDITABLE.includes(v.attributes.appVersionState)) throw new Error(`version is ${v.attributes.appVersionState}: withdraw it first`)
  return v
}
/** Updates the entry of this locale, or makes it. */
async function put(type, existing, locale, attributes, relationships) {
  const old = existing.find((x) => x.attributes.locale === locale)
  if (old) return api('PATCH', `/v1/${type}/${old.id}`, { data: { type, id: old.id, attributes } })
  return (await api('POST', `/v1/${type}`, { data: { type, attributes: { locale, ...attributes }, relationships } }))
}

async function check() {
  const v = await version(), locs = await all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=50`)
  console.log('version', v.attributes.versionString, v.attributes.appVersionState, 'locales', locs.length)
  let shots = 0, pending = 0
  for (const l of locs) {
    const sets = await all(`/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)
    const counts = []
    for (const s of sets) {
      const list = await all(`/v1/appScreenshotSets/${s.id}/appScreenshots`)
      shots += list.length; pending += list.filter((x) => x.attributes.assetDeliveryState?.state !== 'COMPLETE').length
      counts.push(`${s.attributes.screenshotDisplayType}×${list.length}`)
    }
    console.log(' ', l.attributes.locale, counts.join(' ') || 'no pictures')
  }
  console.log('screenshots', shots, 'not yet processed', pending)
  console.log('app info locales', (await all(`/v1/appInfos/${(await appInfo()).id}/appInfoLocalizations?limit=50`)).length)
  for (const p of await all(`/v1/apps/${APP}/inAppPurchasesV2?limit=20`)) console.log(p.attributes.productId, p.attributes.state, 'locales', (await all(`/v2/inAppPurchases/${p.id}/inAppPurchaseLocalizations?limit=50`)).length)
  for (const s of await all(`/v1/reviewSubmissions?filter%5Bapp%5D=${APP}`)) console.log('submission', s.attributes.state, s.attributes.submittedDate)
}

async function withdraw() {
  const waiting = (await all(`/v1/reviewSubmissions?filter%5Bapp%5D=${APP}`)).filter((s) => ['WAITING_FOR_REVIEW', 'UNRESOLVED_ISSUES'].includes(s.attributes.state))
  const state = (await version()).attributes.appVersionState
  if (!waiting.length) return console.log('nothing to withdraw; version is', state)
  for (const s of waiting) await api('PATCH', `/v1/reviewSubmissions/${s.id}`, { data: { type: 'reviewSubmissions', id: s.id, attributes: { canceled: true } } })
  for (let i = 0; i < 30; i++) {
    await new Promise((ok) => setTimeout(ok, 4000))
    const now = (await version()).attributes.appVersionState
    if (EDITABLE.includes(now)) return console.log('withdrawn; version is', now)
  }
  throw new Error('the version did not become editable')
}

async function text() {
  if (problems().length) throw new Error(problems().join('\n'))
  const v = await editableVersion(), info = await appInfo()
  const infoLocs = await all(`/v1/appInfos/${info.id}/appInfoLocalizations?limit=50`)
  for (const [locale, t] of Object.entries(LISTING)) {
    await attempt(`${locale} name`, () => put('appInfoLocalizations', infoLocs, locale, { name: t.name, subtitle: t.subtitle, privacyPolicyUrl: `${SITE}/privacy.html` }, { appInfo: { data: { type: 'appInfos', id: info.id } } }))
  }
  // A new name brings its own version page with it, so the pages are read afterwards.
  const pages = await all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=50`)
  for (const [locale, t] of Object.entries(LISTING)) {
    await attempt(`${locale} page`, () => put('appStoreVersionLocalizations', pages, locale, { description: description(t), keywords: t.keywords, promotionalText: t.promo, supportUrl: SUPPORT, marketingUrl: SITE }, { appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } }))
    console.log(locale, 'text')
  }
  for (const p of await all(`/v1/apps/${APP}/inAppPurchasesV2?limit=20`)) {
    const locs = await all(`/v2/inAppPurchases/${p.id}/inAppPurchaseLocalizations?limit=50`)
    for (const [locale, t] of Object.entries(LISTING)) {
      await attempt(`${locale} ${p.attributes.productId}`, () => put('inAppPurchaseLocalizations', locs, locale, purchases(t)[p.attributes.productId], { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: p.id } } }))
    }
    console.log(p.attributes.productId, 'text')
  }
}

async function shots(dir, only) {
  const v = await editableVersion()
  const pages = await all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=50`)
  const wanted = only.length ? only : Object.keys(LISTING)
  for (const locale of wanted) {
    const page = pages.find((x) => x.attributes.locale === locale), folder = `${dir}/${LISTING[locale].copyOf ?? locale}`
    if (!page) { failures.push(`${locale}: no version page (run text first)`); continue }
    await attempt(`${locale} pictures`, async () => {
      const sets = await all(`/v1/appStoreVersionLocalizations/${page.id}/appScreenshotSets`)
      for (const [device, type] of Object.entries(SETS)) {
        const files = [1, 2, 3, 4, 5, 6].map((i) => `${folder}/${device}-${i}.jpg`)
        const missing = files.filter((f) => !existsSync(f))
        if (missing.length) throw new Error(`missing ${missing.join(', ')}`)
        let set = sets.find((s) => s.attributes.screenshotDisplayType === type)?.id
        if (set) for (const old of await all(`/v1/appScreenshotSets/${set}/appScreenshots`)) await api('DELETE', `/v1/appScreenshots/${old.id}`)
        else set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: page.id } } } } })).data.id
        const ids = []
        for (const [i, file] of files.entries()) ids.push(await uploadScreenshot(set, `${locale}-${device}-${i + 1}.jpg`, file))
        await api('PATCH', `/v1/appScreenshotSets/${set}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) })
      }
      console.log(locale, 'pictures')
    })
  }
}

async function submit() {
  const v = await editableVersion()
  let draft = (await all(`/v1/reviewSubmissions?filter%5Bapp%5D=${APP}&filter%5Bstate%5D=READY_FOR_REVIEW`))[0]
  draft ??= (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: APP } } } } })).data
  const add = (relationship, type, id) => api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: draft.id } }, [relationship]: { data: { type, id } } } } })
  await attempt('add version', () => add('appStoreVersion', 'appStoreVersions', v.id))
  for (const p of await all(`/v1/apps/${APP}/inAppPurchasesV2?limit=20`)) {
    await attempt(`add ${p.attributes.productId}`, async () => {
      const latest = (await all(`/v2/inAppPurchases/${p.id}/versions`)).find((x) => x.attributes.state !== 'APPROVED')
      if (latest) await add('inAppPurchaseVersion', 'inAppPurchaseVersions', latest.id)
    })
  }
  const items = await all(`/v1/reviewSubmissions/${draft.id}/items`)
  console.log('items', items.length)
  // Six things go to review: the version and five purchases. Fewer means something was refused above.
  if (items.length < 6) throw new Error(`not submitted: only ${items.length} of 6 items are in the draft ${draft.id}`)
  await api('PATCH', `/v1/reviewSubmissions/${draft.id}`, { data: { type: 'reviewSubmissions', id: draft.id, attributes: { submitted: true } } })
  console.log('submitted')
}

/**
 * The language shown where the listing has none, and the age rating: the ads the app asks for go up to
 * "Teen", so the listing says 13+ (guideline 2.5.18). Run after `shots`, so the new primary page is complete.
 */
async function settings() {
  await editableVersion()
  const info = await appInfo()
  await attempt('age rating', () => api('PATCH', `/v1/ageRatingDeclarations/${info.id}`, { data: { type: 'ageRatingDeclarations', id: info.id, attributes: { ageRatingOverrideV2: 'THIRTEEN_PLUS' } } }))
  await attempt('primary language', () => api('PATCH', `/v1/apps/${APP}`, { data: { type: 'apps', id: APP, attributes: { primaryLocale: 'en-US' } } }))
  console.log('primary language', (await api('GET', `/v1/apps/${APP}`)).data.attributes.primaryLocale)
  console.log('age rating', (await api('GET', `/v1/appInfos/${info.id}`)).data.attributes.appStoreAgeRating)
}

const commands = { check, withdraw, text, shots: () => shots(args[0], args.slice(1)), settings, submit }
if (!commands[command]) throw new Error(`check | withdraw | text | shots <dir> [locales] | settings | submit`)
await commands[command]()
if (failures.length) { console.log(`\n${failures.length} failed:\n${failures.join('\n')}`); process.exitCode = 1 }
