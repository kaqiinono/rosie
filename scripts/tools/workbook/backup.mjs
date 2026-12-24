import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { getProjectStorageAccount } from '../../lib/project-storage-account.mjs'
import { putProjectObject, sha256, downloadProjectObject } from '../../../apps/web/src/lib/baidu-project-transfer.mjs'

const base = fileURLToPath(new URL('../../../',import.meta.url))
const [dir, ref, manifest='scripts/tools/workbook/g2a.json'] = process.argv.slice(2)
if (!dir || !/^[a-z0-9]{20}$/.test(ref) || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://'+ref+'.supabase.co') throw Error('Missing folder or project mismatch')
const specs = JSON.parse(await readFile(resolve(manifest),'utf8'))
const files = await readdir(dir,{recursive:true})
const catalog = await readFile(resolve(base,'packages/workbook/src/catalog.json'))
const jobs = new Map()
for (const spec of specs) {
  // A rendered page can span several originals, and one scan can supply two pages.
  const originals = new Set()
  for (const photo of spec.photos ?? []) {
    for (const scan of [photo.image, photo.answer]) {
      for (const [file] of scan?.parts ?? []) originals.add(file)
    }
  }
  for (const file of originals) {
    const matches = files.filter(f => f === file || f.endsWith('/' + file))
    if (matches.length !== 1 || !/\.jpe?g$/i.test(file)) throw Error('Expected one original JPEG: ' + file)
    const path = resolve(dir, matches[0])
    const digest = sha256(await readFile(path)).slice(0,16)
    jobs.set(spec.id + '-source-' + digest + '.jpg', path)
  }
  for (const pattern of [spec.file,spec.keyFile].filter(Boolean)) {
    const candidates = files.filter(f => f.endsWith('.pdf') && pattern.split('*').every(part => f.includes(part)))
    if (candidates.length!==1) throw Error('Ambiguous PDF: '+pattern)
    const path = resolve(dir,candidates[0])
    const digest = sha256(await readFile(path)).slice(0,16)
    jobs.set(spec.id+'-'+digest+'.pdf',path)
  }
}
for (const { pages } of JSON.parse(catalog)) for (const { image,refs } of pages) {
  for (const name of [image,...refs]) jobs.set(name,resolve(base,'apps/web/workbook-library',name))
}
const { token } = await getProjectStorageAccount(process.env)
const folder = '/airosie/project/workbooks/'
const prior = process.env.WORKBOOK_PRIOR
if (prior && /^[a-f0-9]{64}$/.test(prior)) {
  const remote = await downloadProjectObject(token,folder+'catalog-'+prior.slice(0,16)+'.json')
  if (!remote) throw Error('No previous verified snapshot')
  const bytes = Buffer.from(await remote.arrayBuffer())
  if (sha256(bytes)!==prior) throw Error('Snapshot mismatch')
  for (const book of JSON.parse(bytes)) for (const {image,refs} of book.pages) {
    for (const name of [image,...refs]) jobs.delete(name)
  }
}
async function upload(name,bytes) {
  for (let n=0;;n++) {
    try {
      await putProjectObject(token,folder+name,bytes,{verify:true})
      return
    } catch (e) {
      if (n>=2 || /conflict|mismatch|invalid|token/.test(e.message)) throw e
      await sleep(1200*2**n)
    }
  }
}
let done=0
const queue = jobs.entries()
await Promise.all(Array.from({length:3},async () => {
  for (const [name,path] of queue) {
    await upload(name,await readFile(path))
    if (++done%10===0 || done===jobs.size) console.log('Verified',done,'/',jobs.size)
    await sleep(350)
  }
}))
await upload('catalog-'+sha256(catalog).slice(0,16)+'.json',catalog)
console.log('Published verified workbook snapshot')
