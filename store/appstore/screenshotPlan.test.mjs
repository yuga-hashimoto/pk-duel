import { test } from 'vitest'
import assert from 'node:assert/strict'
import { planScreenshots, replaceScreenshots } from './screenshotPlan.mjs'

const listing = { ja: {}, 'en-US': {}, 'en-CA': { copyOf: 'en-US' } }
const pages = Object.keys(listing).map(locale => ({ id: locale, attributes: { locale } }))
const dir = '/fixtures'
const plan = (overrides = {}) => planScreenshots({ dir, only: [], listing, pages, validFile: () => true, ...overrides })
test('all requested locale/device files are preflighted before any replacement', () => {
  assert.throws(() => plan({ validFile: file => !file.endsWith('/en-US/ipad-6.jpg') }), /en-US\/ipad-6\.jpg/)
  assert.throws(() => plan({ pages: pages.slice(0, 1) }), /no version page/)
  assert.throws(() => plan({ only: ['invalid'] }), /unknown locale/)
  assert.throws(() => plan({ only: ['ja', 'ja'] }), /duplicate locale/)
  assert.throws(() => plan({ dir: '' }), /directory/)
})
test('aliases are intentional and file order matches device order', () => {
  const jobs = plan({ only: ['en-CA'] })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].pageId, 'en-CA')
  assert.equal(jobs[0].devices[0].files[0], '/fixtures/en-US/iphone-1.jpg')
  assert.equal(jobs[0].devices[1].files[5], '/fixtures/en-US/ipad-6.jpg')
})
test('an upload failure stops all later replacement operations', async () => {
  const jobs = plan({ only: ['ja', 'en-US'] }), calls = []
  await assert.rejects(() => replaceScreenshots(jobs, {
    all: async path => path.endsWith('appScreenshotSets') ? [{ id: 'first-set', attributes: { screenshotDisplayType: 'APP_IPHONE_67' } }] : [{ id: 'old' }],
    api: async (method, path) => { calls.push([method, path]); return { data: { id: 'created' } } },
    uploadScreenshot: async () => { throw new Error('upload failed') },
    log: () => {},
  }), /upload failed/)
  assert.deepEqual(calls, [['DELETE', '/v1/appScreenshots/old']])
})
test('replaces existing sets, creates missing sets and orders six uploaded items', async () => {
  const jobs = plan({ only: ['ja'] }), calls = [], uploaded = []
  await replaceScreenshots(jobs, {
    all: async path => path.endsWith('appScreenshotSets') ? [{ id: 'existing', attributes: { screenshotDisplayType: 'APP_IPHONE_67' } }] : [{ id: 'old' }],
    api: async (method, path, body) => { calls.push([method, path, body]); return { data: { id: 'created' } } },
    uploadScreenshot: async (set, name, file) => { uploaded.push([set, name, file]); return name },
    log: () => {},
  })
  assert.equal(uploaded.length, 12)
  assert.equal(uploaded[0][0], 'existing')
  assert.equal(uploaded[6][0], 'created')
  const ordered = calls.filter(([method]) => method === 'PATCH')
  assert.equal(ordered.length, 2)
  assert.deepEqual(ordered[0][2].data.map(x => x.id), Array.from({length:6}, (_, i) => 'ja-iphone-'+(i+1)+'.jpg'))
})

test('default preflight rejects empty or non-file paths without ASC access', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const temp = await mkdtemp(join(tmpdir(), 'pk-shot-plan-'))
  try {
    await mkdir(join(temp,'ja'))
    for (const device of ['iphone','ipad']) for(let i=1;i<=6;i++) await writeFile(join(temp,'ja',`${device}-${i}.jpg`),'fixture')
    assert.equal(planScreenshots({dir:temp,only:['ja'],listing,pages}).length,1)
    await writeFile(join(temp,'ja','ipad-6.jpg'),'')
    assert.throws(()=>planScreenshots({dir:temp,only:['ja'],listing,pages}),/ipad-6\.jpg/)
    await rm(join(temp,'ja','ipad-6.jpg'))
    await mkdir(join(temp,'ja','ipad-6.jpg'))
    assert.throws(()=>planScreenshots({dir:temp,only:['ja'],listing,pages}),/ipad-6\.jpg/)
  } finally { await rm(temp,{recursive:true,force:true}) }
})
