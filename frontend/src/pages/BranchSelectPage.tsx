import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { MapPin, Clock, Users, ChevronRight, Loader2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/context/ThemeContext'
import InstallBanner from '@/components/InstallBanner'
import api from '@/lib/api'

export default function BranchSelectPage() {
  const { companyId } = useParams<{ companyId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useTheme()
  const LogoIcon = theme.icons.Logo
  const [branches, setBranches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const themePrefix = location.pathname.startsWith('/barber') ? '/barber'
    : location.pathname.startsWith('/salon') ? '/salon'
    : location.pathname.startsWith('/unias') ? '/unias'
    : ''

  useEffect(() => {
    if (!companyId) return
    setLoading(true)
    api.get(`/api/public/branches/company/${companyId}`)
      .then(res => {
        setBranches(res.data)
        if (res.data.length === 1) {
          navigate(`${themePrefix}/sucursal/${res.data[0].id}/reservar`, { replace: true })
        }
      })
      .catch(() => setBranches([]))
      .finally(() => setLoading(false))
  }, [companyId])

  const scheduleLabels: Record<string, string> = {
    monday: 'Lun', tuesday: 'Mar', wednesday: 'Mié', thursday: 'Jue',
    friday: 'Vie', saturday: 'Sáb', sunday: 'Dom',
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center px-4 py-8">
      <div className="flex items-center gap-2 mb-2">
        <LogoIcon className="h-8 w-8 text-primary" />
        <span className="font-bold text-xl">{theme.name}</span>
      </div>
      <p className="text-muted-foreground text-sm mb-6 text-center">Selecciona una sucursal para reservar</p>

      <h2 className="text-lg font-semibold mb-4">Selecciona una sucursal</h2>

      {loading ? (
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      ) : branches.length === 0 ? (
        <p className="text-muted-foreground">No hay sucursales disponibles</p>
      ) : (
        <div className="w-full max-w-md space-y-3">
          {branches.map(branch => {
            let schedule: any = {}
            try { schedule = JSON.parse(branch.schedule || '{}') } catch {}

            const openDays = Object.entries(schedule)
              .filter(([_, v]: any) => v?.start && v?.end)
              .slice(0, 3)
              .map(([k, v]: any) => `${scheduleLabels[k]} ${v.start}-${v.end}`)
              .join(' · ')

            return (
              <Card
                key={branch.id}
                className="cursor-pointer hover:border-primary transition-colors"
                onClick={() => navigate(`${themePrefix}/sucursal/${branch.id}/reservar`)}
              >
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="font-semibold text-base">{branch.name}</h3>
                    {branch.address && (
                      <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                        <MapPin className="h-3 w-3" />
                        {branch.address}
                      </div>
                    )}
                    {openDays && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                        <Clock className="h-3 w-3" />
                        {openDays}
                      </div>
                    )}
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                      <Users className="h-3 w-3" />
                      {branch._count.professionals} {theme.labels.professionalPlural}
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
      <InstallBanner />
    </div>
  )
}
