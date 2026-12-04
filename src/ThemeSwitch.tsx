import { useEffect, useState } from 'react'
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

  function toggle() {
    const next = dark ? 'light' : 'dark'
    setChoice(next)
    try { localStorage.setItem(preference, next) } catch { /* Session-only preference */ }
  }

  return <button type="button" className="theme-switch" aria-label="Тёмная тема" aria-pressed={dark}
    title={dark ? 'Включить светлую тему' : 'Включить тёмную тему'} onClick={toggle}>
    {dark ? <Sun size={16}/> : <Moon size={16}/>}
  </button>
}
