// The App Store Connect API with a key on this machine. The key is read, never printed.
//   ASC_KEY_ID=… ASC_ISSUER_ID=… (the key file is ~/.appstoreconnect/private_keys/AuthKey_<id>.p8)
import { createHash, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'

export const APP = '6852354032'
const { ASC_KEY_ID: kid, ASC_ISSUER_ID: iss } = process.env
if (!kid || !iss) throw new Error('set ASC_KEY_ID and ASC_ISSUER_ID')
const key = readFileSync(`${homedir()}/.appstoreconnect/private_keys/AuthKey_${kid}.p8`, 'utf8')

let token = '', until = 0
function auth() {
  const now = Math.floor(Date.now() / 1000)
  if (now > until - 60) {
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
    until = now + 900
    const head = `${part({ alg: 'ES256', kid, typ: 'JWT' })}.${part({ iss, iat: now, exp: until, aud: 'appstoreconnect-v1' })}`
    token = `${head}.${sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
  }
  return `Bearer ${token}`
}

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

/** One call; a busy or briefly failing server is asked again. Anything else wrong throws with Apple's own words. */
export async function api(method, path, data) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
      method, headers: { authorization: auth(), 'content-type': 'application/json' }, body: data ? JSON.stringify(data) : undefined,
    })
    if ((res.status === 429 || res.status >= 500) && attempt < 5) { await wait(2000 * attempt); continue }
    const text = await res.text(), json = text ? JSON.parse(text) : {}
    if (res.ok) return json
    const why = (json.errors ?? []).map((e) => `${e.detail ?? e.title} ${e.source?.pointer ?? ''}`).join(' | ')
    throw Object.assign(new Error(`${method} ${path} → ${res.status} ${why}`), { status: res.status })
  }
}

/** Every entry of a list, page by page. */
export async function all(path) {
  const out = []
  for (let next = path; next; ) {
    const page = await api('GET', next)
    out.push(...page.data)
    next = page.links?.next?.replace('https://api.appstoreconnect.apple.com', '')
  }
  return out
}

/** Creates one screenshot in a set and sends its bytes. */
export async function uploadScreenshot(set, fileName, path) {
  const file = readFileSync(path)
  const made = await api('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName, fileSize: file.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set } } } } })
  for (const op of made.data.attributes.uploadOperations) {
    const res = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])), body: file.subarray(op.offset, op.offset + op.length) })
    if (!res.ok) throw new Error(`upload ${fileName}: ${res.status}`)
  }
  await api('PATCH', `/v1/appScreenshots/${made.data.id}`, { data: { type: 'appScreenshots', id: made.data.id, attributes: { uploaded: true, sourceFileChecksum: createHash('md5').update(file).digest('hex') } } })
  return made.data.id
}
