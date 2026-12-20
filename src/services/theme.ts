import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'passgen-theme'
const CHANGE_EVENT = 'theme-changed'

export function getTheme(): Theme {
  // Dark is the default look; light only when the user picked it
  return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
}

export function applyTheme(theme: Theme = getTheme()): void {
  document.documentElement.dataset.theme = theme
}

export function setTheme(theme: Theme): void {
  localStorage.setItem(STORAGE_KEY, theme)
  applyTheme(theme)
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setCurrent] = useState<Theme>(getTheme)
  useEffect(() => {
    const refresh = () => setCurrent(getTheme())
    window.addEventListener(CHANGE_EVENT, refresh)
    return () => window.removeEventListener(CHANGE_EVENT, refresh)
  }, [])
  return [theme, setTheme]
}
