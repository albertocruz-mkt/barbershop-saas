import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { DollarSign, CalendarCheck, Users, Package, Plus, Clock, Loader2, QrCode } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/context/ThemeContext'
import { formatCurrency } from '@/lib/utils'
import api from '@/lib/api'
import { QRCodeSVG } from 'qrcode.react'

const quickActions = [
  { label: 'Nueva Cita', to: '/appointments/new', icon: CalendarCheck, variant: 'default' as const },
  { label: 'Nueva Venta', to: '/pos', icon: Plus, variant: 'secondary' as const },
  { label: 'Nuevo Cliente', to: '/clients', icon: Users, variant: 'outline' as const },
]

const statusLabels: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  confirmed: { label: 'Confirmada', variant: 'default' },
  completed: { label: 'Completada', variant: 'secondary' },
  pending: { label: 'Pendiente', variant: 'outline' },
  cancelled: { label: 'Cancelada', variant: 'destructive' },
}

export default function Dashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { theme } = useTheme()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [recent, setRecent] = useState<any[]>([])

  const themePrefix = location.pathname.startsWith('/barber') ? '/barber'
    : location.pathname.startsWith('/salon') ? '/salon'
    : location.pathname.startsWith('/unias') ? '/unias'
    : ''

  useEffect(() => {
    const fetch = async () => {
      try {
        const now = new Date()
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
        const [dashRes, aptRes] = await Promise.all([
          api.get('/api/reports/dashboard'),
          api.get('/api/appointments', { params: { date: today } }),
        ])
        setData(dashRes.data)
        setRecent((aptRes.data ?? []).slice(0, 5))
      } catch {
        // fallback
      } finally {
        setLoading(false)
      }
    }
    fetch()
  }, [])

  const d = data || {
    revenues: { today: 0, todaySalesCount: 0, week: 0, month: 0, monthSalesCount: 0 },
    appointments: { today: 0, week: 0, month: 0, pending: 0 },
    clients: 0,
    professionals: 0,
    lowStockAlerts: 0,
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Bienvenido, {user?.name?.split(' ')[0] || 'Usuario'}
        </h1>
        <p className="text-muted-foreground">Resumen de tu negocio</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Ingresos Hoy</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(d.revenues.today)}</div>
            <p className="text-xs text-muted-foreground">
              {d.revenues.todaySalesCount} vent{/* */} · {formatCurrency(d.revenues.month)} este mes
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Citas Hoy</CardTitle>
            <CalendarCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{d.appointments.today}</div>
            <p className="text-xs text-muted-foreground">
              {d.appointments.pending} pendientes · {d.appointments.week} esta semana
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Clientes</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{d.clients}</div>
            <p className="text-xs text-muted-foreground">{d.professionals} {theme.labels.professionalPlural}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Stock Bajo</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{d.lowStockAlerts}</div>
            <p className="text-xs text-muted-foreground">Productos por reabastecer</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="h-5 w-5" />
              Citas Recientes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No hay citas próximas</p>
            ) : (
              <div className="space-y-3">
                {recent.map((apt: any) => {
                  const st = statusLabels[apt.status] || { label: apt.status, variant: 'outline' as const }
                  return (
                    <div
                      key={apt.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div>
                        <p className="font-medium">{apt.clientName}</p>
                        <p className="text-sm text-muted-foreground">
                          {apt.professional?.name} · {apt.services?.map((s: any) => s.service?.name).join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">{apt.startTime}</span>
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <QrCode className="h-5 w-5" />
                Reservar Ahora
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3">
              {user?.companyId ? (
                <>
                  <div className="rounded-lg border-2 border-primary p-3 bg-white">
                    <QRCodeSVG
                      value={`${window.location.origin}${themePrefix}/reservar/${user.companyId}`}
                      size={160}
                      level="M"
                      includeMargin={false}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground text-center">
                    Escanea para crear una cita
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => navigate(`${themePrefix}/reservar/${user.companyId}`)}
                  >
                    Abrir página de reservas
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No hay sucursales configuradas
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Acciones Rápidas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {quickActions.map((action) => {
                const Icon = action.icon
                return (
                  <Button
                    key={action.to}
                    variant={action.variant}
                    className="w-full justify-start gap-2"
                    onClick={() => navigate(action.to)}
                  >
                    <Icon className="h-4 w-4" />
                    {action.label}
                  </Button>
                )
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}