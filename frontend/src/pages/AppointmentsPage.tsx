import { useState, useEffect, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Plus, Loader2, CalendarDays, MessageCircle } from 'lucide-react'
import {
  format,
  startOfWeek,
  addWeeks,
  subWeeks,
  eachDayOfInterval,
  isSameDay,
  addDays,
} from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import api from '@/lib/api'
import { useSocket } from '@/lib/socket'
import { useTheme } from '@/context/ThemeContext'
import type { Appointment, Branch, Professional } from '@/types'
import { formatTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'

const statusConfig: Record<string, { label: string; className: string; cardClass: string }> = {
  pending_payment: {
    label: 'Pendiente de Pago',
    className: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-100',
    cardClass: 'border-l-4 border-l-amber-400 bg-amber-50',
  },
  pending: {
    label: 'Pendiente',
    className: 'bg-yellow-100 text-yellow-800 border-yellow-300 hover:bg-yellow-100',
    cardClass: 'border-l-4 border-l-yellow-400 bg-yellow-50',
  },
  pending_confirmation: {
    label: 'Pendiente de Confirmación',
    className: 'bg-orange-100 text-orange-800 border-orange-300 hover:bg-orange-100',
    cardClass: 'border-l-4 border-l-orange-400 bg-orange-50',
  },
  reserved_no_payment: {
    label: 'Reservado (Sin Pago)',
    className: 'bg-purple-100 text-purple-800 border-purple-300 hover:bg-purple-100',
    cardClass: 'border-l-4 border-l-purple-400 bg-purple-50',
  },
  paid: {
    label: 'Pagado',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-100',
    cardClass: 'border-l-4 border-l-emerald-400 bg-emerald-50',
  },
  confirmed: {
    label: 'Confirmado',
    className: 'bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-100',
    cardClass: 'border-l-4 border-l-blue-400 bg-blue-50',
  },
  completed: {
    label: 'Completado',
    className: 'bg-green-100 text-green-800 border-green-300 hover:bg-green-100',
    cardClass: 'border-l-4 border-l-green-400 bg-green-50',
  },
  cancelled: {
    label: 'Cancelado',
    className: 'bg-red-100 text-red-800 border-red-300 hover:bg-red-100',
    cardClass: 'border-l-4 border-l-red-400 bg-red-50',
  },
  no_show: {
    label: 'No Asistió',
    className: 'bg-gray-100 text-gray-800 border-gray-300 hover:bg-gray-100',
    cardClass: 'border-l-4 border-l-gray-400 bg-gray-50',
  },
}

const statusLabels: Record<string, string> = {
  pending_payment: 'Pendiente de Pago',
  pending: 'Pendiente',
  pending_confirmation: 'Pendiente de Confirmación',
  reserved_no_payment: 'Reservado',
  paid: 'Pagado',
  confirmed: 'Confirmado',
  completed: 'Completado',
  cancelled: 'Cancelado',
  no_show: 'No Asistió',
}

export default function AppointmentsPage() {
  const navigate = useNavigate()
  const { theme } = useTheme()
  const [currentWeekStart, setCurrentWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  )
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [professionals, setProfessionals] = useState<Professional[]>([])
  const [loading, setLoading] = useState(true)
  const [branchFilter, setBranchFilter] = useState<string>('')
  const [professionalFilter, setProfessionalFilter] = useState<string>('')
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [updating, setUpdating] = useState(false)
  const { on } = useSocket()

  // Real-time updates
  useEffect(() => {
    const unsubCreated = on('appointment:created', (appointment: Appointment) => {
      setAppointments((prev) => [...prev, appointment])
      toast.success('Nueva cita creada')
    })

    const unsubUpdated = on('appointment:updated', (appointment: Appointment) => {
      setAppointments((prev) => prev.map((a) => (a.id === appointment.id ? appointment : a)))
    })

    const unsubCancelled = on('appointment:cancelled', (appointment: Appointment) => {
      setAppointments((prev) => prev.map((a) => (a.id === appointment.id ? { ...a, status: 'cancelled' as const } : a)))
      toast('Cita cancelada', { icon: '🔴' })
    })

    return () => {
      unsubCreated()
      unsubUpdated()
      unsubCancelled()
    }
  }, [on])

  const weekDays = useMemo(
    () => eachDayOfInterval({ start: currentWeekStart, end: addDays(currentWeekStart, 6) }),
    [currentWeekStart]
  )

  const weekRange = useMemo(() => {
    const start = weekDays[0]
    const end = weekDays[6]
    const sameMonth = start.getMonth() === end.getMonth()
    if (sameMonth) {
      return `${format(start, 'd', { locale: es })} - ${format(end, "d 'de' MMMM, yyyy", { locale: es })}`
    }
    return `${format(start, "d 'de' MMMM", { locale: es })} - ${format(end, "d 'de' MMMM, yyyy", { locale: es })}`
  }, [weekDays])

  const appointmentsByDay = useMemo(() => {
    const map: Record<string, Appointment[]> = {}
    weekDays.forEach((day) => {
      const key = format(day, 'yyyy-MM-dd')
      map[key] = []
    })
    appointments.forEach((a) => {
      const dateKey = a.date.slice(0, 10)
      if (map[dateKey]) {
        map[dateKey].push(a)
      }
    })
    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => a.startTime.localeCompare(b.startTime))
    })
    return map
  }, [appointments, weekDays])

  const fetchAppointments = async () => {
    try {
      const params: Record<string, string> = {
        startDate: format(weekDays[0], 'yyyy-MM-dd'),
        endDate: format(weekDays[6], 'yyyy-MM-dd'),
      }
      if (branchFilter) params.branchId = branchFilter
      if (professionalFilter) params.professionalId = professionalFilter
      const { data } = await api.get('/api/appointments', { params })
      setAppointments(data.data ?? data)
    } catch {
      toast.error('Error al cargar citas')
    }
  }

  const fetchFilters = async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        api.get('/api/branches'),
        api.get('/api/professionals'),
      ])
      setBranches(bRes.data.data ?? bRes.data)
      setProfessionals(pRes.data.data ?? pRes.data)
    } catch {
      toast.error('Error al cargar filtros')
    }
  }

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      await Promise.all([fetchAppointments(), fetchFilters()])
      setLoading(false)
    }
    load()
  }, [currentWeekStart, branchFilter, professionalFilter])

  const goPrevWeek = () => setCurrentWeekStart((w) => subWeeks(w, 1))
  const goNextWeek = () => setCurrentWeekStart((w) => addWeeks(w, 1))
  const goToday = () => setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))

  const updateStatus = async (id: string, status: string) => {
    setUpdating(true)
    try {
      await api.put(`/api/appointments/${id}/status`, { status })
      toast.success(`Cita ${statusLabels[status]?.toLowerCase() ?? status}`)
      setSelected(null)
      fetchAppointments()
    } catch {
      toast.error('Error al actualizar estado')
    } finally {
      setUpdating(false)
    }
  }

  const isToday = (date: Date) => isSameDay(date, new Date())

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Citas</h1>
          <p className="text-muted-foreground">Gestiona las citas del negocio</p>
        </div>
        <Button onClick={() => navigate('/appointments/new')}>
          <Plus className="mr-2 h-4 w-4" />
          Nueva Cita
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1">
          <Label htmlFor="branch-filter">Sucursal</Label>
          <Select value={branchFilter} onValueChange={(v) => { setBranchFilter(v); setProfessionalFilter('') }}>
            <SelectTrigger id="branch-filter" className="w-[200px]">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="professional-filter">{theme.labels.professional}</Label>
          <Select value={professionalFilter} onValueChange={setProfessionalFilter}>
            <SelectTrigger id="professional-filter" className="w-[200px]">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {professionals
                .filter((p) => !branchFilter || p.branchId === branchFilter)
                .map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-4">
            <Button variant="outline" size="sm" onClick={goPrevWeek}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-muted-foreground" />
              <span className="font-medium">{weekRange}</span>
              <Button variant="ghost" size="sm" onClick={goToday} className="text-xs">
                Hoy
              </Button>
            </div>
            <Button variant="outline" size="sm" onClick={goNextWeek}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="overflow-x-auto">
            <div className="grid grid-cols-7 gap-2 min-w-[700px]">
              {weekDays.map((day) => {
                const key = format(day, 'yyyy-MM-dd')
                const dayAppointments = appointmentsByDay[key] ?? []
                const today = isToday(day)
                return (
                  <div key={key} className="min-h-[300px]">
                    <div
                      className={`text-center py-2 rounded-t-lg ${
                        today ? 'bg-primary/10 font-bold' : ''
                      }`}
                    >
                      <div className="text-xs text-muted-foreground uppercase">
                        {format(day, 'EEEE', { locale: es })}
                      </div>
                      <div className={`text-lg ${today ? 'text-primary' : ''}`}>
                        {format(day, 'd', { locale: es })}
                      </div>
                    </div>
                    <div className="space-y-2 mt-1">
                      {dayAppointments.length === 0 ? (
                        <p className="text-xs text-center text-muted-foreground py-4">
                          Sin citas
                        </p>
                      ) : (
                        dayAppointments.map((apt) => (
                          <button
                            key={apt.id}
                            type="button"
                            onClick={() => setSelected(apt)}
                            className={`w-full text-left rounded-lg border p-2 hover:opacity-80 transition-colors space-y-1 ${statusConfig[apt.status]?.cardClass ?? 'border-border'}`}
                          >
                            <div className="text-xs font-semibold text-primary">
                              {formatTime(apt.startTime)} - {formatTime(apt.endTime)}
                            </div>
                            <div className="text-sm font-medium truncate">
                              {apt.clientName}
                            </div>
                            {apt.services && apt.services.length > 0 && (
                              <div className="text-xs text-muted-foreground truncate">
                                {apt.services.map((s) => s.service?.name).filter(Boolean).join(', ')}
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs text-muted-foreground truncate">
                                {apt.professional?.name ?? ''}
                              </span>
                              <Badge
                                className={`text-[10px] px-1.5 py-0 leading-none ${statusConfig[apt.status]?.className ?? ''}`}
                              >
                                {statusConfig[apt.status]?.label ?? apt.status}
                              </Badge>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={() => setSelected(null)}>
        <DialogContent className="sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>Detalle de Cita</DialogTitle>
                <DialogDescription>
                  Información completa de la cita
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Cliente</Label>
                    <p className="font-medium">{selected.clientName}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Estado</Label>
                    <div className="mt-1">
                      <Badge className={statusConfig[selected.status]?.className ?? ''}>
                        {statusConfig[selected.status]?.label ?? selected.status}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Teléfono</Label>
                    <p className="flex items-center gap-2">
                      {selected.clientPhone || '—'}
                      {selected.clientPhone && (
                        <a
                          href={`https://wa.me/${selected.clientPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                            `Hola ${selected.clientName}, tu cita es el ${selected.date.slice(0, 10).split('-').reverse().join('/')} a las ${selected.startTime} en ${selected.branch?.name || ''} con ${selected.professional?.name || ''}.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-green-600 hover:text-green-700"
                          title="Enviar WhatsApp"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      )}
                    </p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Email</Label>
                    <p>{selected.clientEmail || '—'}</p>
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Fecha y Hora</Label>
                  <p>
                    {(() => {
                      const [y, m, d] = selected.date.slice(0, 10).split('-')
                      const months = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
                      return `${parseInt(d)} de ${months[parseInt(m) - 1]}, ${y}`
                    })()} —{' '}
                    {formatTime(selected.startTime)} a {formatTime(selected.endTime)}
                  </p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">{theme.labels.professional}</Label>
                  <p>{selected.professional?.name ?? '—'}</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Sucursal</Label>
                  <p>{selected.branch?.name ?? '—'}</p>
                </div>
                {selected.services && selected.services.length > 0 && (
                  <div>
                    <Label className="text-xs text-muted-foreground">Servicios</Label>
                    <ul className="list-disc list-inside text-sm mt-1">
                      {selected.services.map((s) => (
                        <li key={s.id}>
                          {s.service?.name ?? 'Servicio'} — ${s.price.toFixed(2)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {selected.notes && (
                  <div>
                    <Label className="text-xs text-muted-foreground">Notas</Label>
                    <p className="text-sm">{selected.notes}</p>
                  </div>
                )}
              </div>
              <Separator />
              <DialogFooter className="gap-2">
                {(selected.status === 'pending_payment' || selected.status === 'pending' || selected.status === 'pending_confirmation' || selected.status === 'reserved_no_payment') && (
                  <>
                    <Button
                      variant="outline"
                      disabled={updating}
                      onClick={() => updateStatus(selected.id, 'cancelled')}
                    >
                      Cancelar
                    </Button>
                    <Button disabled={updating} onClick={() => updateStatus(selected.id, 'confirmed')}>
                      {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Confirmar
                    </Button>
                    <Button disabled={updating} onClick={() => updateStatus(selected.id, 'paid')}>
                      {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Pagado
                    </Button>
                  </>
                )}
                {selected.status === 'confirmed' && (
                  <>
                    <Button
                      variant="outline"
                      disabled={updating}
                      onClick={() => updateStatus(selected.id, 'cancelled')}
                    >
                      Cancelar
                    </Button>
                    <Button variant="outline" disabled={updating} onClick={() => updateStatus(selected.id, 'no_show')}>
                      No Asistió
                    </Button>
                    <Button disabled={updating} onClick={() => updateStatus(selected.id, 'paid')}>
                      {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Pagado
                    </Button>
                    <Button disabled={updating} onClick={() => updateStatus(selected.id, 'completed')}>
                      {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Completar
                    </Button>
                  </>
                )}
                {selected.status === 'paid' && (
                  <>
                    <Button
                      variant="outline"
                      disabled={updating}
                      onClick={() => updateStatus(selected.id, 'cancelled')}
                    >
                      Cancelar
                    </Button>
                    <Button disabled={updating} onClick={() => updateStatus(selected.id, 'completed')}>
                      {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Completar
                    </Button>
                  </>
                )}
                {selected.status === 'completed' && (
                  <Button variant="outline" onClick={() => setSelected(null)}>
                    Cerrar
                  </Button>
                )}
                {(selected.status === 'cancelled' || selected.status === 'no_show') && (
                  <Button variant="outline" onClick={() => setSelected(null)}>
                    Cerrar
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
