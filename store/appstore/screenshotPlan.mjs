// A complete local preflight and fail-fast replacement, independent of App Store credentials.
import { statSync, accessSync, constants } from 'node:fs'
import { join } from 'node:path'
const SETS = { iphone: 'APP_IPHONE_67', ipad: 'APP_IPAD_PRO_3GEN_129' }
function readableFile(path) {
  try { accessSync(path, constants.R_OK); const s = statSync(path); return s.isFile() && s.size > 0 } catch { return false }
}

/** No mutating request is made until every requested page and file has been checked. */
export function planScreenshots({ dir, only, listing, pages, validFile = readableFile }) {
  if (typeof dir !== 'string' || !dir.trim()) throw new Error('provide a composed pictures directory')
  const wanted = only.length ? only : Object.keys(listing)
  if (new Set(wanted).size !== wanted.length) throw new Error('duplicate locale in screenshot request')
  const problems = [], jobs = []
  for (const locale of wanted) {
    if (!Object.hasOwn(listing, locale)) { problems.push(`${locale}: unknown locale`); continue }
    const page = pages.find(x => x.attributes.locale === locale)
    if (!page) { problems.push(`${locale}: no version page (run text first)`); continue }
    const folder = join(dir, listing[locale].copyOf ?? locale)
    const devices = Object.entries(SETS).map(([device, type]) => {
      const files = Array.from({length:6}, (_, i) => join(folder, `${device}-${i+1}.jpg`))
      for (const file of files) if (!validFile(file)) problems.push(`${locale}: missing, empty or unreadable ${file}`)
      return { device, type, files }
    })
    jobs.push({ locale, pageId: page.id, devices })
  }
  if (problems.length) throw new Error(`Screenshot preflight failed; nothing replaced:\n${problems.join('\n')}`)
  return jobs
}

/** App Store screenshot replacement is not transactional. Stop on the first
 * failed upload rather than deleting other locale/device sets afterward. */
export async function replaceScreenshots(jobs, { all, api, uploadScreenshot, log = console.log }) {
  for (const {locale,pageId,devices} of jobs) {
    const sets = await all(`/v1/appStoreVersionLocalizations/${pageId}/appScreenshotSets`)
    for (const {device,type,files} of devices) {
      let set = sets.find(s => s.attributes.screenshotDisplayType === type)?.id
      if (set) for (const old of await all(`/v1/appScreenshotSets/${set}/appScreenshots`)) await api('DELETE', `/v1/appScreenshots/${old.id}`)
      else set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: pageId } } } } })).data.id
      const ids = []
      for (const [i,file] of files.entries()) ids.push(await uploadScreenshot(set, `${locale}-${device}-${i+1}.jpg`, file))
      await api('PATCH', `/v1/appScreenshotSets/${set}/relationships/appScreenshots`, { data: ids.map(id => ({type:'appScreenshots',id})) })
    }
    log(locale, 'pictures')
  }
}
