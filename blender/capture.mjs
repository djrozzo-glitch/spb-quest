// Bake the actual game scene in Chromium, including its composited canvas atlases.
import { build } from 'vite'
import { mkdir, writeFile, appendFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core')
const target = fileURLToPath(new URL('../dist/workshop/', import.meta.url))
await mkdir(target, {recursive:true})
const bundle = await build({configFile:false, build:{
  lib:{entry:fileURLToPath(new URL('./scene.js',import.meta.url)),name:'Workshop',formats:['iife']},
  write:false, minify:false, target:'es2022'
}})
const browser = await chromium.launch({headless:true,
  args:['--single-process','--no-zygote','--disable-webgl','--disable-crashpad-for-testing']})
try {
  const page = await browser.newPage()
  page.on('console', msg=>console.log(msg.text()))
  page.on('pageerror', err=>console.error(err))
  await writeFile(target+'geometry.bin','')
  await page.exposeFunction('sendData', async (file, content)=>{
    if (file==='geometry.bin') await appendFile(target+file, Buffer.from(content,'base64'))
    else if (/^\d+\.(webp|jpg)$/.test(file)) await writeFile(target+file,Buffer.from(content,'base64'))
    else if(file==='scene.json') await writeFile(target+file,content)
    else throw new Error('Invalid capture path')
  })
  await page.addScriptTag({content:bundle[0].output[0].code})
  await page.evaluate(()=>Workshop.capture())
} finally { await browser.close() }
