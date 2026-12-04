import { levels, levelOf } from './grammarLevels'
import { loadKanji } from './kanjiSource'
import { useEffect, useMemo, useState } from 'react'
import { grammar as builtinGrammar } from './data'
import { allKanji, allWords } from './exercises'
import { dictionaryLookup, dictionaryWord, type DictionaryResult } from './dictionary'
import { commit, commitMany, useStudy } from './store'
import { Japanese } from './Japanese'
import type { Category } from './core'
import type { KanjiCard, VocabularyCard } from './types'

type Go = (route: string) => void
const categoryNames = { word: 'Слова', kanji: 'Кандзи', grammar: 'Грамматика' }
const views = { word: 'words', kanji: 'kanji', grammar: 'grammar' }
declare global { interface Window { nihongoReading:{ normalized:(text:string)=>string; romanReading:(text:string)=>string } } }
const {normalized:normalize,romanReading}=window.nihongoReading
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
    <button className="primary-button save-item" aria-pressed={saved} onClick={changeSaved}>{saved?'✓ В «Моём»':'＋ В «Моё»'}</button>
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
    <Save studyKey={'word:'+word.id} word={word}/><p>{word.meanings.join(' · ')}</p>{word.note&&<p>{word.note}</p>}
    {word.etymology&&<><h3>Происхождение и состав</h3><p>{word.etymology}</p></>}
    {word.examples.map(ex=><p className="grammar-example" key={ex.japanese}><Japanese text={ex.japanese}/><br/>{ex.translation}</p>)}
    {examples.map(ex=><p className="grammar-example" key={ex.japanese}><Japanese text={ex.japanese}/><br/>{ex.translation}<br/><a href={ex.source} target="_blank" rel="noreferrer">Tatoeba · пример и авторство</a></p>)}
    <div className="chip-row">{[...new Set([...word.written].filter(char=>/\p{Script=Han}/u.test(char)))].map(char=><button key={char} className="chip" onClick={()=>go('kanji?q='+encodeURIComponent(char))}>{char}</button>)}</div>
  </article>
}

function ResultRow({title,reading,meaning,open,toggle,children}:{title:string;reading?:string;meaning:string;open:boolean;toggle:()=>void;children:React.ReactNode}){
  return <section className="result-row"><button type="button" className="result-toggle" aria-expanded={open} onClick={toggle}>
    <strong lang="ja">{title}</strong>{reading&&<small lang="ja">{reading}</small>}<span>{meaning}</span><i aria-hidden="true">{open?'−':'＋'}</i></button>
    {open&&<div className="result-reveal"><div>{children}</div></div>}
  </section>
}

export function WordReference({go,id,initialQuery=''}:{go:Go;id?:string;initialQuery?:string}) {
  const state=useStudy()
  const [query,setQuery]=useState(initialQuery)
  const {results,status}=useLookup(query,'search')
  const [selected,setSelected]=useState<string|undefined>(id)
  const local=allWords(state.words)
  const kana=romanReading(normalize(query.trim()))
  const entries = query.trim() ? local.filter(word=>matches(query,[word.written,word.reading,...word.meanings]) || (kana && normalize(word.reading).includes(kana))) : local.filter(w=>w.id===id)
  const rows=[...entries.slice(0,30).map(word=>({word,title:word.written})),...results.filter(result=>!entries.some(word=>word.id==='jmdict-'+result.id || (word.written===result.forms[0]&&word.reading===result.reading))).map(result=>({word:dictionaryWord(result),title:result.forms.join('・')}))]
  return <><div className="page-heading"><h1>Словарь</h1></div>
    <div className="editor-form"><label>Написание, кана, ромадзи или перевод (русский / English)<input type="search" value={query} onChange={event=>{setQuery(event.target.value);setSelected(undefined)}} onKeyDown={event=>{if(event.key==='Escape'){setQuery('');setSelected(undefined)}}}/></label></div>
    <div className="chip-row"><button className="chip" onClick={()=>go('cards?category=word&mode=learn')}>Новые карточки</button><button className="chip" onClick={()=>go('cards?category=word&mode=due')}>Повторить</button></div>
    <div className="result-list">{rows.map(({word,title})=><ResultRow key={word.id} title={title} reading={word.reading} meaning={word.meanings.join(' · ')} open={selected===word.id} toggle={()=>setSelected(selected===word.id?undefined:word.id)}><WordArticle word={word} go={go}/></ResultRow>)}</div>
    <p role="status">{status}</p><small>JMdict · EDRDG · CC BY-SA 4.0</small>
  </>
}

