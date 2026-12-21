import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Loader2, ChevronLeft, ChevronRight, Check, ShoppingCart, CreditCard, Banknote, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { formatCurrency, getLocalDateString } from '@/lib/utils'
import { useTheme } from '@/context/ThemeContext'
import InstallBanner from '@/components/InstallBanner'
import toast from 'react-hot-toast'

interface BranchDetail {
  id: string
  name: string
  address?: string
  company: { id: string; name: string; slug: string }
  professionals: Array<{ id: string; name: string; photo?: string; schedule?: string; blocks?: Array<{ dayOfWeek: number; startTime: string; endTime: string }> }>
  services: Array<{ id: string; name: string; description?: string; duration: number; price: number }>
}

interface ProductOption {
  id: string
  name: string
  description?: string
  salePrice: number
  stock: number
  unit: string
}

interface CartProduct {
  productId: string
  name: string
  quantity: number
  price: number
  maxStock: number
}

export default function BookingPage() {
  const { branchId } = useParams<{ branchId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useTheme()
  const LogoIcon = theme.icons.Logo

  const themePrefix = location.pathname.startsWith('/barber') ? '/barber'
    : location.pathname.startsWith('/salon') ? '/salon'
    : location.pathname.startsWith('/unias') ? '/unias'
    : ''
  const [branch, setBranch] = useState<BranchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState(1)
  const [submitting, setSubmitting] = useState(false)

  // Step 1: Services
  const [services, setServices] = useState<Array<{ id: string; name: string; description?: string; duration: number; price: number }>>([])
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([])

  // Step 2: Professional
  const [selectedProfessional, setSelectedProfessional] = useState<string>('')

  // Step 3: Date & time
  const [selectedDate, setSelectedDate] = useState('')
  const [timeSlots, setTimeSlots] = useState<string[]>([])
  const [selectedTime, setSelectedTime] = useState('')
  const [loadingSlots, setLoadingSlots] = useState(false)

  // Step 4: Customer data
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [password, setPassword] = useState('')
  const [wantRegister, setWantRegister] = useState(false)
  const [verificationCode, setVerificationCode] = useState('')
  const [sentCode, setSentCode] = useState('')
  const [sendingCode, setSendingCode] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [codeVerified, setCodeVerified] = useState(false)

  // Step 5: Products
  const [products, setProducts] = useState<ProductOption[]>([])
  const [cartProducts, setCartProducts] = useState<CartProduct[]>([])

  // Step 6: Payment
  const [paymentMethod, setPaymentMethod] = useState<'deposit' | 'cash'>('deposit')

  useEffect(() => {
    if (!branchId) return
    setLoading(true)
    fetch(`/api/public/branches/${branchId}`)
      .then(r => r.json())
      .then(data => {
        setBranch(data)
        setServices(data.services || [])
        return fetch(`/api/public/products/${data.company.id}`)
      })
      .then(r => r.json())
      .then(data => setProducts(data || []))
      .catch(() => toast.error('Error al cargar datos'))
      .finally(() => setLoading(false))
  }, [branchId])

  useEffect(() => {
    if (!selectedProfessional || !selectedDate || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return
    setLoadingSlots(true)
    setSelectedTime('')
    fetch(`/api/public/professionals/${branchId}/availability?date=${selectedDate}&professionalId=${selectedProfessional}`)
      .then(r => r.json())
      .then(data => {
        const prof = data.professionals?.find((p: any) => p.id === selectedProfessional)
        setTimeSlots(prof?.slots || [])
      })
      .catch(() => setTimeSlots([]))
      .finally(() => setLoadingSlots(false))
  }, [selectedProfessional, selectedDate, branchId])

  const toggleService = (id: string) => {
    setSelectedServiceIds(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    )
  }

  const sendVerificationCode = async () => {
    if (!clientPhone.trim()) return
    setSendingCode(true)
    try {
      const res = await fetch('/api/public/send-verification-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clientPhone }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSentCode(data.code)
      setCodeSent(true)
      toast.success('Código de verificación enviado (simulado)')
    } catch {
      toast.error('Error al enviar código')
    } finally {
      setSendingCode(false)
    }
  }

  const verifyCode = () => {
    if (verificationCode === sentCode) {
      setCodeVerified(true)
      toast.success('Código verificado correctamente')
    } else {
      toast.error('Código incorrecto')
    }
  }

  const addProduct = (product: ProductOption) => {
    setCartProducts(prev => {
      const existing = prev.find(p => p.productId === product.id)
      if (existing) {
        return prev.map(p =>
          p.productId === product.id
            ? { ...p, quantity: Math.min(p.quantity + 1, p.maxStock) }
            : p
        )
      }
      return [...prev, { productId: product.id, name: product.name, quantity: 1, price: product.salePrice, maxStock: product.stock }]
    })
  }

  const updateProductQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCartProducts(prev => prev.filter(p => p.productId !== productId))
      return
    }
    setCartProducts(prev =>
      prev.map(p =>
        p.productId === productId ? { ...p, quantity: Math.min(quantity, p.maxStock) } : p
      )
    )
  }

  const totalServices = services
    .filter(s => selectedServiceIds.includes(s.id))
    .reduce((sum, s) => sum + s.price, 0)
  const totalProducts = cartProducts.reduce((sum, p) => sum + p.price * p.quantity, 0)
  const total = totalServices + totalProducts
  const depositAmount = total * 0.2

  const endTime = selectedTime
    ? (() => {
        const maxDuration = Math.max(...services
          .filter(s => selectedServiceIds.includes(s.id))
          .map(s => s.duration), 30)
        const [h, m] = selectedTime.split(':').map(Number)
        const totalMin = h * 60 + m + maxDuration
        const endH = Math.floor(totalMin / 60).toString().padStart(2, '0')
        const endM = (totalMin % 60).toString().padStart(2, '0')
        return `${endH}:${endM}`
      })()
    : ''

  const canProceed = (s: number) => {
    switch (s) {
      case 1: return selectedServiceIds.length > 0
      case 2: return !!selectedProfessional
      case 3: return !!selectedDate && !!selectedTime
      case 4: return clientName.trim() && clientPhone.trim() && (!wantRegister || (wantRegister && codeVerified))
      case 5: return true // products are optional
      default: return true
    }
  }

  const handleSubmit = async () => {
    if (!branch || !selectedProfessional || !selectedDate || !selectedTime) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: branch.company.id,
          branchId: branch.id,
          professionalId: selectedProfessional,
          clientName,
          clientPhone,
          clientEmail: clientEmail || undefined,
          date: selectedDate,
          startTime: selectedTime,
          endTime,
          serviceIds: selectedServiceIds,
          productItems: cartProducts.map(p => ({ productId: p.productId, quantity: p.quantity })),
          paymentMethod,
          password: wantRegister && password ? password : undefined,
          verificationCode: codeVerified ? verificationCode : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al crear reserva')

      toast.success('¡Reserva creada con éxito!')
      const token = data.guestToken

      if (paymentMethod === 'deposit') {
        const payRes = await fetch('/api/public/create-payment-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ appointmentId: data.appointment.id, amount: data.depositAmount }),
        })
        const payData = await payRes.json()
        if (payRes.ok) {
          toast.success('Pago de seña procesado exitosamente')
          await fetch('/api/public/confirm-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ appointmentId: data.appointment.id, paymentIntentId: payData.paymentIntentId }),
          })
        }
      }

      const waClientLink = data.whatsappClientLink || ''
      const waProfLink = data.whatsappProfessionalLink || ''
      navigate(`${themePrefix}/sucursal/${branchId}/reservar/exito?token=${token}&whatsappClient=${encodeURIComponent(waClientLink)}&whatsappProf=${encodeURIComponent(waProfLink)}`)
    } catch (err: any) {
      toast.error(err.message || 'Error al crear reserva')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!branch) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-lg text-muted-foreground">Sucursal no encontrada</p>
        <Button onClick={() => navigate(`${themePrefix}/buscar`)}>Volver a buscar</Button>
      </div>
    )
  }

  const totalSteps = 6

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto px-4 py-4 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(`${themePrefix}/buscar`)}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2 font-bold text-lg">
            <LogoIcon className="h-5 w-5 text-primary" />
            <span>{branch.name}</span>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Step indicator */}
        <div className="flex items-center justify-center gap-1 mb-8 overflow-x-auto">
          {Array.from({ length: totalSteps }, (_, i) => i + 1).map((s) => (
            <div key={s} className="flex items-center gap-1">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium shrink-0 ${
                step === s ? 'bg-primary text-primary-foreground' :
                step > s ? 'bg-primary/20 text-primary' :
                'bg-muted text-muted-foreground'
              }`}>
                {step > s ? <Check className="h-3 w-3" /> : s}
              </div>
              {s < totalSteps && <div className={`w-6 h-0.5 ${step > s ? 'bg-primary' : 'bg-muted'}`} />}
            </div>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {step === 1 && 'Selecciona los servicios'}
              {step === 2 && `Elige tu ${theme.labels.professional}`}
              {step === 3 && 'Fecha y hora'}
              {step === 4 && 'Tus datos'}
              {step === 5 && 'Agrega productos (opcional)'}
              {step === 6 && 'Resumen y pago'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Step 1: Services */}
            {step === 1 && (
              <div className="space-y-3">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className={`p-4 rounded-lg border cursor-pointer transition-colors ${
                      selectedServiceIds.includes(svc.id)
                        ? 'border-primary bg-primary/5'
                        : 'hover:border-muted-foreground/20'
                    }`}
                    onClick={() => toggleService(svc.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{svc.name}</p>
                        {svc.description && <p className="text-sm text-muted-foreground">{svc.description}</p>}
                        <p className="text-xs text-muted-foreground mt-1">{svc.duration} min</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{formatCurrency(svc.price)}</p>
                        <div className={`w-5 h-5 rounded border-2 mt-1 ml-auto flex items-center justify-center ${
                          selectedServiceIds.includes(svc.id)
                            ? 'border-primary bg-primary'
                            : 'border-muted-foreground/30'
                        }`}>
                          {selectedServiceIds.includes(svc.id) && <Check className="h-3 w-3 text-white" />}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {services.length === 0 && <p className="text-center text-muted-foreground py-4">No hay servicios disponibles</p>}
              </div>
            )}

            {/* Step 2: Professional */}
            {step === 2 && (
              <div className="space-y-3">
                <RadioGroup value={selectedProfessional} onValueChange={setSelectedProfessional}>
                  {branch.professionals.map((prof) => {
                    const days = prof.blocks && prof.blocks.length > 0
                      ? [...new Set(prof.blocks.map(b => b.dayOfWeek))].sort()
                      : null
                    const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
                    const daysText = days
                      ? days.map(d => dayNames[d]).join(', ')
                      : 'Todos los días'
                    return (
                      <div key={prof.id} className="flex items-center gap-3 p-4 rounded-lg border has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                        <RadioGroupItem value={prof.id} id={prof.id} />
                        <Label htmlFor={prof.id} className="flex-1 cursor-pointer">
                          <span className="font-medium">{prof.name}</span>
                          <p className="text-xs text-muted-foreground mt-0.5">{daysText}</p>
                        </Label>
                      </div>
                    )
                  })}
                </RadioGroup>
                {branch.professionals.length === 0 && <p className="text-center text-muted-foreground py-4">No hay {theme.labels.professionalPlural} disponibles</p>}
              </div>
            )}

            {/* Step 3: Date & time */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="date">Fecha</Label>
                  <Input id="date" type="date" value={selectedDate}
                    onChange={(e) => { setSelectedDate(e.target.value); setSelectedTime('') }}
                    min={getLocalDateString()} />
                </div>
                {loadingSlots && <div className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}
                {!loadingSlots && selectedDate && timeSlots.length > 0 && (
                  <div className="space-y-2">
                    <Label>Horarios disponibles</Label>
                    <div className="grid grid-cols-4 gap-2">
                      {timeSlots.map((slot) => (
                        <Button key={slot} variant={selectedTime === slot ? 'default' : 'outline'} size="sm" onClick={() => setSelectedTime(slot)}>
                          {slot}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                {!loadingSlots && selectedDate && timeSlots.length === 0 && (
                  <p className="text-center text-muted-foreground">No hay horarios disponibles para esta fecha</p>
                )}
              </div>
            )}

            {/* Step 4: Customer data + verification */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nombre *</Label>
                  <Input id="name" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Tu nombre" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Teléfono *</Label>
                  <Input id="phone" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="+52 555 123 4567" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email (opcional)</Label>
                  <Input id="email" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="correo@ejemplo.com" />
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="wantRegister" checked={wantRegister}
                    onChange={(e) => setWantRegister(e.target.checked)}
                    className="rounded border-muted-foreground/30" />
                  <Label htmlFor="wantRegister">Crear una cuenta con estos datos</Label>
                </div>
                {wantRegister && (
                  <div className="space-y-3 pl-6 border-l-2 border-primary/20">
                    <div className="space-y-2">
                      <Label htmlFor="password">Contraseña</Label>
                      <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" />
                    </div>
                    <div className="space-y-2">
                      <Label>Verificación de teléfono</Label>
                      {!codeSent ? (
                        <Button variant="outline" size="sm" onClick={sendVerificationCode} disabled={sendingCode || !clientPhone.trim()}>
                          {sendingCode ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Smartphone className="h-4 w-4 mr-1" />}
                          Enviar código de verificación
                        </Button>
                      ) : !codeVerified ? (
                        <div className="flex gap-2">
                          <Input placeholder="Código de 4 dígitos" value={verificationCode}
                            onChange={(e) => setVerificationCode(e.target.value)} maxLength={4} />
                          <Button variant="outline" size="sm" onClick={verifyCode} disabled={verificationCode.length !== 4}>
                            Verificar
                          </Button>
                        </div>
                      ) : (
                        <p className="text-sm text-green-600 flex items-center gap-1">
                          <Check className="h-4 w-4" /> Teléfono verificado
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 5: Products */}
            {step === 5 && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">Selecciona productos adicionales para tu visita (opcional)</p>
                {products.map((prod) => {
                  const inCart = cartProducts.find(p => p.productId === prod.id)
                  return (
                    <div key={prod.id} className="flex items-center justify-between p-3 rounded-lg border">
                      <div>
                        <p className="font-medium text-sm">{prod.name}</p>
                        <p className="text-sm text-muted-foreground">{formatCurrency(prod.salePrice)}</p>
                        <p className="text-xs text-muted-foreground">Stock: {prod.stock} {prod.unit}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {inCart ? (
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="outline" onClick={() => updateProductQuantity(prod.id, inCart.quantity - 1)}>-</Button>
                            <span className="w-6 text-center text-sm">{inCart.quantity}</span>
                            <Button size="sm" variant="outline" onClick={() => updateProductQuantity(prod.id, inCart.quantity + 1)} disabled={inCart.quantity >= prod.stock}>+</Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => addProduct(prod)} disabled={prod.stock <= 0}>
                            Agregar
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
                {products.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No hay productos disponibles</p>}
              </div>
            )}

            {/* Step 6: Summary & payment */}
            {step === 6 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <h3 className="font-semibold">Servicios</h3>
                  {services.filter(s => selectedServiceIds.includes(s.id)).map(s => (
                    <div key={s.id} className="flex justify-between text-sm">
                      <span>{s.name} ({s.duration} min)</span>
                      <span>{formatCurrency(s.price)}</span>
                    </div>
                  ))}
                </div>
                {cartProducts.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-semibold">Productos</h3>
                    {cartProducts.map(p => (
                      <div key={p.productId} className="flex justify-between text-sm">
                        <span>{p.name} x{p.quantity}</span>
                        <span>{formatCurrency(p.price * p.quantity)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>{theme.labels.professional}</span>
                  <span>{branch.professionals.find(p => p.id === selectedProfessional)?.name || ''}</span>
                </div>
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>Fecha</span>
                  <span>{selectedDate} {selectedTime} - {endTime}</span>
                </div>
                <Separator />
                <div className="flex justify-between font-semibold text-lg">
                  <span>Total</span>
                  <span>{formatCurrency(total)}</span>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold">Método de pago</h3>
                  <RadioGroup value={paymentMethod} onValueChange={(v: any) => setPaymentMethod(v)}>
                    <div className="flex items-center gap-3 p-3 rounded-lg border has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                      <RadioGroupItem value="deposit" id="deposit" />
                      <Label htmlFor="deposit" className="flex-1 cursor-pointer flex items-center gap-2">
                        <CreditCard className="h-4 w-4" />
                        <div>
                          <p className="font-medium">Pagar seña online (20%)</p>
                          <p className="text-sm text-muted-foreground">{formatCurrency(depositAmount)} - el resto en el local</p>
                        </div>
                      </Label>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg border has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                      <RadioGroupItem value="cash" id="cash" />
                      <Label htmlFor="cash" className="flex-1 cursor-pointer flex items-center gap-2">
                        <Banknote className="h-4 w-4" />
                        <div>
                          <p className="font-medium">Pagar en efectivo en el local</p>
                          <p className="text-sm text-muted-foreground">Sin pago online</p>
                        </div>
                      </Label>
                    </div>
                  </RadioGroup>
                </div>
              </div>
            )}

            {/* Navigation */}
            <div className="flex justify-between mt-8">
              {step > 1 ? (
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  <ChevronLeft className="mr-2 h-4 w-4" /> Anterior
                </Button>
              ) : <div />}
              {step < totalSteps ? (
                <Button onClick={() => setStep(step + 1)} disabled={!canProceed(step)}>
                  Siguiente <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={handleSubmit} disabled={submitting || !canProceed(step)}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Confirmar Reserva
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </main>
      <InstallBanner />
    </div>
  )
}
