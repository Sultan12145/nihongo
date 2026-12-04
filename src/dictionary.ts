export type DictionaryResult = {
  id: string
  forms: string[]
  reading: string
  meanings: string[]
  lang: string
  matched: string
}
import type { VocabularyCard } from './types'

export function dictionaryWord(result: DictionaryResult, bookId?: string): VocabularyCard {
  return {
    id: 'jmdict-' + result.id, lesson: 0, written: result.forms[0], reading: result.reading,
    meanings: result.meanings, examples: [], bookId, due: '', interval: 0,
    note: result.lang === 'rus' ? 'JMdict · Русский' : 'JMdict · English',
  }
}

let sharedWorker: Worker | undefined
let requestId = 0

export function dictionaryLookup(word: string, mode: 'search' | 'kanji' | 'exact', signal: AbortSignal) {
  return new Promise<DictionaryResult[]>((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    const worker = sharedWorker ??= new Worker('./dictionary-worker.js')
    const id = ++requestId
    function close() {
      signal.removeEventListener('abort', abort)
      worker.removeEventListener('message', receive)
      worker.removeEventListener('error', fail)
    }
    function abort() { close(); reject(signal.reason) }
    function receive({data}: MessageEvent) {
      if(data.id !== id) return
      close()
      if (data.error) reject(new Error(data.error))
      else resolve(data.results)
    }
    function fail() {
      close()
      worker.terminate()
      if(sharedWorker===worker) sharedWorker=undefined
      reject(new Error('Не удалось открыть словарь. Попробуйте ещё раз.'))
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.addEventListener('message', receive)
    worker.addEventListener('error', fail)
    worker.postMessage({ word, mode, id })
  })
}