function KanjiArticle({card,go}:{card:KanjiCard;go:Go}) {
  const {results,status}=useLookup(card.character,'kanji')
  return <article className="theory-card"><h2 className="article-kanji" lang="ja">{card.character}</h2><Save studyKey={'kanji:'+card.id} kanji={card}/><p>{card.meanings.join(' · ')}{card.language==='en'?' (английский)':''}</p>
    {!!card.russian?.length&&<p>Русские словарные значения · {card.russian.join(' · ')}</p>}<p>Онные чтения · {card.onyomi.join('・') || '—'}</p><p>Кунные чтения · {card.kunyomi.join('・') || '—'}</p><p>Черт · {card.strokes || '—'}{card.radical?' · Ключ № '+card.radical:''}</p>
    {card.etymology&&<><h3>Происхождение и состав</h3><p>{card.etymology}</p></>}
    
    <div className="chip-row"><button className="primary-button" onClick={()=>go('writing?character='+encodeURIComponent(card.character))}>Порядок черт и письмо</button></div>
    <h3>Слова с этим знаком</h3>
    <div className="topic-list">
      {card.examples.map(w=><button key={w.word} onClick={()=>go('words?q='+encodeURIComponent(w.word))}>{w.word} · {w.reading} · {w.translation}</button>)}
      {results.filter(w=>!card.examples.some(ex=>w.forms.includes(ex.word))).slice(0,12).map(w=><button key={w.id} onClick={()=>go('words?q='+encodeURIComponent(w.forms[0]))}>{w.forms[0]} · {w.reading} · {w.meanings[0]}</button>)}
    </div><p role="status">{status}</p>
  </article>
}

export function KanjiReference({go,id,initialQuery=''}:{go:Go;id?:string;initialQuery?:string}) {
  const state=useStudy(),[query,setQuery]=useState(initialQuery),[external,setExternal]=useState<KanjiCard[]>([]),[error,setError]=useState(''),[selected,setSelected]=useState<string|undefined>(id)
  useEffect(()=>{let mounted=true;loadKanji().then(data=>{if(mounted)setExternal(data)}).catch(e=>{if(mounted)setError(String(e))});return()=>{mounted=false}},[])
  const [limit,setLimit]=useState(35)
  const index=useMemo(()=>{
    const local=allKanji(state.kanji)
    const source=new Map(external.map(card=>[card.character,card]))
    const combined=local.map(card=>{
      const other=source.get(card.character)
      source.delete(card.character)
      return other?{...card,onyomi:[...new Set([...card.onyomi,...other.onyomi])],kunyomi:[...new Set([...card.kunyomi,...other.kunyomi])]}:card
    })
    return [...combined,...source.values()].map(card=>({card,
      readings:[...card.onyomi,...card.kunyomi].map(label=>({label,kana:normalize(label).replace(/[.‐-]/g,'')})),
      meanings:[...card.meanings,...(card.russian||[])].map(normalize)}))
  },[state.kanji,external])
  const entries=useMemo(()=>{
    const term=normalize(query.trim()), kana=romanReading(term)||term
    const hits:{card:KanjiCard;score:number;reading?:string}[]=[]
    for(const {card,readings,meanings} of index){
      if(!term){if(card.id===id)hits.push({card,score:0});continue}
      const exact=readings.find(r=>r.kana===kana)
      const part=exact || readings.find(r=>r.kana.startsWith(kana)) || readings.find(r=>r.kana.includes(kana))
      const score=card.character===term?0:exact?1:meanings.includes(term)?2:part?3:meanings.some(m=>m.startsWith(term))?4:meanings.some(m=>m.includes(term))?5:6
      if(score<6)hits.push({card,score,reading:part?.label})
    }
    return hits.sort((a,b)=>a.score-b.score)
  },[index,query,id])
  return <><div className="page-heading"><h1>Кандзи</h1></div>
    <div className="editor-form"><label>Знак, чтение (кана или ромадзи) или значение<input type="search" value={query} onChange={event=>{setQuery(event.target.value);setSelected(undefined);setLimit(35)}}/></label></div>
    <div className="chip-row"><button className="chip" onClick={()=>go('cards?category=kanji&mode=learn')}>Новые карточки</button><button className="chip" onClick={()=>go('cards?category=kanji&mode=due')}>Повторить</button></div>
    <div className="result-list">{entries.slice(0,limit).map(({card,reading})=><ResultRow key={card.id} title={card.character} reading={[...new Set([reading,...card.onyomi,...card.kunyomi].filter(Boolean))].slice(0,2).join('・')} meaning={card.meanings.slice(0,3).join(' · ')} open={selected===card.id} toggle={()=>setSelected(selected===card.id?undefined:card.id)}><KanjiArticle card={card} go={go}/></ResultRow>)}</div>
    {entries.length>limit&&<button className="chip" onClick={()=>setLimit(n=>n+35)}>Показать ещё</button>}
    {query&&!entries.length&&!error&&<p>{external.length?'Совпадений нет.':'Загрузка базы кандзи…'}</p>}
    <p role="status">{error}</p><small>KANJIDIC2 · EDRDG · CC BY-SA 4.0</small>
  </>
}

