import { starterGrammar, kanji, vocabulary } from './data.ts'
import type { Exercise } from './core.ts'
import type { VocabularyCard, GrammarPoint } from './types.ts'
import { referenceExercises } from './grammarReference.ts'
import type { KanjiCard } from './types.ts'

export function allKanji(custom:KanjiCard[]=[]){return [...new Map([...kanji,...custom].map(k=>[k.id,k])).values()]}

export function allWords(custom:VocabularyCard[]=[]){return [...new Map([...vocabulary,...custom].map(w=>[w.id,w])).values()]}
export function exercises(custom:VocabularyCard[]=[], characters:KanjiCard[]=[], grammar:GrammarPoint[]=[]):Exercise[]{return [
  ...allWords(custom).map(w=>({id:`ex-${w.id}`,key:`word:${w.id}`,category:'word' as const,lesson:w.lesson,prompt:`Впишите слово: ${w.meanings.join('; ')}. Допустимы кана и кандзи.`,sentence:w.examples[0]?.japanese.includes(w.written)?w.examples[0].japanese.replaceAll(w.written,'＿＿＿'):'＿＿＿',answers:[w.written,w.reading],explanation:`${w.written}【${w.reading}】 — ${w.meanings.join('; ')}`})),
  ...starterGrammar.map((g,i)=>({id:`ex-${g.id}`,key:`grammar:${g.id}`,category:'grammar' as const,lesson:g.lesson,prompt:['Вставьте конструкцию «в качестве».','Вставьте частицу «только».','Закончите условную форму глагола 急ぐ: «если не поторопиться».'][i],sentence:['留学生＿＿＿日本へ来ました。','水＿＿＿飲みました。','急が＿＿＿、間に合わない。'][i],answers:[['として'],['だけ'],['なければ']][i],explanation:`${g.title}: ${g.explanation} ${g.formation}`})),
  ...referenceExercises,
  ...grammar.map(g=>({id:'ex-'+g.id,key:'grammar:'+g.id,category:'grammar' as const,lesson:g.lesson,prompt:'Введите конструкцию по значению.',sentence:g.explanation,answers:[g.title],explanation:g.formation})),
  ...allKanji(characters).filter(k=>k.meanings.length || k.russian?.length).map(k=>({id:`ex-${k.id}`,key:`kanji:${k.id}`,category:'kanji' as const,lesson:k.lesson,prompt:`Напишите кандзи: ${(k.russian?.length?k.russian:k.meanings).join(', ')}. Чтения: ${[...k.onyomi,...k.kunyomi].join('・') || '—'}.`,sentence:'＿＿＿',answers:[k.character],explanation:`${k.character}: ${k.meanings.join(', ')}.${k.examples.length?' '+k.examples.map(e=>`${e.word} (${e.reading}) — ${e.translation}`).join('; '):''}`}))
]}

export function mixedSample(pool: Exercise[], limit = 12, random = Math.random) {
  const shuffled = pool.slice()
  for(let i=shuffled.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1))
    ;[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]
  }
  const picked = new Map<string, Exercise>()
  for (const category of ['word', 'kanji', 'grammar']) {
    const item = shuffled.find(question => question.category === category)
    if(item && picked.size < limit) picked.set(item.key,item)
  }
  for(const item of shuffled) {
    if(picked.size >= limit) break
    if(!picked.has(item.key)) picked.set(item.key,item)
  }
  return [...picked.values()]
}
