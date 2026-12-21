import { useState, useEffect, useCallback } from 'react'
import { Loader2, TrendingUp, Users, DollarSign, Calendar } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import { useTheme } from '@/context/ThemeContext'
import type { Professional } from '@/types'
import { formatCurrency, formatDate, getLocalDateString } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface DashboardData {
  revenues: { today: number; week: number; month: number; todaySalesCount: number; weekSalesCount: number; monthSalesCount: number }
  appointments: { today: number; week: number; month: number; pending: number }
  clients: number
  professionals: number
  lowStockAlerts: number
}

interface ProfessionalPerformance {
  stats: { totalAppointments: number; completedAppointments: number; cancelledAppointments: number; noShowAppointments: number; completionRate: number; totalRevenue: number }
}

interface CommissionRecord {
  id: string
  user: { id: string; name: string; email: string }
  amount: number
  type: string
  status: string
  createdAt: string
  saleId: string | null
}

interface TopProduct {
  id: string
  name: string
  sku: string | null
  quantity: number
  revenue: number
}

export default function ReportsPage() {
  const { theme } = useTheme()
  const [loading, setLoading] = useState(true)
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [professionals, setProfessionals] = useState<Professional[]>([])
  const [selectedProf, setSelectedProf] = useState('')
  const [profPerformance, setProfPerformance] = useState<ProfessionalPerformance | null>(null)
  const [profPerfLoading, setProfPerfLoading] = useState(false)
  const [commissionsStart, setCommissionsStart] = useState(() => {
    const d = new Date()
    d.setDate(1)
    return getLocalDateString(d)
  })
  const [commissionsEnd, setCommissionsEnd] = useState(getLocalDateString())
  const [commissions, setCommissions] = useState<CommissionRecord[]>([])
  const [commissionsLoading, setCommissionsLoading] = useState(false)
  const [topProducts, setTopProducts] = useState<TopProduct[]>([])
  const [topProductsLoading, setTopProductsLoading] = useState(false)

  const fetchDashboard = async () => {
    try {
      const { data } = await api.get('/api/reports/dashboard')
      setDashboard(data)
    } catch {
      toast.error('Error al cargar dashboard')
    }
  }

  const fetchProfessionals = async () => {
    try {
      const { data } = await api.get('/api/professionals')
      setProfessionals(data.data ?? data)
    } catch {
      // non-critical
    }
  }

  const fetchAll = useCallback(async () => {
    setLoading(true)
    await Promise.all([fetchDashboard(), fetchProfessionals()])
    setLoading(false)
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  useEffect(() => {
    if (!selectedProf) {
      setProfPerformance(null)
      return
    }
    setProfPerfLoading(true)
    api
      .get(`/api/reports/professionals/${selectedProf}/performance`)
      .then(({ data }) => setProfPerformance(data))
      .catch(() => toast.error('Error al cargar desempeño'))
      .finally(() => setProfPerfLoading(false))
  }, [selectedProf])

  const fetchCommissions = async () => {
    setCommissionsLoading(true)
    try {
      const { data } = await api.get('/api/reports/commissions', {
        params: { startDate: commissionsStart, endDate: commissionsEnd },
      })
      setCommissions(data.commissions ?? data.data ?? data)
    } catch {
      toast.error('Error al cargar comisiones')
    } finally {
      setCommissionsLoading(false)
    }
  }

  const fetchTopProducts = async () => {
    setTopProductsLoading(true)
    try {
      const { data } = await api.get('/api/reports/products/top')
      setTopProducts(data.topProducts ?? data.data ?? data)
    } catch {
      toast.error('Error al cargar productos top')
    } finally {
      setTopProductsLoading(false)
    }
  }

  const totalCommissions = commissions.reduce((sum, c) => sum + c.amount, 0)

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
        <h1 className="text-3xl font-bold tracking-tight">Reportes</h1>
        <p className="text-muted-foreground">Indicadores y estadísticas del negocio</p>
      </div>

      <Tabs defaultValue="dashboard" className="space-y-4">
        <TabsList>
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="professional">Desempeño {theme.labels.professional}</TabsTrigger>
          <TabsTrigger value="commissions">Comisiones</TabsTrigger>
          <TabsTrigger value="topProducts">Productos Más Vendidos</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4">
          {dashboard ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Ingresos Hoy</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{formatCurrency(dashboard.revenues.today)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Ingresos Semana</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{formatCurrency(dashboard.revenues.week)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Ingresos Mes</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{formatCurrency(dashboard.revenues.month)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Citas Hoy</CardTitle>
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{dashboard.appointments.today}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium">Clientes</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{dashboard.clients}</p>
                </CardContent>
              </Card>
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">No hay datos del dashboard disponibles</p>
          )}
        </TabsContent>

        <TabsContent value="professional" className="space-y-4">
          <div className="max-w-xs">
            <Select value={selectedProf} onValueChange={setSelectedProf}>
              <SelectTrigger>
                <SelectValue placeholder={`Seleccionar ${theme.labels.professional}`} />
              </SelectTrigger>
              <SelectContent>
                {professionals.filter((p) => p.isActive).map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!selectedProf && (
            <p className="text-muted-foreground text-center py-8">Selecciona un {theme.labels.professional} para ver su desempeño</p>
          )}

          {profPerfLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {profPerformance && !profPerfLoading && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Citas Realizadas</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{profPerformance.stats.totalAppointments}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Completadas</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{profPerformance.stats.completedAppointments}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Ingresos Generados</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{formatCurrency(profPerformance.stats.totalRevenue)}</p>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="commissions" className="space-y-4">
          <div className="flex items-end gap-4 flex-wrap">
            <div className="space-y-2">
              <label className="text-sm font-medium">Fecha Inicio</label>
              <Input
                type="date"
                value={commissionsStart}
                onChange={(e) => setCommissionsStart(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Fecha Fin</label>
              <Input
                type="date"
                value={commissionsEnd}
                onChange={(e) => setCommissionsEnd(e.target.value)}
              />
            </div>
            <Button onClick={fetchCommissions} disabled={commissionsLoading}>
              {commissionsLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Consultar
            </Button>
          </div>

          {commissions.length === 0 && !commissionsLoading && (
            <p className="text-muted-foreground text-center py-8">Selecciona un rango de fechas y consulta</p>
          )}

          {commissionsLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {commissions.length > 0 && !commissionsLoading && (
            <>
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{theme.labels.professional}</TableHead>
                        <TableHead>Monto</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Fecha</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {commissions.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">{c.user?.name ?? '-'}</TableCell>
                          <TableCell>{formatCurrency(c.amount)}</TableCell>
                          <TableCell>{c.type === 'sale' ? 'Venta' : 'Cita'}</TableCell>
                          <TableCell>{formatDate(c.createdAt)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
              <div className="text-right">
                <p className="text-sm text-muted-foreground">Total a Pagar</p>
                <p className="text-2xl font-bold">{formatCurrency(totalCommissions)}</p>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="topProducts" className="space-y-4">
          <Button onClick={fetchTopProducts} disabled={topProductsLoading} variant="outline">
            {topProductsLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Cargar Productos Más Vendidos
          </Button>

          {topProducts.length === 0 && !topProductsLoading && (
            <p className="text-muted-foreground text-center py-8">Haz clic para cargar los productos más vendidos</p>
          )}

          {topProductsLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {topProducts.length > 0 && !topProductsLoading && (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead>Unidades Vendidas</TableHead>
                      <TableHead>Ingresos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topProducts.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell>{p.quantity}</TableCell>
                        <TableCell>{formatCurrency(p.revenue)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
