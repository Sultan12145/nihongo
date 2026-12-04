import type { KanjiCard } from './types'

let kanjiSource: Promise<KanjiCard[]> | undefined
export function loadKanji() {
  return kanjiSource ??= fetch('./data/kanjidic.json').then(response => {
    if(!response.ok) throw new Error('База KANJIDIC2 недоступна.')
    return response.json() as Promise<KanjiCard[]>
  }).catch(error => { kanjiSource=undefined; throw error })
}

