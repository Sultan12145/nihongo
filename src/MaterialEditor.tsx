import { useState } from 'react'
import { commitMany, useStudy } from './store'
import type { Category } from './core'

const labels = {word:'Слова', grammar:'Грамматика', kanji:'Кандзи'}
const split = (value:string) => value.split(/[;；、]/).map(s=>s.trim()).filter(Boolean)

export default function Editor(){
  const state=useStudy()
  const [kind,setKind]=useState<Category>('word'), [deck,setDeck]=useState(''), [message,setMessage]=useState('')
  function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault()
    const form=event.currentTarget, data=new FormData(form)
    const field=(key:string)=>String(data.get(key)||'').trim()
    const id=crypto.randomUUID(), key=kind+':'+id, base={id,lesson:0,due:new Date().toISOString(),examples:[]}
    const title=field('title'), meaning=field('meaning')
    if(!title || !meaning || !split(meaning).length){setMessage('Заполните название и значение.');return}
    if(kind==='kanji' && !/^\p{Script=Han}$/u.test(title)){setMessage('Введите один кандзи.');return}
    if((kind==='grammar' && !field('formation')) || (kind==='word' && !field('reading'))){setMessage('Заполните обязательные поля.');return}
    const payload=kind==='word' ? {...base,written:title,reading:field('reading'),meanings:split(meaning),interval:0,note:field('note')}
      :kind==='kanji' ? {...base,character:title,meanings:split(meaning),onyomi:split(field('on')),kunyomi:split(field('kun')),strokes:Number(field('strokes'))}
      :{...base,title,explanation:meaning,formation:field('formation'),examples:field('example')?[{japanese:field('example'),translation:field('translation')}]:[]}
    try {
      commitMany([{type:kind,payload},{type:'save',payload:{key,active:true}},...(deck?[{type:'member' as const,payload:{id:deck,key,active:true}}]:[])])
      form.reset()
      setMessage('Добавлено в «Моё» · '+labels[kind]+(deck?' · '+state.collections[deck].name:''))
    } catch(error){setMessage(String(error))}
  }
  return <><header className="page-heading"><h1>Редактор</h1></header>
    <div className="segments">{(Object.keys(labels) as Category[]).map(k=><button key={k} aria-pressed={kind===k} onClick={()=>{setKind(k);setMessage('')}}>{({word:'Слово',grammar:'Грамматика',kanji:'Кандзи'})[k]}</button>)}</div>
    <form className="editor-form material-form" key={kind} onSubmit={save}>
      <label>{({word:'Слово',kanji:'Кандзи',grammar:'Конструкция'})[kind]}<input name="title" required lang="ja"/></label>
      {kind==='word'&&<label>Чтение<input required name="reading" lang="ja"/></label>}
      <label>{kind==='grammar'?'Объяснение':'Значения через ;'}<textarea required name="meaning"/></label>
      {kind==='word'&&<label>Заметка<input name="note"/></label>}
      {kind==='kanji'&&<><label>Онные чтения<input name="on"/></label><label>Кунные чтения<input name="kun"/></label><label>Число черт<input type="number" min="1" max="90" name="strokes"/></label></>}
      {kind==='grammar'&&<><label>Образование<input name="formation" required/></label><label>Пример<input name="example" lang="ja"/></label><label>Перевод примера<input name="translation"/></label></>}
      <label>Сохранить в<select value={deck} onChange={event=>setDeck(event.target.value)}><option value="">Моё · {labels[kind]}</option>{Object.values(state.collections).map(c=><option key={c.id} value={c.id}>{c.name} · {labels[kind]}</option>)}</select></label>
      <button className="primary-button">Сохранить</button><p role="status">{message}</p>
    </form></>
}
