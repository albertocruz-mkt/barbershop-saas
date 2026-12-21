import { useState, useEffect, useRef, useMemo } from 'react'
import { Plus, Pencil, Loader2, Search, Upload, Download } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import { useTheme } from '@/context/ThemeContext'
import type { Client, Appointment } from '@/types'
import { formatDate, formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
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
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'

const clientSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  phone: z.string().optional().default(''),
  email: z.string().email('Email inválido').optional().or(z.literal('')).default(''),
  address: z.string().optional().default(''),
  birthDate: z.string().optional().default(''),
  notes: z.string().optional().default(''),
})

type ClientForm = z.infer<typeof clientSchema>

interface SaleRecord {
  id: string
  createdAt: string
  total: number
  itemsDetail?: { product?: { name: string }; service?: { name: string } }[]
}

export default function ClientsPage() {
  const { theme } = useTheme()
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [clientHistory, setClientHistory] = useState<Appointment[]>([])
  const [clientSales, setClientSales] = useState<SaleRecord[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Client | null>(null)
  const [saving, setSaving] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)

  const form = useForm<ClientForm>({
    resolver: zodResolver(clientSchema),
    defaultValues: { name: '', phone: '', email: '', address: '', birthDate: '', notes: '' },
  })

  const fetchClients = async (search?: string) => {
    try {
      const params: Record<string, string> = {}
      if (search) params.search = search
      const { data } = await api.get('/api/clients', { params })
      setClients(data.clients ?? data.data ?? data)
    } catch {
      toast.error('Error al cargar clientes')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchClients()
  }, [])

  useEffect(() => {
    if (!searchQuery) {
      fetchClients()
      return
    }
    const timer = setTimeout(() => fetchClients(searchQuery), 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const filteredClients = useMemo(() => {
    if (!searchQuery) return clients
    const q = searchQuery.toLowerCase()
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
    )
  }, [clients, searchQuery])

  const openDetail = async (client: Client) => {
    setSelectedClient(client)
    setDetailLoading(true)
    setClientHistory([])
    setClientSales([])
    try {
      const [histRes, salesRes] = await Promise.allSettled([
        api.get(`/api/clients/${client.id}/history`),
        api.get('/api/sales', { params: { clientId: client.id } }),
      ])
      if (histRes.status === 'fulfilled') {
        setClientHistory(histRes.value.data.data ?? histRes.value.data ?? [])
      }
      if (salesRes.status === 'fulfilled') {
        setClientSales(salesRes.value.data.data ?? salesRes.value.data ?? [])
      }
    } catch {
      // partial data still works
    } finally {
      setDetailLoading(false)
    }
  }

  const openCreate = () => {
    setEditing(null)
    form.reset({ name: '', phone: '', email: '', address: '', birthDate: '', notes: '' })
    setDialogOpen(true)
  }

  const openEdit = (client: Client) => {
    setEditing(client)
    form.reset({
      name: client.name,
      phone: client.phone ?? '',
      email: client.email ?? '',
      address: client.address ?? '',
      birthDate: client.birthDate ?? '',
      notes: client.notes ?? '',
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: ClientForm) => {
    setSaving(true)
    try {
      if (editing) {
        await api.put(`/api/clients/${editing.id}`, values)
        toast.success('Cliente actualizado')
      } else {
        await api.post('/api/clients', values)
        toast.success('Cliente creado')
      }
      setDialogOpen(false)
      setEditing(null)
      fetchClients()
    } catch {
      toast.error('Error al guardar cliente')
    } finally {
      setSaving(false)
    }
  }

  const exportCSV = async () => {
    try {
      const response = await api.get('/api/clients/export', { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'clientes.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Exportación completada')
    } catch {
      toast.error('Error al exportar')
    }
  }

  const importCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('file', file)
    try {
      await api.post('/api/clients/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success('Clientes importados')
      fetchClients()
    } catch {
      toast.error('Error al importar')
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clientes</h1>
          <p className="text-muted-foreground">Gestiona los clientes del negocio</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="file"
            accept=".csv"
            hidden
            ref={fileInputRef}
            onChange={importCSV}
          />
          <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" />
            Importar CSV
          </Button>
          <Button variant="outline" onClick={exportCSV}>
            <Download className="mr-2 h-4 w-4" />
            Exportar CSV
          </Button>
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo Cliente
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre, teléfono o email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 max-w-md"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead>Fecha de Registro</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredClients.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    {searchQuery ? 'No se encontraron clientes' : 'No hay clientes registrados'}
                  </TableCell>
                </TableRow>
              ) : (
                filteredClients.map((client) => (
                  <TableRow
                    key={client.id}
                    className="cursor-pointer"
                    onClick={() => openDetail(client)}
                  >
                    <TableCell className="font-medium">{client.name}</TableCell>
                    <TableCell>{client.phone || '—'}</TableCell>
                    <TableCell>{client.email || '—'}</TableCell>
                    <TableCell>{client.address || '—'}</TableCell>
                    <TableCell>{formatDate(client.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation()
                          openEdit(client)
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!selectedClient} onOpenChange={() => setSelectedClient(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedClient && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedClient.name}</DialogTitle>
                <DialogDescription>Información detallada del cliente</DialogDescription>
              </DialogHeader>
              <Tabs defaultValue="info">
                <TabsList>
                  <TabsTrigger value="info">Información</TabsTrigger>
                  <TabsTrigger value="history">Historial</TabsTrigger>
                  <TabsTrigger value="sales">Ventas</TabsTrigger>
                </TabsList>

                <TabsContent value="info" className="space-y-4 pt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-xs text-muted-foreground">Teléfono</Label>
                      <p>{selectedClient.phone || '—'}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Email</Label>
                      <p>{selectedClient.email || '—'}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Dirección</Label>
                      <p>{selectedClient.address || '—'}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Fecha de Nacimiento</Label>
                      <p>
                        {selectedClient.birthDate
                          ? format(parseISO(selectedClient.birthDate), "d 'de' MMMM, yyyy", { locale: es })
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Registrado</Label>
                      <p>{formatDate(selectedClient.createdAt)}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Total Citas</Label>
                      <p>{clientHistory.length}</p>
                    </div>
                  </div>
                  {selectedClient.notes && (
                    <div>
                      <Label className="text-xs text-muted-foreground">Notas</Label>
                      <p className="text-sm mt-1">{selectedClient.notes}</p>
                    </div>
                  )}
                  {clientHistory.length > 0 && (
                    <div>
                      <Label className="text-xs text-muted-foreground">Última Visita</Label>
                      <p className="text-sm mt-1">
                        {formatDate(clientHistory[clientHistory.length - 1].date)}
                      </p>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="history" className="pt-4">
                  {detailLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : clientHistory.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">
                      No hay citas registradas
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Fecha</TableHead>
                          <TableHead>Hora</TableHead>
                          <TableHead>Servicio</TableHead>
                          <TableHead>{theme.labels.professional}</TableHead>
                          <TableHead>Precio</TableHead>
                          <TableHead>Estado</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {clientHistory.map((apt) => {
                          const serviceNames = apt.services
                            ?.map((s) => s.service?.name)
                            .filter(Boolean)
                            .join(', ')
                          const totalPrice = apt.services?.reduce((s, a) => s + a.price, 0) ?? 0
                          return (
                            <TableRow key={apt.id}>
                              <TableCell>{formatDate(apt.date)}</TableCell>
                              <TableCell>
                                {apt.startTime} - {apt.endTime}
                              </TableCell>
                              <TableCell>{serviceNames || '—'}</TableCell>
                              <TableCell>{apt.professional?.name || '—'}</TableCell>
                              <TableCell>{formatCurrency(totalPrice)}</TableCell>
                              <TableCell>
                                <Badge
                                  className={
                                    apt.status === 'completed'
                                      ? 'bg-green-100 text-green-800'
                                      : apt.status === 'confirmed'
                                      ? 'bg-blue-100 text-blue-800'
                                      : apt.status === 'cancelled'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-yellow-100 text-yellow-800'
                                  }
                                >
                                  {apt.status}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="sales" className="pt-4">
                  {detailLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : clientSales.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">
                      No hay compras registradas
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Fecha</TableHead>
                          <TableHead>Productos / Servicios</TableHead>
                          <TableHead>Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {clientSales.map((sale) => {
                          const items = sale.itemsDetail
                            ?.map((i) => i.product?.name ?? i.service?.name)
                            .filter(Boolean)
                            .join(', ')
                          return (
                            <TableRow key={sale.id}>
                              <TableCell>{formatDate(sale.createdAt)}</TableCell>
                              <TableCell>{items || '—'}</TableCell>
                              <TableCell>{formatCurrency(sale.total)}</TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Cliente' : 'Nuevo Cliente'}</DialogTitle>
            <DialogDescription>
              {editing ? 'Actualiza los datos del cliente' : 'Ingresa los datos del nuevo cliente'}
            </DialogDescription>
          </DialogHeader>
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
              <Label htmlFor="client-address">Dirección</Label>
              <Input id="client-address" {...form.register('address')} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="client-birthDate">Fecha de Nacimiento</Label>
                <Input id="client-birthDate" type="date" {...form.register('birthDate')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="client-notes">Notas (alergias, preferencias)</Label>
              <Input id="client-notes" {...form.register('notes')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Guardar Cambios' : 'Crear Cliente'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
