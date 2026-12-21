import { useState, useEffect } from 'react'
import { Loader2, Users, Shield, LogIn, Globe, Clock, Monitor, Building2, Briefcase, TrendingUp, Calendar, DollarSign, Store, ShoppingCart, Trash2, User } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import { formatCurrency, formatDate, formatDateTime, getLocalDateString } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

interface ActiveSession {
  id: string
  userId: string
  createdAt: string
  lastActiveAt: string
  ipAddress: string | null
  userAgent: string | null
  isActive: boolean
  user: {
    id: string
    name: string
    email: string
    role: string
    companyId: string
    company: { id: string; name: string; slug: string }
  }
}

interface CompanyInfo {
  id: string
  name: string
  slug: string
  email: string | null
  phone: string | null
  isActive: boolean
  adminUser: { id: string; name: string; email: string } | null
  totalUsers: number
  usersByRole: Record<string, number>
  totalBranches: number
  totalClients: number
  totalServices: number
  totalProducts: number
  totalAppointments: number
  totalSales: number
  totalRevenue: number
  monthRevenue: number
  monthSalesCount: number
  activeSessions: number
  createdAt: string
}

interface EmployeeInfo {
  id: string
  name: string
  email: string
  role: string
  phone: string | null
  isActive: boolean
  company: { id: string; name: string; slug: string }
  branches: { id: string; name: string }[]
  createdBy: { id: string; name: string; email: string } | null
  createdAt: string
  isOnline: boolean
}

interface ClientInfo {
  id: string
  name: string
  phone: string | null
  email: string | null
  company: { id: string; name: string }
  totalAppointments: number
  totalSales: number
  totalSpent: number
  lastAppointmentDate: string | null
  favoriteBranch: { id: string; name: string } | null
  createdAt: string
}

interface AuthLogEntry {
  id: string
  userId: string
  action: string
  timestamp: string
  ipAddress: string | null
  userAgent: string | null
  duration: number | null
  user: { id: string; name: string; email: string; role: string }
  company: { id: string; name: string } | null
}

