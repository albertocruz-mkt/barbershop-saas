import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ChevronLeft, ChevronRight, Check, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Branch, Service, Professional } from '@/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/ThemeContext'

const clientSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  phone: z.string().optional().default(''),
  email: z.string().email('Email inválido').optional().or(z.literal('')).default(''),
  notes: z.string().optional().default(''),
})

type ClientForm = z.infer<typeof clientSchema>

export default function NewAppointment() {
  const navigate = useNavigate()
  const { theme } = useTheme()
  const steps = [
    { num: 1, label: 'Sucursal' },
    { num: 2, label: 'Servicios' },
    { num: 3, label: theme.labels.professional },
    { num: 4, label: 'Fecha y Hora' },
    { num: 5, label: 'Cliente' },
  ]
  const [step, setStep] = useState(1)
  const [branches, setBranches] = useState<Branch[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [professionals, setProfessionals] = useState<Professional[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [selectedBranch, setSelectedBranch] = useState<string | null>(null)
  const [selectedServices, setSelectedServices] = useState<string[]>([])
  const [selectedProfessional, setSelectedProfessional] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState<string>('')
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [availableSlots, setAvailableSlots] = useState<string[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)

  const form = useForm<ClientForm>({
    resolver: zodResolver(clientSchema),
    defaultValues: { name: '', phone: '', email: '', notes: '' },
  })

  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const { data } = await api.get('/api/branches')
        setBranches(data.data ?? data)
      } catch {
        toast.error('Error al cargar sucursales')
      }
    }
    fetchBranches()
  }, [])

  useEffect(() => {
    if (step >= 2) {
      const fetchServices = async () => {
        try {
          const { data } = await api.get('/api/services')
          setServices(data.data ?? data)
        } catch {
          toast.error('Error al cargar servicios')
        }
      }
      fetchServices()
    }
  }, [step])

  useEffect(() => {
    if (step >= 3 && selectedBranch) {
      const fetchProfessionals = async () => {
        try {
          const { data } = await api.get('/api/professionals', {
            params: { branchId: selectedBranch },
          })
          setProfessionals(data.data ?? data)
        } catch {
          toast.error(`Error al cargar ${theme.labels.professionalPlural}`)
        }
      }
      fetchProfessionals()
    }
  }, [step, selectedBranch])

  useEffect(() => {
    if (step >= 4 && selectedProfessional && selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      const fetchSlots = async () => {
        setSlotsLoading(true)
        setSelectedSlot(null)
        try {
          const { data } = await api.get('/api/appointments/availability', {
            params: {
              professionalId: selectedProfessional,
              date: selectedDate,
            },
          })
          setAvailableSlots(data.slots ?? [])
        } catch {
          toast.error('Error al cargar disponibilidad')
          setAvailableSlots([])
        } finally {
          setSlotsLoading(false)
        }
      }
      fetchSlots()
    }
  }, [selectedProfessional, selectedDate])

  const toggleService = (serviceId: string) => {
    setSelectedServices((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId]
    )
  }

  const totalDuration = services
    .filter((s) => selectedServices.includes(s.id))
    .reduce((sum, s) => sum + s.duration, 0)

  const canNextStep = () => {
    switch (step) {
      case 1: return !!selectedBranch
      case 2: return selectedServices.length > 0
      case 3: return !!selectedProfessional
      case 4: return !!selectedDate && !!selectedSlot
      case 5: return !!selectedSlot && !!selectedDate && !!selectedProfessional
      default: return false
    }
  }

  const goNext = () => {
    if (!canNextStep()) return
    setStep((s) => Math.min(s + 1, 5))
  }

  const goBack = () => setStep((s) => Math.max(s - 1, 1))

  const onSubmit = async () => {
    const clientData = form.getValues()
    if (!clientData.name) {
      toast.error('El nombre del cliente es requerido')
      return
    }
    setSubmitting(true)
    try {
      let clientId: string | undefined

      if (clientData.phone) {
        const { data: existing } = await api.get('/api/clients', {
          params: { phone: clientData.phone },
        })
        const clients: any[] = existing.data ?? existing
        if (clients.length > 0) {
          clientId = clients[0].id
        }
      }

      if (!clientId) {
        const { data: newClient } = await api.post('/api/clients', {
          name: clientData.name,
          phone: clientData.phone || undefined,
          email: clientData.email || undefined,
        })
        clientId = newClient.data?.id ?? newClient.id
      }

      if (!selectedSlot) {
        toast.error('Selecciona un horario disponible')
        return
      }
      const [hours, minutes] = selectedSlot.split(':').map(Number)
      const startMinutes = hours * 60 + minutes
      const endMinutes = startMinutes + Math.max(totalDuration, 30)
      const endH = Math.floor(endMinutes / 60).toString().padStart(2, '0')
      const endM = (endMinutes % 60).toString().padStart(2, '0')
      const endTime = `${endH}:${endM}`

      const payload = {
        branchId: selectedBranch,
        professionalId: selectedProfessional,
        clientId,
        clientName: clientData.name,
        clientPhone: clientData.phone || undefined,
        clientEmail: clientData.email || undefined,
        date: selectedDate,
        startTime: selectedSlot,
        endTime,
        notes: clientData.notes || undefined,
        serviceIds: selectedServices,
      }

      const { data: created } = await api.post('/api/appointments', payload)
      const hasClientWA = created?.whatsappClientLink
      const hasProfWA = created?.whatsappProfessionalLink
      if (hasClientWA || hasProfWA) {
        toast.success(
          <div className="flex flex-col gap-2">
            <span>Cita creada</span>
            <div className="flex gap-2">
              {hasClientWA && (
                <a href={created.whatsappClientLink} target="_blank" rel="noopener noreferrer">
                  <span className="inline-flex items-center gap-1 bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700 cursor-pointer">
                    WhatsApp al cliente
                  </span>
                </a>
              )}
              {hasProfWA && (
                <a href={created.whatsappProfessionalLink} target="_blank" rel="noopener noreferrer">
                  <span className="inline-flex items-center gap-1 bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700 cursor-pointer">
                    WhatsApp al {theme.labels.professional}
                  </span>
                </a>
              )}
            </div>
          </div>,
          { duration: 15000 }
        )
      } else {
        toast.success('Cita creada exitosamente')
      }
      navigate('/appointments')
    } catch (err: any) {
      console.error('Submit error:', err)
      const msg = err?.response?.data?.error || err?.response?.data?.details?.[0]?.message || err?.message || 'Error al crear cita'
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const minDate = format(new Date(), 'yyyy-MM-dd')

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Nueva Cita</h1>
        <p className="text-muted-foreground">Agenda una nueva cita paso a paso</p>
      </div>

      <div className="flex items-center justify-between">
        {steps.map((s) => (
          <div key={s.num} className="flex items-center flex-1">
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium border-2 transition-colors',
                  step > s.num
                    ? 'bg-primary text-primary-foreground border-primary'
                    : step === s.num
                    ? 'border-primary text-primary'
                    : 'border-muted-foreground/30 text-muted-foreground'
                )}
              >
                {step > s.num ? <Check className="h-4 w-4" /> : s.num}
              </div>
              <span
                className={cn(
                  'text-sm hidden sm:inline',
                  step >= s.num ? 'text-foreground font-medium' : 'text-muted-foreground'
                )}
              >
                {s.label}
              </span>
            </div>
            {s.num < 5 && (
              <div
                className={cn(
                  'flex-1 h-px mx-2',
                  step > s.num ? 'bg-primary' : 'bg-border'
                )}
              />
            )}
          </div>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {step === 1 && 'Seleccionar Sucursal'}
            {step === 2 && 'Seleccionar Servicios'}
            {step === 3 && `Seleccionar ${theme.labels.professional}`}
            {step === 4 && 'Seleccionar Fecha y Hora'}
            {step === 5 && 'Datos del Cliente'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {branches.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => setSelectedBranch(branch.id)}
                  className={cn(
                    'rounded-lg border-2 p-4 text-left transition-all hover:border-primary/50',
                    selectedBranch === branch.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border'
                  )}
                >
                  <div className="flex items-start justify-between">
                    <div className="font-medium">{branch.name}</div>
                    {selectedBranch === branch.id && (
                      <Check className="h-5 w-5 text-primary" />
                    )}
                  </div>
                  {branch.address && (
                    <p className="text-sm text-muted-foreground mt-1">{branch.address}</p>
                  )}
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {services.map((service) => {
                const selected = selectedServices.includes(service.id)
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => toggleService(service.id)}
                    className={cn(
                      'rounded-lg border-2 p-4 text-left transition-all hover:border-primary/50',
                      selected ? 'border-primary bg-primary/5' : 'border-border'
                    )}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-medium">{service.name}</div>
                        <div className="text-sm text-muted-foreground">
                          {service.duration} min
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">${service.price.toFixed(2)}</span>
                        {selected && <Check className="h-5 w-5 text-primary" />}
                      </div>
                    </div>
                  </button>
                )
              })}
              {services.length === 0 && (
                <p className="text-muted-foreground col-span-2 text-center py-8">
                  No hay servicios disponibles
                </p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {professionals.map((prof) => {
                const days = prof.blocks && prof.blocks.length > 0
                  ? [...new Set(prof.blocks.map(b => b.dayOfWeek))].sort()
                  : null
                const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
                const daysText = days
                  ? days.map(d => dayNames[d]).join(', ')
                  : 'Todos los días'
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setSelectedProfessional(prof.id)}
                    className={cn(
                      'rounded-lg border-2 p-4 text-left transition-all hover:border-primary/50',
                      selectedProfessional === prof.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border'
                    )}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-medium">{prof.name}</div>
                        <p className="text-xs text-muted-foreground mt-1">{daysText}</p>
                      </div>
                      {selectedProfessional === prof.id && (
                        <Check className="h-5 w-5 text-primary" />
                      )}
                    </div>
                  </button>
                )
              })}
              {professionals.length === 0 && (
                <p className="text-muted-foreground col-span-2 text-center py-8">
                  No hay {theme.labels.professionalPlural.toLowerCase()} disponibles en esta sucursal
                </p>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="date">Fecha</Label>
                <Input
                  id="date"
                  type="date"
                  min={minDate}
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value)
                    setSelectedSlot(null)
                  }}
                />
              </div>
              {selectedDate && (
                <div className="space-y-2">
                  <Label>Horarios Disponibles</Label>
                  {slotsLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : availableSlots.length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">
                      No hay horarios disponibles para esta fecha
                    </p>
                  ) : (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {availableSlots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={cn(
                            'rounded-lg border-2 py-2 px-3 text-sm font-medium transition-all',
                            selectedSlot === slot
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border hover:border-primary/50'
                          )}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {totalDuration > 0 && (
                <p className="text-sm text-muted-foreground">
                  Duración total estimada: {totalDuration} min
                </p>
              )}
            </div>
          )}

          {step === 5 && (
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="client-name">Nombre *</Label>
                <Input id="client-name" {...form.register('name')} />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="client-phone">Teléfono</Label>
                  <Input id="client-phone" {...form.register('phone')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="client-email">Email</Label>
                  <Input id="client-email" type="email" {...form.register('email')} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="client-notes">Notas</Label>
                <Input id="client-notes" {...form.register('notes')} />
              </div>

              <Separator />
              <div className="rounded-lg bg-muted p-4 space-y-1 text-sm">
                <p><strong>Sucursal:</strong> {branches.find((b) => b.id === selectedBranch)?.name ?? '—'}</p>
                <p><strong>Servicios:</strong>{' '}
                  {services.filter((s) => selectedServices.includes(s.id)).map((s) => s.name).join(', ') || '—'}
                </p>
                <p><strong>{theme.labels.professional}:</strong> {professionals.find((p) => p.id === selectedProfessional)?.name ?? '—'}</p>
                <p><strong>Fecha:</strong> {selectedDate ? format(new Date(selectedDate), "d 'de' MMMM, yyyy", { locale: es }) : '—'}</p>
                <p><strong>Hora:</strong> {selectedSlot || '—'}</p>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="outline" onClick={step === 1 ? () => navigate('/appointments') : goBack}>
          {step === 1 ? 'Cancelar' : 'Anterior'}
        </Button>
        {step < 5 ? (
          <Button onClick={goNext} disabled={!canNextStep()}>
            Siguiente
            <ChevronRight className="ml-2 h-4 w-4" />
          </Button>
        ) : (
          <Button onClick={form.handleSubmit(onSubmit)} disabled={submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Crear Cita
          </Button>
        )}
      </div>
    </div>
  )
}
