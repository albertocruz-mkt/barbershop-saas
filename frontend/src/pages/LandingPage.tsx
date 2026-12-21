import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, MapPin, Loader2, Star, Clock, Navigation, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useTheme } from '@/context/ThemeContext'

interface BranchResult {
  id: string
  name: string
  address?: string
  phone?: string
  schedule?: string
  latitude?: number
  longitude?: number
  distance?: number
  company: { id: string; name: string; slug: string }
  _count: { professionals: number }
}

export default function LandingPage() {
  const navigate = useNavigate()
  const { theme, themeName, setThemeName } = useTheme()
  const { labels, icons } = theme
  const LogoIcon = icons.Logo
  const Feature1Icon = icons.Feature1
  const Feature2Icon = icons.Feature2
  const Feature3Icon = icons.Feature3
  const [city, setCity] = useState('')
  const [results, setResults] = useState<BranchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)

  const searchByCity = async () => {
    if (!city.trim()) return
    navigate(`/buscar?q=${encodeURIComponent(city)}`)
  }

  const searchByLocation = () => {
    if (!navigator.geolocation) return
    setGeoLoading(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        navigate(`/buscar?lat=${latitude}&lng=${longitude}`)
        setGeoLoading(false)
      },
      () => { setGeoLoading(false) },
      { enableHighAccuracy: true }
    )
  }

  const logoHref = window.location.pathname.startsWith('/salon') ? '/salon' : '/'

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-xl">
            <LogoIcon className="h-6 w-6 text-primary" />
            <span>{labels.appName}</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={() => navigate('/mis-citas')}>
              Mis Citas
            </Button>
            <Button variant="outline" onClick={() => navigate('/login')}>
              Iniciar Sesión
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="container mx-auto px-4 py-20 text-center">
          <h1 className="text-5xl font-bold tracking-tight mb-6">
            {labels.heroTitle}
          </h1>
          <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
            {labels.heroSubtitle}
          </p>

          <div className="flex gap-2 max-w-lg mx-auto mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={labels.searchPlaceholder}
                className="pl-9 h-12 text-base"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchByCity()}
              />
            </div>
            <Button onClick={searchByCity} disabled={!city.trim()} className="h-12 px-6">
              Buscar
            </Button>
          </div>

          <Button variant="outline" size="lg" onClick={searchByLocation} disabled={geoLoading}>
            {geoLoading ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <MapPin className="mr-2 h-5 w-5" />
            )}
            Usar mi ubicación
          </Button>
        </section>

        <section className="bg-muted/30 py-16">
          <div className="container mx-auto px-4">
            <h2 className="text-3xl font-bold text-center mb-12">{labels.whyTitle}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
              <div className="text-center p-6">
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Feature1Icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold mb-2">{labels.feature1Title}</h3>
                <p className="text-muted-foreground">{labels.feature1Desc}</p>
              </div>
              <div className="text-center p-6">
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Feature2Icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold mb-2">{labels.feature2Title}</h3>
                <p className="text-muted-foreground">{labels.feature2Desc}</p>
              </div>
              <div className="text-center p-6">
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Feature3Icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="font-semibold mb-2">{labels.feature3Title}</h3>
                <p className="text-muted-foreground">{labels.feature3Desc}</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground space-y-2">
        <p>&copy; 2024 {labels.appName}. Todos los derechos reservados.</p>
        <div className="flex items-center justify-center gap-4 pt-2">
          <span className="text-xs">Tema:</span>
          <Button variant="ghost" size="sm" className="text-xs gap-1" onClick={() => {
            const next = themeName === 'barber' ? '/salon' : '/barber'
            navigate(next)
          }}>
            {themeName === 'barber' ? 'SalonPro (Salón)' : 'BarberPro (Barbería)'}
          </Button>
        </div>
      </footer>
    </div>
  )
}