function formatDuration(ms: number | null): string {
  if (ms === null) return '-'
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (hours > 0) return `${hours}h ${minutes % 60}m`
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`
  return `${seconds}s`
}

function parseUserAgent(ua: string | null): { browser: string; os: string } {
  if (!ua) return { browser: '-', os: '-' }
  const browser = ua.includes('Chrome') ? 'Chrome' : ua.includes('Firefox') ? 'Firefox' : ua.includes('Edge') ? 'Edge' : ua.includes('Safari') ? 'Safari' : ua.substring(0, 30)
  const os = ua.includes('Windows') ? 'Windows' : ua.includes('Mac') ? 'macOS' : ua.includes('Linux') ? 'Linux' : ua.includes('Android') ? 'Android' : ua.includes('iOS') ? 'iOS' : '-'
  return { browser, os }
}

const roleBadge: Record<string, string> = {
  super_admin: 'bg-red-100 text-red-800',
  admin: 'bg-blue-100 text-blue-800',
  profesional: 'bg-green-100 text-green-800',
  receptionist: 'bg-purple-100 text-purple-800',
}

const roleLabel: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  profesional: 'Profesional',
  receptionist: 'Recepcionista',
}

export default function SuperAdminPage() {
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([])
  const [companies, setCompanies] = useState<CompanyInfo[]>([])
  const [employees, setEmployees] = useState<EmployeeInfo[]>([])
  const [employeesByCompany, setEmployeesByCompany] = useState<Record<string, number>>({})
  const [employeesByRole, setEmployeesByRole] = useState<Record<string, number>>({})
  const [clients, setClients] = useState<ClientInfo[]>([])
  const [authLogs, setAuthLogs] = useState<AuthLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [logStartDate, setLogStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 7)
    return getLocalDateString(d)
  })
  const [logEndDate, setLogEndDate] = useState(getLocalDateString())
  const [expandedCompany, setExpandedCompany] = useState<string | null>(null)
  const [deletingUser, setDeletingUser] = useState<EmployeeInfo | null>(null)
  const [deletingCompany, setDeletingCompany] = useState<CompanyInfo | null>(null)

  const fetchAll = async () => {
    setLoading(true)
    try {
      const [sessionsRes, companiesRes, employeesRes, clientsRes] = await Promise.all([
        api.get('/api/super-admin/sessions'),
        api.get('/api/super-admin/companies'),
        api.get('/api/super-admin/employees'),
        api.get('/api/super-admin/clients'),
      ])
      setActiveSessions(sessionsRes.data.sessions ?? [])
      setCompanies(companiesRes.data.companies ?? [])
      setEmployees(employeesRes.data.employees ?? [])
      setEmployeesByCompany(employeesRes.data.byCompany ?? {})
      setEmployeesByRole(employeesRes.data.byRole ?? {})
      setClients(clientsRes.data.clients ?? [])
    } catch {
      toast.error('Error al cargar datos del panel')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchAll() }, [])

  const fetchAuthLogs = async () => {
    try {
      const { data } = await api.get('/api/super-admin/auth-logs', {
        params: { startDate: logStartDate, endDate: logEndDate },
      })
      setAuthLogs(data.logs ?? [])
    } catch {
      toast.error('Error al cargar logs')
    }
  }

  const deleteProfUser = async (emp: EmployeeInfo) => {
    try {
      await api.delete(`/api/users/${emp.id}`)
      toast.success(`Usuario ${emp.name} eliminado`)
      setDeletingUser(null)
      fetchAll()
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Error al eliminar usuario'
      toast.error(msg)
    }
  }

  const deleteCompany = async (co: CompanyInfo) => {
    try {
      await api.delete(`/api/super-admin/companies/${co.id}`)
      toast.success(`Empresa "${co.name}" eliminada`)
      setDeletingCompany(null)
      fetchAll()
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Error al eliminar empresa'
      toast.error(msg)
    }
  }

  const totalRevenue = companies.reduce((s, c) => s + c.totalRevenue, 0)
  const monthRevenue = companies.reduce((s, c) => s + c.monthRevenue, 0)
  const totalBranches = companies.reduce((s, c) => s + c.totalBranches, 0)
  const totalClients = companies.reduce((s, c) => s + c.totalClients, 0)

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
        <h1 className="text-3xl font-bold tracking-tight">Panel Super Admin</h1>
        <p className="text-muted-foreground">Monitoreo global del SaaS</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium">Sesiones Activas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{activeSessions.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium">Empresas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{companies.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium">Sucursales</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalBranches}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium">Empleados</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{employees.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium">Clientes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalClients}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium">Ingresos del Mes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600">{formatCurrency(monthRevenue)}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="companies" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="companies" className="flex items-center gap-1">
            <Building2 className="h-4 w-4" /> Empresas
          </TabsTrigger>
          <TabsTrigger value="users" className="flex items-center gap-1">
            <User className="h-4 w-4" /> Usuarios
          </TabsTrigger>
          <TabsTrigger value="employees" className="flex items-center gap-1">
            <Users className="h-4 w-4" /> Empleados
          </TabsTrigger>
          <TabsTrigger value="sessions" className="flex items-center gap-1">
            <Monitor className="h-4 w-4" /> Sesiones
          </TabsTrigger>
          <TabsTrigger value="clients" className="flex items-center gap-1">
            <Globe className="h-4 w-4" /> Clientes
          </TabsTrigger>
          <TabsTrigger value="logs" className="flex items-center gap-1">
            <LogIn className="h-4 w-4" /> Logs
          </TabsTrigger>
        </TabsList>

        {/* ─── USUARIOS (SOLO PROFESIONALES) ─── */}
        <TabsContent value="users" className="space-y-4">
          {(() => {
            const profUsers = employees.filter((e) => e.role === 'profesional')
            return profUsers.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">No hay usuarios profesionales registrados</p>
            ) : (
              <Card>
                <CardContent className="p-0 max-h-[600px] overflow-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background">
                      <TableRow>
                        <TableHead>Nombre</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Teléfono</TableHead>
                        <TableHead>Empresa</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>En Línea</TableHead>
                        <TableHead>Fecha Creación</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {profUsers.map((e) => (
                        <TableRow key={e.id}>
                          <TableCell className="font-medium">{e.name}</TableCell>
                          <TableCell>{e.email}</TableCell>
                          <TableCell>{e.phone ?? '-'}</TableCell>
                          <TableCell>{e.company.name}</TableCell>
                          <TableCell>
                            <Badge variant={e.isActive ? 'default' : 'secondary'}>
                              {e.isActive ? 'Activo' : 'Inactivo'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={e.isOnline ? 'default' : 'outline'} className={e.isOnline ? 'bg-green-100 text-green-800' : ''}>
                              {e.isOnline ? 'Sí' : 'No'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">{formatDate(e.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="icon" onClick={() => setDeletingUser(e)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )
          })()}
        </TabsContent>

        {/* ─── EMPRESAS ─── */}
        <TabsContent value="companies" className="space-y-4">
          {companies.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No hay empresas registradas</p>
          ) : (
            <div className="space-y-3">
              {companies.map((c) => (
                <Card key={c.id}>
                  <CardHeader className="pb-3 cursor-pointer" onClick={() => setExpandedCompany(expandedCompany === c.id ? null : c.id)}>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                          {c.name}
                          <Badge variant={c.isActive ? 'default' : 'secondary'} className="text-xs">
                            {c.isActive ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </CardTitle>
                        <p className="text-sm text-muted-foreground">
                          {c.slug} {c.email ? `· ${c.email}` : ''} {c.phone ? `· ${c.phone}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right text-sm text-muted-foreground">
                          <p>Creada: {formatDate(c.createdAt)}</p>
                          <p className="font-medium text-foreground">L {formatCurrency(c.totalRevenue).replace(/^L\s*/, '')} total</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => { e.stopPropagation(); setDeletingCompany(c); }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 md:grid-cols-8 gap-2 mt-3">
                      <Badge variant="outline" className="justify-center">
                        <Building2 className="h-3 w-3 mr-1" />{c.totalBranches} suc.
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <Users className="h-3 w-3 mr-1" />{c.totalUsers} users
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <Briefcase className="h-3 w-3 mr-1" /> {Object.entries(c.usersByRole).filter(([r]) => r === 'profesional').reduce((s, [, v]) => s + v, 0)} prof.
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <Globe className="h-3 w-3 mr-1" />{c.totalClients} cli.
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <Calendar className="h-3 w-3 mr-1" />{c.totalAppointments} citas
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <ShoppingCart className="h-3 w-3 mr-1" />{c.totalSales} ventas
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <DollarSign className="h-3 w-3 mr-1" />{formatCurrency(c.monthRevenue)}/mes
                      </Badge>
                      <Badge variant="outline" className="justify-center">
                        <Monitor className="h-3 w-3 mr-1" />{c.activeSessions} online
                      </Badge>
                    </div>
                  </CardHeader>
                  {expandedCompany === c.id && (
                    <CardContent className="border-t pt-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div>
                          <h4 className="font-semibold text-sm mb-2">Usuarios por Rol</h4>
                          <div className="space-y-1">
                            {Object.entries(c.usersByRole).map(([role, count]) => (
                              <div key={role} className="flex justify-between text-sm">
                                <span className="text-muted-foreground">{roleLabel[role] ?? role}</span>
                                <span className="font-medium">{count}</span>
                              </div>
                            ))}
                          </div>
                          <p className="text-sm mt-2">
                            Admin:{' '}
                            <span className="font-medium">{c.adminUser?.name ?? 'Sin admin'}</span>
                          </p>
                        </div>
                        <div>
                          <h4 className="font-semibold text-sm mb-2">Servicios y Productos</h4>
                          <div className="space-y-1">
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Servicios</span>
                              <span className="font-medium">{c.totalServices}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Productos</span>
                              <span className="font-medium">{c.totalProducts}</span>
                            </div>
                          </div>
                        </div>
                        <div>
                          <h4 className="font-semibold text-sm mb-2">Rendimiento</h4>
                          <div className="space-y-1">
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Ingresos Totales</span>
                              <span className="font-medium">{formatCurrency(c.totalRevenue)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Ventas Este Mes</span>
                              <span className="font-medium">{c.monthSalesCount} ({formatCurrency(c.monthRevenue)})</span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Sesiones Activ.</span>
                              <span className="font-medium">{c.activeSessions}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ─── EMPLEADOS ─── */}
        <TabsContent value="employees" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium">Total Empleados</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employees.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium">Profesionales</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employeesByRole.profesional ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium">Recepcionistas</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employeesByRole.receptionist ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium">Admins</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{employeesByRole.admin ?? 0}</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex gap-2 flex-wrap">
            {Object.entries(employeesByCompany).sort((a, b) => b[1] - a[1]).map(([name, count]) => (
              <Badge key={name} variant="secondary" className="text-sm">
                {name}: {count}
              </Badge>
            ))}
          </div>

          {employees.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No hay empleados registrados</p>
          ) : (
            <Card>
              <CardContent className="p-0 max-h-[600px] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background">
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Teléfono</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Sucursales</TableHead>
                      <TableHead>Creado Por</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>En Línea</TableHead>
                      <TableHead>Fecha Creación</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {employees.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-medium">{e.name}</TableCell>
                        <TableCell>{e.email}</TableCell>
                        <TableCell>
                          <Badge className={roleBadge[e.role] ?? ''}>{roleLabel[e.role] ?? e.role}</Badge>
                        </TableCell>
                        <TableCell>{e.phone ?? '-'}</TableCell>
                        <TableCell>{e.company.name}</TableCell>
                        <TableCell>{e.branches.map(b => b.name).join(', ') || '-'}</TableCell>
                        <TableCell className="text-xs">{e.createdBy?.name ?? '-'}</TableCell>
                        <TableCell>
                          <Badge variant={e.isActive ? 'default' : 'secondary'}>
                            {e.isActive ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={e.isOnline ? 'default' : 'outline'} className={e.isOnline ? 'bg-green-100 text-green-800' : ''}>
                            {e.isOnline ? 'Sí' : 'No'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(e.createdAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ─── SESIONES ─── */}
        <TabsContent value="sessions" className="space-y-4">
          {activeSessions.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No hay sesiones activas</p>
          ) : (
            <Card>
              <CardContent className="p-0 max-h-[600px] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background">
                    <TableRow>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Inicio Sesión</TableHead>
                      <TableHead>Última Actividad</TableHead>
                      <TableHead>IP</TableHead>
                      <TableHead>Navegador / SO</TableHead>
                      <TableHead>Duración</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeSessions.map((s) => {
                      const { browser, os } = parseUserAgent(s.userAgent)
                      const duration = Date.now() - new Date(s.createdAt).getTime()
                      return (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium">{s.user.name}</TableCell>
                          <TableCell>{s.user.email}</TableCell>
                          <TableCell>
                            <Badge className={roleBadge[s.user.role] ?? ''}>{roleLabel[s.user.role] ?? s.user.role}</Badge>
                          </TableCell>
                          <TableCell>{s.user.company?.name ?? '-'}</TableCell>
                          <TableCell>{formatDateTime(s.createdAt)}</TableCell>
                          <TableCell>{formatDateTime(s.lastActiveAt)}</TableCell>
                          <TableCell className="font-mono text-xs">{s.ipAddress ?? '-'}</TableCell>
                          <TableCell className="text-xs">{browser} / {os}</TableCell>
                          <TableCell className="font-mono text-xs">{formatDuration(duration)}</TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ─── CLIENTES ─── */}
        <TabsContent value="clients" className="space-y-4">
          {clients.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">No hay clientes registrados</p>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-medium">Total Clientes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{clients.length}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-medium">Gasto Total</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold text-green-600">{formatCurrency(clients.reduce((s, c) => s + c.totalSpent, 0))}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-medium">Total Citas</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{clients.reduce((s, c) => s + c.totalAppointments, 0)}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-medium">Total Ventas</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">{clients.reduce((s, c) => s + c.totalSales, 0)}</p>
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardContent className="p-0 max-h-[600px] overflow-auto">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background">
                      <TableRow>
                        <TableHead>Nombre</TableHead>
                        <TableHead>Teléfono</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Empresa</TableHead>
                        <TableHead>Total Gastado</TableHead>
                        <TableHead>Citas</TableHead>
                        <TableHead>Ventas</TableHead>
                        <TableHead>Última Cita</TableHead>
                        <TableHead>Sucursal Favorita</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {clients.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">{c.name}</TableCell>
                          <TableCell>{c.phone ?? '-'}</TableCell>
                          <TableCell>{c.email ?? '-'}</TableCell>
                          <TableCell>{c.company.name}</TableCell>
                          <TableCell className="font-medium">{formatCurrency(c.totalSpent)}</TableCell>
                          <TableCell>{c.totalAppointments}</TableCell>
                          <TableCell>{c.totalSales}</TableCell>
                          <TableCell>{c.lastAppointmentDate ? formatDate(c.lastAppointmentDate) : '-'}</TableCell>
                          <TableCell>{c.favoriteBranch?.name ?? '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* ─── LOGS ─── */}
        <TabsContent value="logs" className="space-y-4">
          <div className="flex items-end gap-4 flex-wrap">
            <div className="space-y-2">
              <label className="text-sm font-medium">Fecha Inicio</label>
              <Input
                type="date"
                value={logStartDate}
                onChange={(e) => setLogStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Fecha Fin</label>
              <Input
                type="date"
                value={logEndDate}
                onChange={(e) => setLogEndDate(e.target.value)}
              />
            </div>
            <Button onClick={fetchAuthLogs}>
              <Clock className="h-4 w-4 mr-2" />
              Consultar
            </Button>
          </div>

          {authLogs.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Haz clic en "Consultar" para ver los logs</p>
          ) : (
            <Card>
              <CardContent className="p-0 max-h-[600px] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-background">
                    <TableRow>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Acción</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Duración</TableHead>
                      <TableHead>IP</TableHead>
                      <TableHead>User-Agent</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {authLogs.map((log) => {
                      const { browser, os } = parseUserAgent(log.userAgent)
                      return (
                        <TableRow key={log.id}>
                          <TableCell className="font-medium">{log.user.name}</TableCell>
                          <TableCell>{log.user.email}</TableCell>
                          <TableCell>
                            <Badge className={roleBadge[log.user.role] ?? ''}>{roleLabel[log.user.role] ?? log.user.role}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={log.action === 'login' ? 'default' : 'secondary'}>
                              {log.action === 'login' ? 'Login' : 'Logout'}
                            </Badge>
                          </TableCell>
                          <TableCell>{log.company?.name ?? '-'}</TableCell>
                          <TableCell>{formatDateTime(log.timestamp)}</TableCell>
                          <TableCell className="font-mono text-xs">{formatDuration(log.duration)}</TableCell>
                          <TableCell className="font-mono text-xs">{log.ipAddress ?? '-'}</TableCell>
                          <TableCell className="text-xs">{browser} / {os}</TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!deletingUser} onOpenChange={() => setDeletingUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar Usuario</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de eliminar a "{deletingUser?.name}" ({deletingUser?.email})? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingUser(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => deletingUser && deleteProfUser(deletingUser)}>Eliminar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deletingCompany} onOpenChange={() => setDeletingCompany(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar Empresa</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de eliminar "{deletingCompany?.name}"? Se borrarán todos sus datos (usuarios, sucursales, citas, ventas, etc.). Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingCompany(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => deletingCompany && deleteCompany(deletingCompany)}>Eliminar Empresa</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}