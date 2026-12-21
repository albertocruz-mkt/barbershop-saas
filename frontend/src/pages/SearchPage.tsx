import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { Search, MapPin, Loader2, Star, Clock, Navigation, ArrowLeft } from 'lucide-react'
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

export default function SearchPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useTheme()
  const { labels, icons } = theme
  const LogoIcon = icons.Logo
  const [searchParams] = useSearchParams()

  const themePrefix = location.pathname.startsWith('/barber') ? '/barber'
    : location.pathname.startsWith('/salon') ? '/salon'
    : location.pathname.startsWith('/unias') ? '/unias'
    : ''
  const [city, setCity] = useState(searchParams.get('q') || '')
  const [results, setResults] = useState<BranchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)

  useEffect(() => {
    const q = searchParams.get('q')
    const lat = searchParams.get('lat')
    const lng = searchParams.get('lng')
    if (q) searchByCityText(q)
    else if (lat && lng) searchByCoords(parseFloat(lat), parseFloat(lng))
  }, [])

  const searchByCityText = async (text: string) => {
    setLoading(true)
    setSearched(true)
    try {
      const res = await fetch(`/api/public/branches/search?city=${encodeURIComponent(text)}`)
      const data = await res.json()
      setResults(data)
    } catch {
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  const searchByCity = () => {
    if (!city.trim()) return
    searchByCityText(city)
  }

  const searchByCoords = async (lat: number, lng: number) => {
    setLoading(true)
    setSearched(true)
    try {
      const res = await fetch(`/api/public/branches/search?lat=${lat}&lng=${lng}`)
      const data = await res.json()
      setResults(data)
    } catch {
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  const searchByLocation = () => {
    if (!navigator.geolocation) return
    setGeoLoading(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        searchByCoords(position.coords.latitude, position.coords.longitude)
        setGeoLoading(false)
      },
      () => { setGeoLoading(false) },
      { enableHighAccuracy: true }
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2 font-bold text-lg">
              <LogoIcon className="h-5 w-5 text-primary" />
              <span>{labels.appName}</span>
            </div>
          </div>
          <Button variant="outline" onClick={() => navigate('/login')}>
            Iniciar Sesión
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto mb-8">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Ingresa tu ciudad o código postal"
                className="pl-9"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchByCity()}
              />
            </div>
            <Button onClick={searchByCity} disabled={loading || !city.trim()}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Buscar'}
            </Button>
          </div>
          <div className="flex justify-center mt-3">
            <Button variant="link" onClick={searchByLocation} disabled={geoLoading} className="text-sm">
              {geoLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <MapPin className="mr-2 h-4 w-4" />
              )}
              Usar mi ubicación
            </Button>
          </div>
        </div>

        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && searched && results.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <MapPin className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p className="text-lg">No encontramos sucursales en esta ubicación</p>
            <p className="text-sm mt-2">Intenta con otra ciudad o usa tu ubicación actual</p>
          </div>
        )}

        {results.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {results.map((branch) => (
              <Card key={branch.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <CardTitle className="flex items-start justify-between">
                    <span className="text-lg">{branch.name}</span>
                    <Badge variant="secondary">{branch.company.name}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {branch.address && (
                    <p className="text-sm text-muted-foreground flex items-start gap-2">
                      <MapPin className="h-4 w-4 mt-0.5 shrink-0" />
                      <span>{branch.address}</span>
                    </p>
                  )}
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Star className="h-4 w-4" />
                      {branch._count.professionals} {branch._count.professionals === 1 ? labels.professional : labels.professionalPlural}
                    </span>
                    {branch.distance !== undefined && (
                      <span className="flex items-center gap-1">
                        <Navigation className="h-4 w-4" />
                        {branch.distance.toFixed(1)} km
                      </span>
                    )}
                  </div>
                  {branch.schedule && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {branch.schedule}
                    </p>
                  )}
                  <Button
                    className="w-full mt-2"
                    onClick={() => navigate(`${themePrefix}/sucursal/${branch.id}/reservar`)}
                  >
                    {labels.bookHere}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
