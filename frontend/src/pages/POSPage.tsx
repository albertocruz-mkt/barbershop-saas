import { useState, useEffect, useCallback } from 'react'
import { Search, Plus, Minus, Trash2, ShoppingCart, Loader2, UserPlus, Check, FileText, CalendarCheck, Clock, Printer } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Product, Service, Client, Appointment, AppointmentService } from '@/types'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import InvoiceDialog from '@/components/invoicing/InvoiceDialog'

interface CartItem {
  id: string
  type: 'product' | 'service'
  name: string
  quantity: number
  unitPrice: number
  total: number
}

export default function POSPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState('products')
  const [cart, setCart] = useState<CartItem[]>([])
  const [clientSearch, setClientSearch] = useState('')
  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [saving, setSaving] = useState(false)
  const [successOpen, setSuccessOpen] = useState(false)
  const [saleTotal, setSaleTotal] = useState(0)
  const [clientCreateOpen, setClientCreateOpen] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [newClientPhone, setNewClientPhone] = useState('')
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false)
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false)
  const [lastSaleId, setLastSaleId] = useState('')
  const [lastSaleCart, setLastSaleCart] = useState<CartItem[]>([])
  const [lastSaleClient, setLastSaleClient] = useState('')
  const [lastSalePayment, setLastSalePayment] = useState('')

  const fetchData = useCallback(async () => {
    try {
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const [prodRes, servRes, aptRes] = await Promise.all([
        api.get('/api/products', { params: { isActive: true } }),
        api.get('/api/services', { params: { isActive: true } }),
        api.get('/api/appointments', { params: { date: today } }),
      ])
      setProducts(prodRes.data.data ?? prodRes.data)
      setServices(servRes.data.data ?? servRes.data)
      const allApts = aptRes.data ?? []
      setAppointments(allApts.filter((a: Appointment) =>
        ['pending', 'confirmed', 'pending_payment', 'pending_confirmation', 'reserved_no_payment'].includes(a.status)
      ))
    } catch {
      toast.error('Error al cargar datos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const searchClients = async (q: string) => {
    setClientSearch(q)
    if (q.length < 1) {
      setClients([])
      return
    }
    try {
      const { data } = await api.get('/api/clients', { params: { search: q } })
      setClients(data.clients ?? data.data ?? data)
    } catch {
      setClients([])
    }
  }

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.sku ?? '').toLowerCase().includes(search.toLowerCase())
  )

  const filteredServices = services.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase())
  )

  const loadAppointmentToCart = (apt: Appointment) => {
    if (!apt.services || apt.services.length === 0) {
      toast.error('Esta cita no tiene servicios')
      return
    }
    const newItems: CartItem[] = apt.services.map((as: AppointmentService) => ({
      id: as.serviceId,
      type: 'service' as const,
      name: as.service?.name || 'Servicio',
      quantity: 1,
      unitPrice: as.price,
      total: as.price,
    }))
    setCart(prev => {
      const merged = [...prev]
      for (const item of newItems) {
        const existing = merged.find(c => c.id === item.id && c.type === item.type)
        if (existing) {
          const idx = merged.indexOf(existing)
          merged[idx] = { ...existing, quantity: existing.quantity + 1, total: (existing.quantity + 1) * existing.unitPrice }
        } else {
          merged.push(item)
        }
      }
      return merged
    })
    if (apt.clientName && !selectedClient) {
      setClientSearch(apt.clientName)
    }
    toast.success(`Servicios de ${apt.clientName} agregados al carrito`)
  }

  const printReceipt = () => {
    const serviceItems = lastSaleCart.filter(c => c.type === 'service')
    const productItems = lastSaleCart.filter(c => c.type === 'product')

    const servicesTotal = serviceItems.reduce((sum, c) => sum + c.total, 0)
    const productsTotal = productItems.reduce((sum, c) => sum + c.total, 0)

    const baseServices = Math.round((servicesTotal / 1.15) * 100) / 100
    const isv15 = Math.round((servicesTotal - baseServices) * 100) / 100
    const baseProducts = Math.round((productsTotal / 1.18) * 100) / 100
    const isv18 = Math.round((productsTotal - baseProducts) * 100) / 100
    const totalISV = isv15 + isv18
    const total = servicesTotal + productsTotal

    const now = new Date()
    const dateStr = now.toLocaleDateString('es-HN')
    const timeStr = now.toLocaleTimeString('es-HN')

    const html = `
      <html><head><title>Recibo</title>
      <style>
        body{font-family:'Courier New',monospace;font-size:12px;margin:0;padding:16px;width:280px}
        .center{text-align:center}.right{text-align:right}.bold{font-weight:bold}
        hr{border:none;border-top:1px dashed #000;margin:8px 0}
        table{width:100%;border-collapse:collapse}
        td{padding:2px 0}
      </style></head><body>
      <div class="center bold" style="font-size:14px">BarberPro</div>
      <div class="center">Punto de Venta</div>
      <hr/>
      <div>Fecha: ${dateStr} ${timeStr}</div>
      ${lastSaleClient ? `<div>Cliente: ${lastSaleClient}</div>` : ''}
      <div>Método: ${lastSalePayment === 'card' ? 'Tarjeta' : 'Efectivo'}</div>
      <hr/>
      <table>
        <tr><td class="bold">Artículo</td><td class="right bold">P.U.</td><td class="right bold">Cant.</td><td class="right bold">Total</td></tr>
        ${lastSaleCart.map(item => `
          <tr>
            <td>${item.name}</td>
            <td class="right">${formatCurrency(item.unitPrice)}</td>
            <td class="right">${item.quantity}</td>
            <td class="right">${formatCurrency(item.total)}</td>
          </tr>
        `).join('')}
      </table>
      <hr/>
      <table>
        <tr><td>Subtotal (base)</td><td class="right">${formatCurrency(baseServices + baseProducts)}</td></tr>
        ${isv15 > 0 ? `<tr><td>ISV 15% (Serv.)</td><td class="right">${formatCurrency(isv15)}</td></tr>` : ''}
        ${isv18 > 0 ? `<tr><td>ISV 18% (Prod.)</td><td class="right">${formatCurrency(isv18)}</td></tr>` : ''}
        <tr><td>Total Impuestos</td><td class="right">${formatCurrency(totalISV)}</td></tr>
        <hr/>
        <tr><td class="bold" style="font-size:14px">TOTAL</td><td class="right bold" style="font-size:14px">${formatCurrency(total)}</td></tr>
      </table>
      <hr/>
      <div class="center" style="margin-top:12px">¡Gracias por su preferencia!</div>
      </body></html>
    `
    const w = window.open('', '_blank', 'width=320,height=600')
    if (w) {
      w.document.write(html)
      w.document.close()
      w.print()
    }
  }

  const addToCart = (item: { id: string; type: 'product' | 'service'; name: string; price: number }) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id && c.type === item.type)
      if (existing) {
        return prev.map((c) =>
          c.id === item.id && c.type === item.type
            ? { ...c, quantity: c.quantity + 1, total: (c.quantity + 1) * c.unitPrice }
            : c
        )
      }
      return [
        ...prev,
        { id: item.id, type: item.type, name: item.name, quantity: 1, unitPrice: item.price, total: item.price },
      ]
    })
  }

  const updateQuantity = (id: string, type: 'product' | 'service', quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((c) => !(c.id === id && c.type === type)))
    } else {
      setCart((prev) =>
        prev.map((c) =>
          c.id === id && c.type === type ? { ...c, quantity, total: quantity * c.unitPrice } : c
        )
      )
    }
  }

  const removeFromCart = (id: string, type: 'product' | 'service') => {
    setCart((prev) => prev.filter((c) => !(c.id === id && c.type === type)))
  }

  const cartSubtotal = cart.reduce((sum, c) => sum + c.total, 0)
  const cartTotalISV = 0
  const cartTotal = cartSubtotal

  const createQuickClient = async () => {
    if (!newClientName.trim()) {
      toast.error('El nombre es requerido')
      return
    }
    try {
      const { data } = await api.post('/api/clients', {
        name: newClientName.trim(),
        phone: newClientPhone.trim(),
      })
      const client = data.data ?? data
      setSelectedClient(client)
      setNewClientName('')
      setNewClientPhone('')
      setClientCreateOpen(false)
      toast.success('Cliente creado')
    } catch {
      toast.error('Error al crear cliente')
    }
  }

  const completeSale = async () => {
    if (cart.length === 0) {
      toast.error('Agrega productos o servicios al carrito')
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        items: cart.map((c) => ({
          ...(c.type === 'product' ? { productId: c.id } : { serviceId: c.id }),
          quantity: c.type === 'product' ? c.quantity : 1,
          unitPrice: c.unitPrice,
          total: c.total,
        })),
        total: cartTotal,
        paymentMethod,
      }
      if (selectedClient) payload.clientId = selectedClient.id

      const { data } = await api.post('/api/sales', payload)
      const sale = data.data ?? data
      setSaleTotal(sale.total)
      setLastSaleId(sale.id)
      setLastSaleCart([...cart])
      setLastSaleClient(selectedClient?.name || clientSearch || '')
      setLastSalePayment(paymentMethod)
      setSuccessOpen(true)
      setCart([])
      setSelectedClient(null)
      setClientSearch('')
    } catch {
      toast.error('Error al completar la venta')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-6rem)]">
      <div className="flex-1 flex flex-col gap-4 min-w-0">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Punto de Venta</h1>
          <p className="text-muted-foreground">Registra ventas de productos y servicios</p>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar productos o servicios..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
          <TabsList>
            <TabsTrigger value="appointments">
              <CalendarCheck className="mr-1 h-4 w-4" />
              Citas Hoy ({appointments.length})
            </TabsTrigger>
            <TabsTrigger value="products">Productos</TabsTrigger>
            <TabsTrigger value="services">Servicios</TabsTrigger>
          </TabsList>

          <TabsContent value="appointments" className="flex-1 overflow-y-auto">
            {appointments.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                No hay citas vigentes hoy
              </div>
            ) : (
              <div className="space-y-3">
                {appointments.map((apt) => (
                  <Card
                    key={apt.id}
                    className="cursor-pointer hover:border-primary transition-colors"
                    onClick={() => loadAppointmentToCart(apt)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="font-semibold">{apt.clientName}</p>
                            <Badge variant={apt.status === 'confirmed' ? 'default' : apt.status === 'pending_payment' ? 'destructive' : 'secondary'}>
                              {apt.status === 'confirmed' ? 'Confirmada' : apt.status === 'pending_payment' ? 'Pend. Pago' : apt.status === 'pending' ? 'Pendiente' : 'Pend. Conf'}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {apt.startTime} - {apt.endTime}
                            </span>
                            {apt.professional && <span>{apt.professional.name}</span>}
                          </div>
                          {apt.services && apt.services.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {apt.services.map((as) => (
                                <Badge key={as.id} variant="outline" className="text-xs">
                                  {as.service?.name} - {formatCurrency(as.price)}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold">
                            {formatCurrency(apt.services?.reduce((sum, s) => sum + s.price, 0) || 0)}
                          </p>
                          <p className="text-xs text-primary">Clic para cobrar</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="products" className="flex-1 overflow-y-auto">
            {filteredProducts.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                {search ? 'No se encontraron productos' : 'No hay productos activos'}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {filteredProducts.map((p) => (
                  <Card key={p.id} className="cursor-pointer hover:border-primary transition-colors" onClick={() => addToCart({ id: p.id, type: 'product', name: p.name, price: p.salePrice })}>
                    <CardContent className="p-4">
                      <p className="font-medium text-sm truncate">{p.name}</p>
                      <p className="text-lg font-bold mt-1">{formatCurrency(p.salePrice)}</p>
                      <p className="text-xs text-muted-foreground mt-1">Stock: {p.stock}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="services" className="flex-1 overflow-y-auto">
            {filteredServices.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                {search ? 'No se encontraron servicios' : 'No hay servicios activos'}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {filteredServices.map((s) => (
                  <Card key={s.id} className="cursor-pointer hover:border-primary transition-colors" onClick={() => addToCart({ id: s.id, type: 'service', name: s.name, price: s.price })}>
                    <CardContent className="p-4">
                      <p className="font-medium text-sm truncate">{s.name}</p>
                      <p className="text-lg font-bold mt-1">{formatCurrency(s.price)}</p>
                      <p className="text-xs text-muted-foreground mt-1">{s.duration} min</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <div className="w-full lg:w-[420px] flex flex-col gap-4">
        <Card className="flex-1 flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              Carrito ({cart.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col gap-4 p-4 pt-0">
            <div className="flex-1 overflow-y-auto space-y-2">
              {cart.length === 0 ? (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  El carrito está vacío
                </div>
              ) : (
                cart.map((item) => (
                  <div key={`${item.type}-${item.id}`} className="flex items-center gap-2 rounded-md border p-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{formatCurrency(item.unitPrice)} c/u</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => updateQuantity(item.id, item.type, item.quantity - 1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => updateQuantity(item.id, item.type, item.quantity + 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                    <span className="text-sm font-medium w-20 text-right">{formatCurrency(item.total)}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      onClick={() => removeFromCart(item.id, item.type)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 pt-3 border-t">
              <div className="space-y-2">
                <Label>Cliente</Label>
                <div className="relative">
                  <Input
                    placeholder="Buscar cliente..."
                    value={clientSearch}
                    onChange={(e) => {
                      searchClients(e.target.value)
                      setClientDropdownOpen(true)
                    }}
                    onFocus={() => clients.length > 0 && setClientDropdownOpen(true)}
                  />
                  {selectedClient && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2">
                      <Check className="h-4 w-4 text-green-600" />
                    </div>
                  )}
                  {clientDropdownOpen && clientSearch.length >= 1 && (
                    <div className="absolute z-10 top-full mt-1 w-full rounded-md border bg-popover shadow-md">
                      {clients.map((c) => (
                        <div
                          key={c.id}
                          className="px-3 py-2 text-sm hover:bg-accent cursor-pointer"
                          onClick={() => {
                            setSelectedClient(c)
                            setClientSearch(c.name)
                            setClientDropdownOpen(false)
                          }}
                        >
                          <p className="font-medium">{c.name}</p>
                          {c.phone && <p className="text-xs text-muted-foreground">{c.phone}</p>}
                        </div>
                      ))}
                      <div
                        className="px-3 py-2 text-sm hover:bg-accent cursor-pointer border-t flex items-center gap-2 text-primary"
                        onClick={() => {
                          setClientDropdownOpen(false)
                          setClientCreateOpen(true)
                        }}
                      >
                        <UserPlus className="h-4 w-4" />
                        Crear nuevo cliente
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Método de Pago</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Efectivo</SelectItem>
                    <SelectItem value="card">Tarjeta</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="text-right">
                <p className="text-sm text-muted-foreground">Total (ISV incluido)</p>
                <p className="text-2xl font-bold">{formatCurrency(cartTotal)}</p>
              </div>

              <Button className="w-full" size="lg" onClick={completeSale} disabled={saving || cart.length === 0}>
                {saving && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                Completar Venta
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={clientCreateOpen} onOpenChange={setClientCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo Cliente</DialogTitle>
            <DialogDescription>Ingresa los datos del cliente</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newClientName">Nombre *</Label>
              <Input id="newClientName" value={newClientName} onChange={(e) => setNewClientName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newClientPhone">Teléfono</Label>
              <Input id="newClientPhone" value={newClientPhone} onChange={(e) => setNewClientPhone(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClientCreateOpen(false)}>Cancelar</Button>
            <Button onClick={createQuickClient}>Crear Cliente</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={successOpen} onOpenChange={setSuccessOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Venta Completada</DialogTitle>
          </DialogHeader>
          <div className="text-center py-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 mb-4">
              <Check className="h-8 w-8 text-green-600" />
            </div>
            <p className="text-2xl font-bold">{formatCurrency(saleTotal)}</p>
            <p className="text-sm text-muted-foreground mt-1">Venta registrada exitosamente</p>
          </div>
          <div className="flex flex-col gap-2">
            <Button className="w-full" variant="outline" onClick={printReceipt}>
              Imprimir Recibo
            </Button>
            <Button
              className="w-full"
              onClick={() => { setSuccessOpen(false); setInvoiceDialogOpen(true) }}
            >
              <FileText className="mr-2 h-4 w-4" />
              Emitir Factura Electrónica (SAR)
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setSuccessOpen(false)}>
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <InvoiceDialog
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        saleId={lastSaleId}
        saleTotal={saleTotal}
        onComplete={() => {}}
      />
    </div>
  )
}
