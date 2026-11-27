import { mkdir, readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const target = new URL('../play/', import.meta.url)
const page = await readFile(new URL('index.html', dist), 'utf8')
const script = /<script type="module" crossorigin src="\/(assets\/[^"/]+\.js)"><\/script>/
const style = /<link rel="stylesheet" crossorigin href="\/(assets\/[^"/]+\.css)">/
const scriptFile = page.match(script)?.[1]
const styleFile = page.match(style)?.[1]
if (!scriptFile || !styleFile) throw new Error('Expected a single Vite entry script and style in dist/index.html')

const [source, css, license] = await Promise.all([
  readFile(new URL(scriptFile, dist), 'utf8'),
  readFile(new URL(styleFile, dist), 'utf8'),
  readFile(new URL('../THREE-LICENSE.txt', import.meta.url), 'utf8'),
])
if (/<\/script/i.test(source) || /<\/style/i.test(css)) {
  throw new Error('The entry contains a closing HTML tag and cannot be inlined')
}

const html = page
  .replace(script, () => `<script type="module">\n${source}\n</script>`)
  .replace(style, () => `<style>\n${css}\n</style>`)
  .replace('<title>', () => `<!-- Three.js license\n${license}\n-->\n<title>`)

await mkdir(target, { recursive: true })
await writeFile(new URL('mokhovaya-quest.html', target), html)
