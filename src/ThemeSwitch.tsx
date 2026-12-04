import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Moon, Sun } from 'lucide-react'

const preference = 'nihongo.design.theme'
const system = window.matchMedia('(prefers-color-scheme: dark)')

export default function ThemeSwitch() {
  const [choice, setChoice] = useState<string | null>(() => {
    try { return localStorage.getItem(preference) } catch { return null }
  })
  const [systemDark, setSystemDark] = useState(system.matches)
  const dark = choice === null ? systemDark : choice === 'dark'

  useEffect(() => {
    const update = () => setSystemDark(system.matches)
    system.addEventListener('change', update)
    return () => system.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#20221f' : '#faf9f6')
  }, [dark])

  function toggle(event:React.MouseEvent<HTMLButtonElement>) {
    const next = dark ? 'light' : 'dark'
    const button=event.currentTarget.getBoundingClientRect()
    const x=button.left+button.width/2, y=button.top+button.height/2
    const radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))
    if(document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      document.documentElement.style.setProperty('--reveal-origin',x+'px '+y+'px')
      document.documentElement.style.setProperty('--reveal-radius',radius+'px')
      document.startViewTransition(()=>flushSync(()=>setChoice(next)))
    }else setChoice(next)
    try { localStorage.setItem(preference, next) } catch { /* Session-only preference */ }
  }

  return <button type="button" className="theme-switch" aria-label="Тёмная тема" aria-pressed={dark}
    title={dark ? 'Включить светлую тему' : 'Включить тёмную тему'} onClick={toggle}>
    {dark ? <Sun size={16}/> : <Moon size={16}/>}
  </button>
}
