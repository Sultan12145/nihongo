import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import JSZip from 'jszip'

const kanjidicURL = "https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20261201004531/kanjidic2-en-3.6.2%2B20261201004531.json.zip"
const examplesURL = "https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20261201004531/jmdict-examples-eng-3.6.2%2B20261201004531.json.zip"
const kanjiVGURL = "https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714-main.zip"
const works = [
{"id":"aozora-127","title":"羅生門","author":"芥川龍之介","card":"000879/card127.html","file":"000879/files/127_15260.html"},
{"id":"aozora-42","title":"鼻","author":"芥川龍之介","card":"000879/card42.html","file":"000879/files/42_15228.html"},
{"id":"aozora-43754","title":"注文の多い料理店","author":"宮沢賢治","card":"000081/card43754.html","file":"000081/files/43754_17659.html"},
  { id:'aozora-92', title:'蜘蛛の糸', author:'芥川龍之介', card:'000879/card92.html', file:'000879/files/92_14545.html' },
  { id:'aozora-45630', title:'雨ニモマケズ', author:'宮沢賢治', card:'000081/card45630.html', file:'000081/files/45630_23908.html' },
]

async function download(url) {
  let failure
  for(let attempt=0;attempt<3;attempt++){
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(60000)})
      if(!response.ok) throw new Error('HTTP '+response.status)
      return new Uint8Array(await response.arrayBuffer())
    } catch (error) { failure=error }
  }
  throw new Error('Could not download '+url,{cause:failure})
}

async function prepareExamples(root) {
  const zip = await JSZip.loadAsync(await download(examplesURL))
  const json = Object.values(zip.files).find(file=>!file.dir && file.name.endsWith('.json'))
  if(!json) throw new Error('JMdict examples archive contains no JSON')
  const {words}=JSON.parse(await json.async('string'))
  const groups=new Map()
  for(const entry of words){
    const unique=new Map()
    for(const sense of entry.sense){
      for(const example of sense.examples||[]){
        const japanese=example.sentences.find(s=>s.lang==='jpn')?.text
        const translation=example.sentences.find(s=>s.lang==='eng')?.text
        const source=String(example.source?.value||'').split('_')[0]
        if(japanese&&translation&&/^\d+$/.test(source)){
          unique.set(japanese,{japanese,translation,source:'https://tatoeba.org/sentences/show/'+source})
        }
      }
    }
    if(!unique.size)continue
    const key=String(entry.id)
    const partition=key.slice(-2).padStart(2,'0')
    const group=groups.get(partition)||{}
    group[key]=[...unique.values()].slice(0,3)
    groups.set(partition,group)
  }
  if(groups.size<10)throw new Error('Unexpected JMdict example format')
  const directory=path.join(root,'examples')
  await mkdir(directory,{recursive:true})
  await Promise.all([...groups].map(([key,group])=>writeFile(path.join(directory,key+'.json'),JSON.stringify(group))))
}

async function prepareKanji(root, dictionary) {
  const zip = await JSZip.loadAsync(await download(kanjidicURL))
  const json = Object.values(zip.files).find(file=>!file.dir && file.name.endsWith('.json'))
  if(!json) throw new Error('KANJIDIC2 archive contains no JSON')
  const {characters} = JSON.parse(await json.async('string'))
  const russian = new Map()
  for(const entry of dictionary) {
    if(entry.lang!=='rus') continue
    for(const form of entry.forms) {
      if(!/^\p{Script=Han}$/u.test(form))continue
      const glosses=russian.get(form)||new Set()
      for(const gloss of entry.meanings)glosses.add(gloss)
      russian.set(form,glosses)
    }
  }
  const lookup = characters.map(item=>{
    const groups = item.readingMeaning?.groups || []
    const readings = groups.flatMap(group=>group.readings)
    const glosses = groups.flatMap(group=>group.meanings.filter(meaning=>meaning.lang==='en').map(meaning=>meaning.value))
    const local=russian.get(item.literal)
    return {
      id:'kd-'+item.literal.codePointAt(0).toString(16), character:item.literal, lesson:0, due:'',
      onyomi:[...new Set(readings.filter(reading=>reading.type==='ja_on').map(reading=>reading.value))],
      kunyomi:[...new Set(readings.filter(reading=>reading.type==='ja_kun').map(reading=>reading.value))],
      meanings:[...new Set(glosses)], russian:local?[...local].slice(0,18):[], examples:[],
      language:'en', strokes:item.misc.strokeCounts[0] || 0,
      radical:item.radicals.find(radical=>radical.type==='classical')?.value,
    }
  })
  if(lookup.length<10000 || !lookup.some(card=>card.character==='日'&&card.onyomi.includes('ニチ'))) throw new Error('Unexpected KANJIDIC2 data')
  await writeFile(path.join(root,'kanjidic.json'),JSON.stringify(lookup))
}

async function prepareStrokes(root) {
  const zip = await JSZip.loadAsync(await download(kanjiVGURL))
  const groups = new Map()
  for(const file of Object.values(zip.files)){
    const match=file.name.match(/(?:^|\/)([0-9a-f]{5})\.svg$/i)
    if(!match) continue
    const code=match[1].toLowerCase()
    const svg=await file.async('string')
    const paths=[...svg.matchAll(/<path\b[^>]*\bd="([a-z0-9., +\-]+)"[^>]*>/gi)].map(result=>result[1])
    if(!paths.length)continue
    const prefix=code.slice(0,3)
    const group=groups.get(prefix)||{}
    group[code]=paths
    groups.set(prefix,group)
  }
  if(groups.size<10 || groups.get('065')?.['065e5']?.length!==4) throw new Error('Unexpected KanjiVG data')
  const directory=path.join(root,'stroke')
  await mkdir(directory,{recursive:true})
  await Promise.all([...groups].map(([prefix,group])=>writeFile(path.join(directory,prefix+'.json'),JSON.stringify(group))))
}

function readingText(html){
  const opening=html.match(/<div\s+class=["']main_text["'][^>]*>/i)
  const closing=html.search(/<div\s+class=["']bibliographical_information["']/i)
  if(!opening || opening.index===undefined || closing<opening.index)throw new Error('Aozora text not found')
  return html.slice(opening.index+opening[0].length,closing)
    .replace(/<rt\b[^>]*>[\s\S]*?<\/rt>/gi,'')
    .replace(/<rp\b[^>]*>[\s\S]*?<\/rp>/gi,'')
    .replace(/<br\s*\/?>|<\/p>/gi,'\n')
    .replace(/<[^>]+>/g,'')
    .replace(/&(?:nbsp|#160);/g,' ')
    .replace(/&amp;/g,'&')
    .split('\n').map(line=>line.trim()).filter(Boolean).join('\n\n')
}

async function prepareBooks(root) {
  const base='https://www.aozora.gr.jp/cards/'
  const directory=path.join(root,'books')
  await mkdir(directory,{recursive:true})
  const catalog=await Promise.all(works.map(async ({id,title,author,card,file})=>{
    const text=readingText(new TextDecoder('shift_jis').decode(await download(base+file)))
    if(text.length<200 || text.includes('\uFFFD'))throw new Error('Incomplete Aozora text: '+title)
    await writeFile(path.join(directory,id+'.txt'),text)
    return {id,title,author,source:base+card,size:Buffer.byteLength(text)}
  }))
  await writeFile(path.join(directory,'catalog.json'),JSON.stringify(catalog))
}

export async function prepareReference(root, dictionary) {
  await Promise.all([prepareKanji(root,dictionary),prepareStrokes(root),prepareBooks(root),prepareExamples(root)])
}
