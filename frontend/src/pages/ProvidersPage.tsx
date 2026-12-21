import { useState, useEffect, useCallback } from 'react'
import { Plus, Pencil, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Provider, Product } from '@/types'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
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

const providerSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  email: z.string().email('Email inválido').optional().or(z.literal('')).default(''),
  phone: z.string().optional().default(''),
  address: z.string().optional().default(''),
})

type ProviderForm = z.infer<typeof providerSchema>

interface ProviderProductPrice {
  productId: string
  purchasePrice: number
}

export default function ProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Provider | null>(null)
  const [saving, setSaving] = useState(false)
  const [providerPrices, setProviderPrices] = useState<Record<string, number>>({})

  const form = useForm<ProviderForm>({
    resolver: zodResolver(providerSchema),
    defaultValues: { name: '', email: '', phone: '', address: '' },
  })

  const fetchData = useCallback(async () => {
    try {
      const [provRes, prodRes] = await Promise.all([
        api.get('/api/providers'),
        api.get('/api/products'),
      ])
      setProviders(provRes.data.data ?? provRes.data)
      setProducts(prodRes.data.data ?? prodRes.data)
    } catch {
      toast.error('Error al cargar datos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const openCreate = () => {
    setEditing(null)
    form.reset({ name: '', email: '', phone: '', address: '' })
    setProviderPrices({})
    setDialogOpen(true)
  }

  const openEdit = async (provider: Provider) => {
    setEditing(provider)
    form.reset({
      name: provider.name,
      email: provider.email ?? '',
      phone: provider.phone ?? '',
      address: provider.address ?? '',
    })
    try {
      const { data } = await api.get(`/api/providers/${provider.id}/products`)
      const prices: Record<string, number> = {}
      ;(data.data ?? data).forEach((pp: { productId: string; purchasePrice: number }) => {
        prices[pp.productId] = pp.purchasePrice
      })
      setProviderPrices(prices)
    } catch {
      setProviderPrices({})
    }
    setDialogOpen(true)
  }

  const onSubmit = async (values: ProviderForm) => {
    setSaving(true)
    try {
      if (editing) {
        await api.put(`/api/providers/${editing.id}`, values)
        if (Object.keys(providerPrices).length > 0) {
          const productPrices = Object.entries(providerPrices)
            .filter(([, price]) => price > 0)
            .map(([productId, purchasePrice]) => ({ productId, purchasePrice }))
          await api.put(`/api/providers/${editing.id}/products`, { products: productPrices })
        }
        toast.success('Proveedor actualizado')
      } else {
        await api.post('/api/providers', values)
        toast.success('Proveedor creado')
      }
      setDialogOpen(false)
      fetchData()
    } catch {
      toast.error('Error al guardar proveedor')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (provider: Provider) => {
    try {
      await api.put(`/api/providers/${provider.id}`, { isActive: !provider.isActive })
      toast.success(`Proveedor ${provider.isActive ? 'desactivado' : 'activado'}`)
      fetchData()
    } catch {
      toast.error('Error al cambiar estado')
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Proveedores</h1>
          <p className="text-muted-foreground">Gestiona tus proveedores y sus productos</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo Proveedor
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No hay proveedores registrados
                  </TableCell>
                </TableRow>
              ) : (
                providers.map((provider) => (
                  <TableRow key={provider.id}>
                    <TableCell className="font-medium">{provider.name}</TableCell>
                    <TableCell>{provider.email || '—'}</TableCell>
                    <TableCell>{provider.phone || '—'}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{provider.address || '—'}</TableCell>
                    <TableCell>
                      <Badge variant={provider.isActive ? 'default' : 'secondary'}>
                        {provider.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Switch
                          checked={provider.isActive}
                          onCheckedChange={() => toggleActive(provider)}
                        />
                        <Button variant="ghost" size="icon" onClick={() => openEdit(provider)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Proveedor' : 'Nuevo Proveedor'}</DialogTitle>
            <DialogDescription>
              {editing ? 'Actualiza los datos del proveedor' : 'Ingresa los datos del nuevo proveedor'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nombre *</Label>
              <Input id="name" {...form.register('name')} />
              {form.formState.errors.name && (
                <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...form.register('email')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Teléfono</Label>
                <Input id="phone" {...form.register('phone')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Dirección</Label>
              <Input id="address" {...form.register('address')} />
            </div>

            {editing && (
              <>
                <Separator />
                <div>
                  <h3 className="text-lg font-medium mb-2">Precios por Producto</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Asigna el precio de compra para cada producto de este proveedor
                  </p>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {products.map((product) => (
                      <div key={product.id} className="flex items-center gap-3 rounded-md border p-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{product.name}</p>
                          <p className="text-xs text-muted-foreground">{product.sku || 'Sin SKU'}</p>
                        </div>
                        <div className="w-32">
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            placeholder="Precio"
                            value={providerPrices[product.id] ?? ''}
                            onChange={(e) =>
                              setProviderPrices((prev) => ({
                                ...prev,
                                [product.id]: parseFloat(e.target.value) || 0,
                              }))
                            }
                          />
                        </div>
                      </div>
                    ))}
                    {products.length === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No hay productos disponibles
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Guardar Cambios' : 'Crear Proveedor'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
