import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {setTimeout as pause} from 'node:timers/promises'

const {chromium}=createRequire(process.env.RUNNER_TEMP+'/browser-check/package.json')('playwright-core')
const server=spawn('python3',['-m','http.server','8392','--bind','127.0.0.1','--directory','dist'],{stdio:'ignore'})
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage()
  await page.goto('http://127.0.0.1:8392/#/grammar')
  await page.locator('.grammar-layout .formula').waitFor()
  await page.emulateMedia({colorScheme:'light'})
  const toggle=page.getByRole('button',{name:'Тёмная тема',exact:true})
  const background=selector=>page.locator(selector).first().evaluate(el=>getComputedStyle(el).backgroundColor)
  await toggle.click()
  await page.waitForSelector('html[data-theme="dark"]')
  for(const selector of ['body','main','.page','.theory-card']){
    const rgb=(await background(selector)).match(/\d+/g).map(Number)
    assert.ok(Math.max(...rgb)<80,'light surface in dark mode: '+selector)
  }
  await page.reload()
  await page.waitForSelector('html[data-theme="dark"]')
  await toggle.click()
  await page.waitForSelector('html[data-theme="light"]')
  assert.equal(await background('body'),'rgb(250, 249, 246)')
  for(const width of [390,768,1280]){
    await page.setViewportSize({width,height:820})
    await pause(120)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width)
    assert.ok(await page.locator('.grammar-layout .topic-list button').first().evaluate(b=>b.clientWidth>100))
  }
  await page.goto('http://127.0.0.1:8392/#/books')
  await page.getByRole('heading',{name:'羅生門',exact:true}).waitFor()
  assert.equal(await page.locator('.book-button').count(),0)
  await page.locator('input[type=file]').setInputFiles({name:'My reading.txt',mimeType:'text/plain',buffer:Buffer.from('日本語を読む。')})
  await page.getByRole('heading',{name:'My reading',exact:true}).waitFor()
  await page.getByRole('button',{name:'Читать',exact:true}).click()
  assert.ok((await page.locator('.reader-page').innerText()).includes('日本語'))
  await page.goto('http://127.0.0.1:8392/#/words')
  assert.equal(await page.locator('.result-toggle').count(),0)
  for(const query of ['図書館','としょかん','トショカン','toshokan','library','библиотека']){
    await page.getByRole('searchbox').fill(query)
    await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent!=='Поиск…')
    await page.getByRole('button',{name:/^図書館[・ ]/}).first().waitFor({timeout:20000})
  }
  await page.locator('.result-toggle').first().click()
  await page.getByRole('button',{name:'＋ В «Моё»'}).click()
  await page.getByRole('button',{name:'✓ В «Моём»'}).waitFor()
  await page.goto('http://127.0.0.1:8392/#/editor')
  await page.getByRole('button',{name:'Грамматика',exact:true}).click()
  await page.getByLabel('Конструкция').fill('ために')
  await page.getByLabel('Объяснение').fill('Для цели')
  await page.getByLabel('Образование').fill('V + ために')
  await page.getByRole('button',{name:'Сохранить',exact:true}).click()
  await page.reload()
  await page.goto('http://127.0.0.1:8392/#/mine')
  await page.getByRole('button',{name:'Грамматика',exact:true}).click()
  await page.getByRole('button',{name:/ために/}).click()
  await page.getByRole('button',{name:'Решить упражнения'}).click()
  await page.getByText('Для цели',{exact:true}).waitFor()
}finally{await browser.close();server.kill()}
