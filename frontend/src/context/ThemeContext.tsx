import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { barberTheme, salonTheme, uniasTheme } from '@/themes'
import type { ThemeConfig } from '@/themes'

type ThemeName = 'barber' | 'salon' | 'unias'

interface ThemeContextType {
  theme: ThemeConfig
  themeName: ThemeName
  setThemeName: (name: ThemeName) => void
}

const ThemeContext = createContext<ThemeContextType>({
  theme: barberTheme,
  themeName: 'barber',
  setThemeName: () => {},
})

const themeMap: Record<ThemeName, ThemeConfig> = {
  barber: barberTheme,
  salon: salonTheme,
  unias: uniasTheme,
}

function resolveThemeFromPath(path: string): ThemeName | null {
  if (path.startsWith('/salon')) return 'salon'
  if (path.startsWith('/unias')) return 'unias'
  if (path.startsWith('/barber')) return 'barber'
  return null
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const location = useLocation()

  const [themeName, setThemeNameState] = useState<ThemeName>(() => {
    const fromPath = resolveThemeFromPath(window.location.pathname)
    if (fromPath) return fromPath
    const saved = localStorage.getItem('theme') as ThemeName | null
    if (saved && saved in themeMap) return saved
    return 'barber'
  })

  useEffect(() => {
    const fromPath = resolveThemeFromPath(location.pathname)
    if (fromPath) {
      setThemeNameState(fromPath)
      localStorage.setItem('theme', fromPath)
    }
  }, [location.pathname])

  const setThemeName = useCallback((name: ThemeName) => {
    setThemeNameState(name)
    localStorage.setItem('theme', name)
  }, [])

  const theme = themeMap[themeName]

  useEffect(() => {
    const root = document.documentElement
    const vars = theme.cssVars
    Object.entries(vars).forEach(([key, value]) => {
      root.style.setProperty(key, value)
    })
    root.setAttribute('data-theme', themeName)
    document.body.className = document.body.className
      .replace(/theme-\w+/, '')
      .trim()
    document.body.classList.add(`theme-${themeName}`)
  }, [theme, themeName])

  return (
    <ThemeContext.Provider value={{ theme, themeName, setThemeName }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
