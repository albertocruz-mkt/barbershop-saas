import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Calendar, Clock, MapPin, Loader2, XCircle, User, Phone, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { formatCurrency } from '@/lib/utils'
import { useTheme } from '@/context/ThemeContext'
import toast from 'react-hot-toast'

interface CustomerAppointment {
  id: string
  date: string
  startTime: string
  endTime: string
  status: string
  clientName: string
  clientPhone?: string
  depositAmount?: number
  paymentStatus?: string
  professional: { id: string; name: string }
  branch: { id: string; name: string; address?: string; whatsappPhone?: string; whatsappEnabled?: boolean; whatsappTemplate?: string }
  services: Array<{ service: { id: string; name: string; price: number } }>
}

const DEFAULT_WHATSAPP_TEMPLATE = 'Hola {nombre_cliente}, te confirmamos tu cita de {servicio} el {fecha} a las {hora} con {profesional} en {sucursal}. Tu número de cita es {numero_cita}.'

function buildWhatsAppLink(apt: CustomerAppointment): string | null {
  const branch = apt.branch
  if (!branch.whatsappEnabled || !branch.whatsappPhone) return null
  const serviceNames = apt.services.map(s => s.service.name).join(', ')
  const template = branch.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE
  const message = template
    .replace(/{nombre_cliente}/g, apt.clientName)
    .replace(/{servicio}/g, serviceNames)
    .replace(/{fecha}/g, apt.date)
    .replace(/{hora}/g, apt.startTime)
    .replace(/{profesional}/g, apt.professional.name)
    .replace(/{sucursal}/g, branch.name)
    .replace(/{total}/g, '')
    .replace(/{numero_cita}/g, apt.id)
  const cleanPhone = branch.whatsappPhone.replace(/[^0-9]/g, '')
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
}

const statusLabels: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  pending_payment: { label: 'Pendiente de pago', variant: 'secondary' },
  pending_confirmation: { label: 'Pendiente de confirmación', variant: 'secondary' },
  reserved_no_payment: { label: 'Reservada (sin pago)', variant: 'outline' },
  confirmed: { label: 'Confirmada', variant: 'default' },
  completed: { label: 'Completada', variant: 'default' },
  cancelled: { label: 'Cancelada', variant: 'destructive' },
  no_show: { label: 'No asistió', variant: 'destructive' },
}

export default function MisCitasPage() {
  const navigate = useNavigate()
  const { theme } = useTheme()
  const LogoIcon = theme.icons.Logo
  const [appointments, setAppointments] = useState<CustomerAppointment[]>([])
  const [loading, setLoading] = useState(true)
  const [cancelling, setCancelling] = useState<string | null>(null)

  const fetchAppointments = async () => {
    try {
      const token = localStorage.getItem('token')
      if (!token) { navigate('/login'); return }
      const res = await fetch('/api/public/customer-appointments', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setAppointments(data)
    } catch {
      toast.error('Error al cargar tus citas')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchAppointments() }, [])

  const cancelAppointment = async (id: string) => {
    setCancelling(id)
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`/api/public/customer-appointments/${id}/cancel`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error()
      toast.success('Cita cancelada exitosamente')
      fetchAppointments()
    } catch {
      toast.error('Error al cancelar la cita')
    } finally {
      setCancelling(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const formatDate = (d: string) => {
    return new Date(d + 'T00:00:00').toLocaleDateString('es-MX', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    })
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
            </Button>
            <div className="flex items-center gap-2 font-bold text-lg">
              <LogoIcon className="h-5 w-5 text-primary" />
              <span>{theme.labels.appName}</span>
            </div>
          </div>
          <Button variant="ghost" onClick={() => navigate('/buscar')}>
            Nueva Reserva
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-3xl">
        {appointments.length === 0 ? (
          <div className="text-center py-16">
            <Calendar className="h-16 w-16 mx-auto mb-4 text-muted-foreground opacity-50" />
            <h2 className="text-2xl font-semibold mb-2">No tienes citas registradas</h2>
            <p className="text-muted-foreground mb-6">Reserva tu primera cita ahora</p>
            <Button onClick={() => navigate('/buscar')}>Buscar {theme.labels.businessTypePlural}</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {appointments.map((apt) => {
              const st = statusLabels[apt.status] || { label: apt.status, variant: 'secondary' as const }
              return (
                <Card key={apt.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                          {apt.branch.name}
                          <Badge variant={st.variant}>{st.label}</Badge>
                        </CardTitle>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="h-4 w-4" />
                        <span>{formatDate(apt.date)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        <span>{apt.startTime} - {apt.endTime}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <User className="h-4 w-4" />
                        <span>{apt.professional.name}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <MapPin className="h-4 w-4" />
                        <span className="truncate">{apt.branch.address || apt.branch.name}</span>
                      </div>
                    </div>

                    {apt.services.length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Servicios:</p>
                        <div className="space-y-1">
                          {apt.services.map((s, i) => (
                            <div key={i} className="flex justify-between text-sm">
                              <span>{s.service.name}</span>
                              <span>{formatCurrency(s.service.price)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {apt.depositAmount && apt.depositAmount > 0 && (
                      <div className="text-sm">
                        <span className="text-muted-foreground">Seña pagada: </span>
                        <span className="font-medium">{formatCurrency(apt.depositAmount)}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-2">
                      {(() => {
                        const waLink = buildWhatsAppLink(apt)
                        return waLink ? (
                          <a href={waLink} target="_blank" rel="noopener noreferrer">
                            <Button size="sm" className="gap-2 bg-green-600 hover:bg-green-700">
                              <MessageCircle className="h-4 w-4" />
                              WhatsApp
                            </Button>
                          </a>
                        ) : null
                      })()}
                      {(apt.status === 'pending_payment' || apt.status === 'pending_confirmation' || apt.status === 'reserved_no_payment') && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => cancelAppointment(apt.id)}
                          disabled={cancelling === apt.id}
                        >
                          {cancelling === apt.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1" />
                          ) : (
                            <XCircle className="h-4 w-4 mr-1" />
                          )}
                          Cancelar cita
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
