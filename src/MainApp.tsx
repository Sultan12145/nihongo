import { useEffect, useState } from 'react'
import { Home, Bookmark, Languages, PenLine, BookOpen, Edit3, BarChart3, Settings, Menu, X, Brain, Sparkles, ChevronRight } from 'lucide-react'
import { grammar } from './data'
import { allWords, allKanji } from './exercises'
import { commit, currentOwner, getState, importLegacy, persistEvents, useStudy } from './store'
import { dayKey, dueKeys, streak, validEvent } from './core'
import { Cards, Practice } from './Study'
import { WordReference, KanjiReference, GrammarReference, Mine } from './Reference'
import KanjiBoard from './KanjiBoard'
import Books from './Books'
import { UpdateSettings } from './UpdateSettings'

import Editor from './MaterialEditor'
import ThemeSwitch from './ThemeSwitch'

importLegacy()
const nav=[['home','Сегодня',Home],['mine','Моё',Bookmark],['words','Слова',Brain],['grammar','Грамматика',Languages],['kanji','Кандзи',PenLine],['books','Книги',BookOpen],['editor','Редактор',Edit3],['progress','Прогресс',BarChart3],['settings','Настройки',Settings]] as const
function route(){const raw=window.location.hash.replace(/^#\//,'');return raw.includes('access_token=')?'settings':raw||'home'}
export default function App(){
  const state=useStudy(),[path,setPath]=useState(route),[menu,setMenu]=useState(false),[,tick]=useState(0)
  const [view,search='']=path.split('?'),params=new URLSearchParams(search)
  useEffect(()=>{const update=()=>setPath(route());window.addEventListener('hashchange',update);const timer=setInterval(()=>tick(n=>n+1),30000);return()=>{window.removeEventListener('hashchange',update);clearInterval(timer)}},[])
  useEffect(()=>{if(!menu)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMenu(false);document.querySelector<HTMLButtonElement>('.menu-button')?.focus()}};window.addEventListener('keydown',close);document.querySelector<HTMLButtonElement>('.close-menu')?.focus();return()=>window.removeEventListener('keydown',close)},[menu])
  function go(next:string){window.location.hash=`/${next}`;setPath(next);setMenu(false);window.scrollTo(0,0)}
  const due=dueKeys(state,'').length
  return <div className="app-shell"><aside id="navigation" inert={!menu} className={menu?'sidebar open':'sidebar'}><div className="brand" onClick={()=>go('home')}><div className="brand-mark">日</div><div><strong>日本語</strong></div></div><button className="close-menu" aria-label="Закрыть меню" onClick={()=>setMenu(false)}><X/></button><nav>{nav.map(([id,label,Icon])=><button key={id} className={view===id?'nav-item active':'nav-item'} onClick={()=>go(id)}><Icon size={19}/><span>{label}</span>{id==='home'&&due>0&&<span className="nav-badge">{due}</span>}</button>)}</nav></aside>{menu&&<button className="backdrop" onClick={()=>setMenu(false)} aria-label="Закрыть меню"/>}
    <main inert={menu}><header className="topbar"><button className="menu-button" aria-controls="navigation" aria-expanded={menu} aria-label="Открыть меню" onClick={()=>setMenu(true)}><Menu/></button><div className="mobile-title">日本語</div><div className="top-actions"><ThemeSwitch/></div></header><div className="page" key={`${currentOwner()}-${path}`}>
      {view==='home'?<Dashboard go={go}/>:view==='mine'?<Mine go={go}/>:view==='lessons'||view==='lesson'?<GrammarReference go={go}/>:view==='words'?<WordReference go={go} id={params.get('id')||undefined} initialQuery={params.get('q')||''}/>:view==='cards'?<Cards category={params.get('category')==='kanji'?'kanji':'word'} mode={params.get('mode')==='learn'?'learn':'due'} onClose={()=>go('home')}/>:view==='practice'?<Practice mode={params.get('mode')==='collection'?'collection':params.get('mode')==='daily'?'daily':params.get('mode')==='demo'?'demo':params.get('mode')==='grammar-due'?'grammar-due':'practice'} filter={params.get('filter')||undefined} onClose={()=>go('home')}/>:view==='grammar'?<GrammarReference go={go} id={params.get('id')||undefined}/>:view==='kanji'?<KanjiReference go={go} id={params.get('id')||undefined} initialQuery={params.get('q')||''}/>:view==='writing'?<KanjiBoard initialCharacter={params.get('character')||undefined}/>:view==='books'?<Books go={go}/>:view==='editor'?<Editor/>:view==='progress'?<Progress/>:view==='settings'?<SettingsPage/>:<Dashboard go={go}/>}
    </div></main></div>
}
function Heading({title,subtitle}:{title:string;subtitle:string}){return <div className="page-heading"><h1>{title}</h1><p>{subtitle}</p></div>}
function Dashboard({go}:{go:(s:string)=>void}){
  const state=useStudy(),today=dayKey(),reviewed=state.reviews.filter(r=>dayKey(new Date(r.at))===today).length,percent=state.goal?Math.min(100,reviewed/state.goal*100):0
  const tasks=[{label:'Слова',category:'word',subtitle:'Повторить изученную лексику',icon:<Brain/>},{label:'Кандзи',category:'kanji',subtitle:'Повторить значения и чтения',icon:<span>漢</span>},{label:'Грамматика',category:'grammar',subtitle:'Закрепить правила в упражнениях',icon:<Languages/>}]
  return <><section className="welcome"><div><h1>おかえりなさい</h1></div>{state.goal>0&&<div className="goal-ring" style={{'--progress':`${percent*3.6}deg`} as React.CSSProperties}><div><strong>{reviewed}</strong><span>из {state.goal}</span></div></div>}</section>
    <section className="section-block"><div className="section-title"><div><h2>Повторить сегодня</h2></div></div><div className="task-grid">{tasks.map(t=><button className="task-card" key={t.category} onClick={()=>go(t.category==='grammar'?'practice?mode=grammar-due':`cards?category=${t.category}&mode=due`)}><div className="task-icon">{t.icon}</div><div className="task-copy"><h3>{t.label}</h3></div><div className="task-count">{dueKeys(state,`${t.category}:`).length}</div><ChevronRight/></button>)}<button className="task-card wide" onClick={()=>go('practice?mode=daily')}><div className="task-icon test-icon"><Sparkles/></div><div className="task-copy"><h3>Ежедневный тест</h3></div><ChevronRight/></button></div></section>
    <div className="chip-row"><button className="primary-button" onClick={()=>go('mine')}>Открыть сохранённое</button><button className="chip" onClick={()=>go('practice?mode=demo')}>Пробная контрольная по всем разделам</button><button className="chip" onClick={()=>go('settings')}>Настроить цель</button></div>
  </>
}
function Progress(){const state=useStudy(),correct=state.reviews.filter(r=>r.grade>1).length;return <><div className="page-heading"><h1>Ваш прогресс</h1></div><div className="stat-grid"><div><span>Ответов</span><b>{state.reviews.length}</b></div><div><span>Вспомнили / верно</span><b>{state.reviews.length?`${Math.round(correct/state.reviews.length*100)}%`:'—'}</b></div><div><span>Начато элементов</span><b>{Object.keys(state.cards).length}</b></div><div><span>Серия дней</span><b>{streak(state)}</b></div></div><div className="theory-card"><h2>Расписание повторений</h2>{Object.entries(state.cards).map(([key,card])=><div className="grammar-example" key={key}><b>{key.startsWith('word:')?allWords(state.words).find(w=>`word:${w.id}`===key)?.written:key.startsWith('kanji:')?allKanji(state.kanji).find(k=>`kanji:${k.id}`===key)?.character:[...grammar,...state.grammar].find(g=>`grammar:${g.id}`===key)?.title}</b><p>{card.due.toLocaleString('ru')} · ответов: {card.reps} · забываний: {card.lapses}</p></div>)}{!state.reviews.length&&<p>Начните с карточек или упражнения.</p>}</div></>}
function SettingsPage(){
  const state=useStudy(),[message,setMessage]=useState('')
  async function backup(){try{const {exportBackup}=await import('./platform');await exportBackup(JSON.stringify({version:2,events:getState().events},null,2),`nihongo-${dayKey()}.json`);setMessage('Резервная копия подготовлена.')}catch(e){setMessage(String(e))}}
  return <><Heading title="Настройки" subtitle="Приложение работает без регистрации. Прогресс хранится на вашем устройстве."/>
    <UpdateSettings/>
    <section className="theory-card"><h2>Цель на день</h2><div className="goal-options">{[0,10,20,30].map(n=><button key={n} className={state.goal===n?'active':''} onClick={()=>commit('goal',{value:n})}><b>{n||'Без цели'}</b>{n>0&&<span>ответов</span>}</button>)}</div></section>
    <section className="theory-card"><h2>Резервная копия и перенос прогресса</h2><p>Для переноса на другое устройство сохраните этот файл и откройте его там. Установка обновления поверх приложения сохраняет ваши данные.</p><button className="primary-button" onClick={()=>void backup()}>Сохранить копию прогресса</button><label className="file-import">Восстановить из файла<input type="file" accept=".json" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>25_000_000)throw Error('Файл слишком большой');const data=JSON.parse(await f.text());if(data.version!==2||!Array.isArray(data.events)||!data.events.every(validEvent))throw Error('Неверный формат резервной копии');persistEvents(data.events);setMessage('Сохранение объединено с текущими данными.')}catch(e){setMessage(String(e))}}}/></label><p role="status">{message}</p></section></>
}