export function GrammarReference({go,id}:{go:Go;id?:string}) {
  const grammar=[...builtinGrammar,...useStudy().grammar]
  const [query,setQuery]=useState('')
  const [selected,setSelected]=useState(id)
  const [level,setLevel]=useState('')
  const filtered=grammar.filter(g=>(!level||levelOf.get(g.id)===level)&&matches(query,[g.title,g.explanation,g.formation,levelOf.get(g.id)||'',...(g.aliases||[])]))
  const groups=[...levels,'Без уровня'].map(label=>({label,items:filtered.filter(g=>(levelOf.get(g.id)||'Без уровня')===label)})).filter(group=>group.items.length)
  const point=filtered.find(g=>g.id===selected) ?? groups[0]?.items[0]
  const segmenter = new Intl.Segmenter('ja',{granularity:'word'})
  return <><div className="page-heading"><h1>Грамматика</h1></div>
    <div className="editor-form"><label>Конструкция или русское значение<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label></div>
    <div className="chip-row"><label className="level-filter">Учебный уровень <select value={level} onChange={event=>setLevel(event.target.value)}><option value="">Все уровни</option>{levels.map(l=><option key={l}>{l}</option>)}</select></label></div><div className="two-column grammar-layout"><div className="topic-list">{groups.map(group=><section key={group.label}><h3 className="grammar-group">{group.label}</h3>{group.items.map(g=><button className={point?.id===g.id?'selected':''} key={g.id} onClick={()=>setSelected(g.id)}>{g.title}</button>)}</section>)}</div>
    {point?<article className="theory-card" key={point.id}><small>{levelOf.get(point.id)}</small><h2>{point.title}</h2><Save studyKey={'grammar:'+point.id}/><p>{point.explanation}</p><div className="formula"><span>ОБРАЗОВАНИЕ</span><strong>{point.formation}</strong></div>
      {point.examples.map(ex=><div className="grammar-example" key={ex.japanese}><p lang="ja">{[...segmenter.segment(ex.japanese)].map((part,i)=>part.isWordLike?<button key={i} className="example-token" onClick={()=>go('words?q='+encodeURIComponent(part.segment))}>{part.segment}</button>:part.segment)}</p><p>{ex.translation}</p></div>)}
      {!!point.related?.length&&<div className="chip-row">{point.related.map(g=> <button key={g} className="chip" onClick={()=>go(link('grammar',g))}>{grammar.find(p=>p.id===g)?.title || g}</button>)}</div>}
      {["te-miru","te-oku","te-aru","te-iru","te-kuru","te-iku","volitional-to-suru"].includes(point.id)&&<p><a href={'https://guidetojapanese.org/learn/grammar/'+(['te-miru','volitional-to-suru'].includes(point.id)?'try':'teform')} target="_blank" rel="noreferrer">Подробнее у Tae Kim</a></p>}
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
    grammar:[...builtinGrammar,...state.grammar].map(g=>({id:g.id,label:g.title,detail:g.formation})),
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
