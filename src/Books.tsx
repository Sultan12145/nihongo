import { useEffect, useMemo, useRef, useState } from 'react'
import JSZip from 'jszip'
import { commit, commitMany, useStudy } from './store'
import type { Book } from './core'
import { dictionaryLookup, dictionaryWord, type DictionaryResult } from './dictionary'
import { allWords } from './exercises'
type CatalogBook={id:string;title:string;author:string;source:string;size:number}
const readings:Record<string,string>={'羅生門':'らしょうもん','鼻':'はな','注文の多い料理店':'ちゅうもんのおおいりょうりてん','蜘蛛の糸':'くものいと','雨ニモマケズ':'あめにもまけず'}
function BookTitle({title}:{title:string}){return readings[title]?<ruby lang="ja">{title}<rt>{readings[title]}</rt></ruby>:<>{title}</>}
export default function Books({go}:{go:(route:string)=>void}){
  const state=useStudy(),[bookId,setBookId]=useState<string|null>(null),[reading,setReading]=useState(false),[position,setPosition]=useState(0),[query,setQuery]=useState(''),[results,setResults]=useState<DictionaryResult[]>([]),[message,setMessage]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false)
  const request=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null)
  const [catalog,setCatalog]=useState<CatalogBook[]>([]),[downloading,setDownloading]=useState(''),[catalogError,setCatalogError]=useState('')
  const books=state.books,book=books.find(b=>b.id===bookId)
  const paragraphs=useMemo(()=>book?.text.split(/\n+/).filter(t=>t.trim())||[],[book?.text])
  const segmenter=useMemo(()=>new Intl.Segmenter('ja',{granularity:'word'}),[])
  const pageSize=6,pages=Math.max(1,Math.ceil(paragraphs.length/pageSize))
  useEffect(()=>()=>request.current?.abort(),[])
  useEffect(()=>{
    const controller=new AbortController()
    fetch('./data/books/catalog.json',{signal:controller.signal}).then(response=>{
      if(!response.ok)throw new Error('Каталог временно недоступен.')
      return response.json() as Promise<CatalogBook[]>
    }).then(data=>{if(!controller.signal.aborted)setCatalog(data)}).catch(e=>{if(!controller.signal.aborted)setCatalogError(String(e))})
    return()=>controller.abort()
  },[])
  function lookup(word:string){
    request.current?.abort()
    const controller=new AbortController()
    request.current=controller
    setQuery(word);setMessage('');setResults([]);setLoading(true);setError('')
    dictionaryLookup(word,'exact',controller.signal).then(result=>{
      if(!controller.signal.aborted){setResults(result);setLoading(false)}
    }).catch(e=>{if(!controller.signal.aborted){setLoading(false);setError(String(e))}})
  }
  async function downloadBook(item:CatalogBook){
    setDownloading(item.id);setError('')
    try {
      const response=await fetch('./data/books/'+encodeURIComponent(item.id)+'.txt')
      if(!response.ok)throw new Error('Не удалось загрузить книгу.')
      const text=await response.text()
      if(!text.trim())throw new Error('В загруженной книге нет текста.')
      commit('book',{id:item.id,title:item.title,description:item.author+' · 青空文庫',text,source:item.source})
      setBookId(item.id);setPosition(state.bookmarks[item.id]||0)
    }catch(error){setError(String(error))}finally{setDownloading('')}
  }
  async function importBook(file:File){setError('');try{if(file.size>20*1024*1024)throw Error('Максимальный размер — 20 МБ. Разделите большую книгу на части.');let text='',title=file.name.replace(/\.[^.]+$/,'')
    if(file.name.toLowerCase().endsWith('.epub')){const zip=await JSZip.loadAsync(file),parser=new DOMParser();const container=zip.file('META-INF/container.xml');if(!container)throw Error('Не найдено описание EPUB');const c=parser.parseFromString(await container.async('text'),'application/xml');const opf=c.querySelector('rootfile')?.getAttribute('full-path');if(!opf||!zip.file(opf))throw Error('Неверный EPUB');const pkg=parser.parseFromString(await zip.file(opf)!.async('text'),'application/xml');title=pkg.getElementsByTagNameNS('*','title')[0]?.textContent||title;const base=opf.includes('/')?opf.slice(0,opf.lastIndexOf('/')+1):'';const items=new Map([...pkg.getElementsByTagName('item')].map(i=>[i.getAttribute('id'),i.getAttribute('href')||'']));const chapters=[];let size=0
      for(const ref of pkg.getElementsByTagName('itemref')){const href=items.get(ref.getAttribute('idref'));if(!href)continue;const path=decodeURIComponent(new URL(href,'https://epub.local/'+base).pathname.slice(1));const item=zip.file(path);if(!item)continue;const html=await item.async('text');size+=html.length;if(size>1_000_000)throw Error('Текст EPUB слишком большой для текущего локального хранилища. Разделите книгу.');const doc=parser.parseFromString(html,'text/html');doc.querySelectorAll('script,style,rt,rp').forEach(x=>x.remove());chapters.push([...doc.querySelectorAll('p,h1,h2,h3')].map(p=>p.textContent).join('\n\n')||doc.body.textContent||'')}text=chapters.join('\n\n')
    }else if(/\.(txt|md)$/i.test(file.name))text=await file.text();else throw Error('Пока поддерживаются TXT и EPUB. Сканы PDF сначала нужно распознать.')
    if(!text.trim())throw Error('В файле не найден текст');if(text.length>1_000_000)throw Error('Слишком большой текст. Разделите книгу на части.')
    const b:Book={id:crypto.randomUUID(),title,description:'Личная книга',text};commit('book',b);setBookId(b.id);setReading(false)
  }catch(e){setError(String(e))}finally{if(input.current)input.current.value=''}}
  function turn(next:number){if(!book)return;const p=Math.max(0,Math.min(next,pages-1));try{commit('bookmark',{id:book.id,position:p});setPosition(p);window.scrollTo(0,0)}catch(e){setError(String(e))}}
  function saveWord(result:DictionaryResult){
    const fromDictionary=dictionaryWord(result,book?.id)
    const word=allWords(state.words).find(w=>w.id===fromDictionary.id || (w.written===fromDictionary.written && w.reading===fromDictionary.reading))
    const id=word?.id||fromDictionary.id
    try {
      commitMany([...(word?[]:[{type:'word' as const,payload:fromDictionary}]),{type:'save',payload:{key:'word:'+id,active:true}},
        ...(bookId?[{type:'book-word' as const,payload:{bookId,key:'word:'+id}}]:[])])
      setMessage('Слово добавлено в «Моё» и в материалы книги.')
    }catch(e){setError(String(e))}
  }
  const bookWords=allWords(state.words).filter(w=>w.bookId===bookId || !!(bookId&&state.bookWords[bookId]?.['word:'+w.id]))
  return <><input ref={input} type="file" accept=".txt,.md,.epub" hidden onChange={e=>{if(e.target.files?.[0])void importBook(e.target.files[0])}}/>
    {!book?<><div className="page-heading"><h1>Книги</h1></div><button className="primary-button" onClick={()=>input.current?.click()}>Загрузить свою книгу (TXT / EPUB)</button>{!!books.length&&<h2>Мои книги</h2>}<div className="book-grid">{books.map(b=><button className="book-card book-button" key={b.id} onClick={()=>{setBookId(b.id);setPosition(state.bookmarks[b.id]||0)}}><div className="book-cover"><strong>本</strong><small>日本語</small></div><div className="book-details"><h2><BookTitle title={b.title}/></h2><p>{b.description}</p><span>Открыть книгу</span></div></button>)}</div><h2>Каталог</h2><div className="book-grid">{catalog.map(item=><div className="book-card catalog-card" key={item.id}><div className="book-details"><h3 aria-label={item.title}><BookTitle title={item.title}/></h3><p>{item.author} · {Math.ceil(item.size/1024)} КБ</p><a href={item.source} target="_blank" rel="noreferrer">Источник 青空文庫</a><div className="chip-row"><button className="primary-button download-book" disabled={!!downloading} onClick={()=>{const local=state.books.find(b=>b.id===item.id);if(local){setBookId(local.id);setPosition(state.bookmarks[local.id]||0)}else void downloadBook(item)}}>{downloading===item.id?'Загрузка…':state.books.some(b=>b.id===item.id)?'Открыть':'Скачать'}</button></div></div></div>)}</div><p role="status">{catalogError}</p></>:!reading?<><button className="text-back" onClick={()=>setBookId(null)}>← Библиотека</button><section className="theory-card"><h1>{book.title}</h1><p>{book.description}</p>{book.source&&<p><a href={book.source} target="_blank" rel="noreferrer">Источник текста</a></p>}<p>Страница {position+1} из {pages} · {Math.round((position+1)/pages*100)}%</p><button className="primary-button" onClick={()=>setReading(true)}>Читать</button><h2>Слова этой книги</h2>{bookWords.map(w=><p key={w.id}><button className="example-token" onClick={()=>go('words?id='+encodeURIComponent(w.id))}><ruby>{w.written}<rt>{w.reading}</rt></ruby> — {w.meanings.join('; ')}</button></p>)}{!bookWords.length&&<p>Сохраните слово во время чтения — оно появится здесь.</p>}</section></>:<><button className="text-back" onClick={()=>{setReading(false);setQuery('')}}>← К книге</button><div className="reader-tools"><b>{book.title}</b><button className="chip" onClick={()=>{const selected=window.getSelection()?.toString().trim();if(selected)lookup(selected);else setMessage('Выделите слово или фразу в тексте.')}}>Найти выделенное</button></div><article className="reader-page"><h1>{book.title}</h1>{paragraphs.slice(position*pageSize,(position+1)*pageSize).map((p,i)=><p key={i}>{[...segmenter.segment(p)].map((token,j)=>token.isWordLike?<button key={j} onClick={()=>lookup(token.segment)}>{token.segment}</button>:<span key={j}>{token.segment}</span>)}</p>)}</article><div className="reader-nav"><button disabled={position===0} onClick={()=>turn(position-1)}>← Назад</button><span>{position+1} / {pages}</span><button disabled={position>=pages-1} onClick={()=>turn(position+1)}>Далее →</button></div></>}
    {query&&<aside className="dictionary-pop"><button aria-label="Закрыть словарь" onClick={()=>{setQuery('');request.current?.abort();setLoading(false)}}>×</button><form onSubmit={e=>{e.preventDefault();lookup(query)}}><label>Словарь<input value={query} onChange={e=>setQuery(e.target.value)}/></label><button className="add-word">Найти</button></form>{loading?<p>Загрузка словаря…</p>:results.length?results.map(r=><div className="dictionary-result" key={r.id}><h3>{r.matched}</h3><span>{r.reading} · {r.lang==='rus'?'русский':'английский'}</span><p>{r.meanings.join('; ')}</p><button className="add-word" onClick={()=>saveWord(r)}>Сохранить в «Моё»</button><button className="chip" onClick={()=>go('words?q='+encodeURIComponent(r.forms[0]))}>Открыть в словаре</button></div>):<p>Запись не найдена. Попробуйте словарную форму или выделите слово целиком. Имена могут отсутствовать.</p>}<small>JMdict · EDRDG · CC BY-SA 4.0</small></aside>}<p role="status">{message}</p><p role="alert">{error}</p>
  </>
}
