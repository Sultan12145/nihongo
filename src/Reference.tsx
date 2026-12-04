import { levels, levelOf } from './grammarLevels'
import { loadKanji } from './kanjiSource'
import { useEffect, useState } from 'react'
import { grammar } from './data'
import { allKanji, allWords } from './exercises'
import { dictionaryLookup, dictionaryWord, type DictionaryResult } from './dictionary'
import { commit, commitMany, useStudy } from './store'
import { Japanese } from './Japanese'
import type { Category } from './core'
import type { KanjiCard, VocabularyCard } from './types'

type Go = (route: string) => void
const categoryNames = { word: 'Слова', kanji: 'Кандзи', grammar: 'Грамматика' }
const views = { word: 'words', kanji: 'kanji', grammar: 'grammar' }
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-0x60))
const matches = (query: string, values: string[]) => values.some(value => normalize(value).includes(normalize(query.trim())))
const link = (category: Category, id: string) => views[category] + '?id=' + encodeURIComponent(id)

function useLookup(query: string, mode: 'kanji' | 'search') {
  const [results, setResults] = useState<DictionaryResult[]>([])
  const [status, setStatus] = useState('')
  useEffect(() => {
    setResults([])
    setStatus('')
    if(!query.trim()) return
    const controller = new AbortController()
    setStatus('Поиск…')
    const timer = setTimeout(() => {
      dictionaryLookup(query,mode,controller.signal).then(result => {
        if(controller.signal.aborted) return
        setResults(result)
        setStatus(result.length ? '' : 'В JMdict совпадений нет.')
      }).catch(e => { if(!controller.signal.aborted) setStatus(String(e)) })
    },250)
    return () => { clearTimeout(timer); controller.abort() }
  },[query,mode])
  return {results,status}
}


function Save({studyKey, word, kanji}: {studyKey: string; word?: VocabularyCard; kanji?: KanjiCard}) {
  const state = useStudy()
  const [collection, setCollection] = useState('')
  const [message,setMessage] = useState('')
  const saved = !!state.saved[studyKey]
  const payloads = [
    ...(word && !allWords(state.words).some(w=>w.id===word.id) ? [{type:'word' as const,payload:word}] : []),
    ...(kanji && !allKanji(state.kanji).some(k=>k.id===kanji.id) ? [{type:'kanji' as const,payload:kanji}] : []),
  ]
  function changeSaved(){
    try { commitMany([...payloads,{type:'save',payload:{key:studyKey,active:!saved}}]);setMessage(saved?'Удалено из «Моего».':'Сохранено в «Моё».') }
    catch (error) { setMessage(String(error)) }
  }
  function changeMember(){
    const item = state.collections[collection]
    if(!item) return
    const active = !item.keys[studyKey]
    try {
      commitMany([...payloads,...(active?[{type:'save' as const,payload:{key:studyKey,active:true}}]:[]),
        {type:'member',payload:{id:collection,key:studyKey,active}}])
      setMessage(active?'Добавлено в подборку.':'Удалено из подборки.')
    }catch(error){setMessage(String(error))}
  }
  return <div className="chip-row">
    <button className="chip" aria-pressed={saved} onClick={changeSaved}>{saved?'Убрать из «Моего»':'Сохранить в «Моё»'}</button>
    {!!Object.keys(state.collections).length && <><select aria-label="Подборка" value={collection} onChange={event=>setCollection(event.target.value)}>
      <option value="">Выбрать подборку</option>{Object.values(state.collections).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </select><button className="chip" disabled={!collection} onClick={changeMember}>{state.collections[collection]?.keys[studyKey]?'Убрать из подборки':'Добавить в подборку'}</button></>}
    <span role="status">{message}</span>
  </div>
}

function WordArticle({word,go}: {word:VocabularyCard;go:Go}) {
  type Example = {japanese:string;translation:string;source:string}
  const [examples,setExamples]=useState<Example[]>([])
  useEffect(()=>{
    const id=word.id.match(/^jmdict-(\d+)$/)?.[1]
    if(!id)return
    const controller=new AbortController()
    fetch('./data/examples/'+id.slice(-2).padStart(2,'0')+'.json',{signal:controller.signal}).then(response=>{
      if(!response.ok)return {}
      return response.json() as Promise<Record<string,Example[]>>
    }).then((entries: Record<string, Example[]>)=>{if(!controller.signal.aborted)setExamples(entries[id]||[])}).catch(()=>undefined)
    return()=>controller.abort()
  },[word.id])
  return <article className="theory-card"><h2><ruby>{word.written}<rt>{word.reading}</rt></ruby></h2>
    <p>{word.meanings.join(' · ')}</p>{word.note&&<p>{word.note}</p>}
    {word.etymology&&<><h3>Происхождение и состав</h3><p>{word.etymology}</p></>}
    {word.examples.map(ex=><p className="grammar-example" key={ex.japanese}><Japanese text={ex.japanese}/><br/>{ex.translation}</p>)}
    {examples.map(ex=><p className="grammar-example" key={ex.japanese}><Japanese text={ex.japanese}/><br/>{ex.translation}<br/><a href={ex.source} target="_blank" rel="noreferrer">Tatoeba · пример и авторство</a></p>)}
    <div className="chip-row">{[...new Set([...word.written].filter(char=>/\p{Script=Han}/u.test(char)))].map(char=><button key={char} className="chip" onClick={()=>go('kanji?q='+encodeURIComponent(char))}>{char}</button>)}</div>
    <Save studyKey={'word:'+word.id} word={word}/>
  </article>
}

export function WordReference({go,id,initialQuery=''}:{go:Go;id?:string;initialQuery?:string}) {
  const state=useStudy()
  const [query,setQuery]=useState(initialQuery)
  const {results,status}=useLookup(query,'search')
  const [selected,setSelected]=useState<VocabularyCard>()
  const local=allWords(state.words)
  const entries = local.filter(word=>matches(query,[word.written,word.reading,...word.meanings]))
  const display=selected ?? local.find(w=>w.id===id)
  return <><div className="page-heading"><h1>Словарь</h1></div>
    <div className="editor-form"><label>Написание, кана, ромадзи или перевод (русский / English)<input type="search" value={query} onChange={event=>{setQuery(event.target.value);setSelected(undefined)}} onKeyDown={event=>{if(event.key==='Escape'){setQuery('');setSelected(undefined)}}}/></label></div>
    <div className="chip-row"><button className="chip" onClick={()=>go('cards?category=word&mode=learn')}>Новые карточки</button><button className="chip" onClick={()=>go('cards?category=word&mode=due')}>Повторить</button></div>
    {display&&<WordArticle key={display.id} word={display} go={go}/>}
    <div className="topic-list">{entries.slice(0,30).map(word=><button key={word.id} className={display?.id===word.id?'selected':''} onClick={()=>setSelected(word)}><b>{word.written} · {word.reading}</b><span>{word.meanings.join(' · ')}</span></button>)}
    {results.filter(result=>!entries.some(word=>word.id==='jmdict-'+result.id || (word.written===result.forms[0]&&word.reading===result.reading))).map(result=><button key={result.id} onClick={()=>setSelected(dictionaryWord(result))}><b>{result.forms.join('・')} · {result.reading}</b><span>{result.meanings.join(' · ')}</span></button>)}</div>
    <p role="status">{status}</p><small>JMdict · EDRDG · CC BY-SA 4.0</small>
  </>
}

function KanjiArticle({card,go}:{card:KanjiCard;go:Go}) {
  const {results,status}=useLookup(card.character,'kanji')
  return <article className="theory-card"><h2 className="japanese">{card.character}</h2><p>{card.meanings.join(' · ')}{card.language==='en'?' (английский)':''}</p>
    {!!card.russian?.length&&<p>Русские словарные значения · {card.russian.join(' · ')}</p>}<p>Онные чтения · {card.onyomi.join('・') || '—'}</p><p>Кунные чтения · {card.kunyomi.join('・') || '—'}</p><p>Черт · {card.strokes || '—'}{card.radical?' · Ключ № '+card.radical:''}</p>
    {card.etymology&&<><h3>Происхождение и состав</h3><p>{card.etymology}</p></>}
    <Save studyKey={'kanji:'+card.id} kanji={card}/>
    <div className="chip-row"><button className="primary-button" onClick={()=>go('writing?character='+encodeURIComponent(card.character))}>Порядок черт и письмо</button></div>
    <h3>Слова с этим знаком</h3>
    <div className="topic-list">
      {card.examples.map(w=><button key={w.word} onClick={()=>go('words?q='+encodeURIComponent(w.word))}>{w.word} · {w.reading} · {w.translation}</button>)}
      {results.filter(w=>!card.examples.some(ex=>w.forms.includes(ex.word))).slice(0,12).map(w=><button key={w.id} onClick={()=>go('words?q='+encodeURIComponent(w.forms[0]))}>{w.forms[0]} · {w.reading} · {w.meanings[0]}</button>)}
    </div><p role="status">{status}</p>
  </article>
}

export function KanjiReference({go,id,initialQuery=''}:{go:Go;id?:string;initialQuery?:string}) {
  const state=useStudy(),[query,setQuery]=useState(initialQuery),[external,setExternal]=useState<KanjiCard[]>([]),[error,setError]=useState(''),[selected,setSelected]=useState<KanjiCard>()
  useEffect(()=>{let mounted=true;loadKanji().then(data=>{if(mounted)setExternal(data)}).catch(e=>{if(mounted)setError(String(e))});return()=>{mounted=false}},[])
  const local=allKanji(state.kanji)
  const curated = new Set(local.map(card=>card.character))
  const library = [...local, ...external.filter(card=>!curated.has(card.character))]
  const entries=(query.trim()?library.filter(card=>matches(query,[card.character,...card.meanings,...(card.russian||[]),...[...card.onyomi,...card.kunyomi].map(r=>r.replaceAll('.','').replaceAll('-',''))])):local).slice(0,35)
  const display=selected ?? library.find(card=>card.id===id) ?? entries.find(card=>card.character===query.trim())
  return <><div className="page-heading"><h1>Кандзи</h1></div>
    <div className="editor-form"><label>Знак, чтение или значение<input type="search" value={query} onChange={event=>{setQuery(event.target.value);setSelected(undefined)}}/></label></div>
    <div className="chip-row"><button className="chip" onClick={()=>go('cards?category=kanji&mode=learn')}>Новые карточки</button><button className="chip" onClick={()=>go('cards?category=kanji&mode=due')}>Повторить</button></div>
    {display&&<KanjiArticle key={display.id} card={display} go={go}/>}
    <div className="topic-list">{entries.map(card=><button key={card.id} onClick={()=>setSelected(card)}><b>{card.character}</b><span>{card.meanings.slice(0,3).join(' · ')}</span></button>)}</div>
    {query&&!entries.length&&!error&&<p>{external.length?'Совпадений нет.':'Загрузка базы кандзи…'}</p>}
    <p role="status">{error}</p><small>KANJIDIC2 · EDRDG · CC BY-SA 4.0</small>
  </>
}

export function GrammarReference({go,id}:{go:Go;id?:string}) {
  const [query,setQuery]=useState('')
  const [selected,setSelected]=useState(id)
  const [level,setLevel]=useState('')
  const filtered=grammar.filter(g=>(!level||levelOf.get(g.id)===level)&&matches(query,[g.title,g.explanation,g.formation,levelOf.get(g.id)||'',...(g.aliases||[])]))
  const point= filtered.find(g=>g.id===selected) ?? filtered[0]
  const segmenter = new Intl.Segmenter('ja',{granularity:'word'})
  return <><div className="page-heading"><h1>Грамматика</h1></div>
    <div className="editor-form"><label>Конструкция или русское значение<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label></div>
    <div className="chip-row"><label>Учебный уровень <select value={level} onChange={event=>setLevel(event.target.value)}><option value="">Все уровни</option>{levels.map(l=><option key={l}>{l}</option>)}</select></label><span>{filtered.length} статей</span></div><div className="two-column grammar-layout"><div className="topic-list">{filtered.map(g=><button className={point?.id===g.id?'selected':''} key={g.id} onClick={()=>setSelected(g.id)}>{g.title}</button>)}</div>
    {point?<article className="theory-card" key={point.id}><small>{levelOf.get(point.id)}</small><h2>{point.title}</h2><p>{point.explanation}</p><div className="formula"><span>ОБРАЗОВАНИЕ</span><strong>{point.formation}</strong></div>
      {point.examples.map(ex=><div className="grammar-example" key={ex.japanese}><p lang="ja">{[...segmenter.segment(ex.japanese)].map((part,i)=>part.isWordLike?<button key={i} className="example-token" onClick={()=>go('words?q='+encodeURIComponent(part.segment))}>{part.segment}</button>:part.segment)}</p><p>{ex.translation}</p></div>)}
      {!!point.related?.length&&<div className="chip-row">{point.related.map(g=> <button key={g} className="chip" onClick={()=>go(link('grammar',g))}>{grammar.find(p=>p.id===g)?.title || g}</button>)}</div>}
      {["te-miru","te-oku","te-aru","te-iru","te-kuru","te-iku","volitional-to-suru"].includes(point.id)&&<p><a href={'https://guidetojapanese.org/learn/grammar/'+(['te-miru','volitional-to-suru'].includes(point.id)?'try':'teform')} target="_blank" rel="noreferrer">Подробнее у Tae Kim</a></p>}<Save studyKey={'grammar:'+point.id}/>
      <div className="chip-row"><button className="primary-button" onClick={()=>go('practice?filter=grammar:'+point.id)}>Решить упражнения</button><button className="chip" onClick={()=>go('practice?mode=grammar-due')}>Повторить по расписанию</button></div>
    </article>:<p>Конструкция не найдена.</p>}</div>
  </>
}

export function Mine({go}:{go:Go}) {
  const state=useStudy()
  const [category,setCategory]=useState<Category>('word'),[selected,setSelected]=useState('saved'),[name,setName]=useState(''),[error,setError]=useState('')
  const chosen=state.collections[selected]
  const keys=chosen?.keys??state.saved
  const materials={
    word:allWords(state.words).map(w=>({id:w.id,label:w.written,detail:w.meanings.join(' · ')})),
    kanji:allKanji(state.kanji).map(k=>({id:k.id,label:k.character,detail:k.meanings.join(' · ')})),
    grammar:grammar.map(g=>({id:g.id,label:g.title,detail:g.formation})),
  }
  function create(event: React.FormEvent) {
    event.preventDefault()
    if(!name.trim())return
    const id=crypto.randomUUID()
    try { commit('collection',{id,name:name.trim()});setSelected(id);setName('');setError('') }
    catch(error){setError(String(error))}
  }
  return <><div className="page-heading"><h1>Моё</h1></div>
    <form className="editor-form" onSubmit={create}><label>Новая подборка<input value={name} onChange={e=>setName(e.target.value)} maxLength={70} required/></label><button className="chip">Создать</button></form>
    <div className="editor-form"><label>Материалы<select value={selected} onChange={e=>setSelected(e.target.value)}>
      <option value="saved">Всё сохранённое</option>{Object.values(state.collections).map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
    </select></label></div>
    <div className="chip-row">{(Object.keys(categoryNames) as Category[]).map(id=><button key={id} className={'chip'+(category===id?' active':'')} aria-pressed={category===id} onClick={()=>setCategory(id)}>{categoryNames[id]}</button>)}
      <button className="primary-button" disabled={!Object.values(keys).some(Boolean)} onClick={()=>go('practice?mode=collection&filter='+selected)}>Смешанный тест</button>{!chosen&&category!=='grammar'&&<button className="chip" onClick={()=>go('cards?mode=learn&category='+category)}>Новые карточки</button>}
    </div>
    <div className="topic-list">{materials[category].filter(item=>keys[category+':'+item.id]).map(item=><button key={item.id} onClick={()=>go(link(category,item.id))}><b>{item.label}</b><span>{item.detail}</span></button>)}</div>
    {!materials[category].some(item=>keys[category+':'+item.id])&&<p>Здесь появятся материалы, сохранённые в справочнике.</p>}<p role="alert">{error}</p>
  </>
}
