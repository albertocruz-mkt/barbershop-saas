import { useState, useEffect } from 'react'
import { Plus, Pencil, Loader2, Search, AlertTriangle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Product } from '@/types'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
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

const productSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  description: z.string().optional().default(''),
  sku: z.string().optional().default(''),
  salePrice: z.coerce.number().min(0, 'El precio no puede ser negativo'),
  costPrice: z.coerce.number().min(0, 'El costo no puede ser negativo').optional().default(0),
  stock: z.coerce.number().min(0, 'El stock no puede ser negativo'),
  stockMin: z.coerce.number().min(0, 'El stock mínimo no puede ser negativo').default(0),
  unit: z.enum(['unidad', 'kg', 'ml', 'lts']).default('unidad'),
  visibleOnline: z.boolean().default(true),
  commissionType: z.enum(['percentage', 'fixed']).default('percentage'),
  commissionValue: z.coerce.number().min(0, 'El valor no puede ser negativo').default(0),
})

type ProductForm = z.infer<typeof productSchema>

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')

  const form = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: '', description: '', sku: '', salePrice: 0, costPrice: 0,
      stock: 0, stockMin: 0, unit: 'unidad', visibleOnline: true,
      commissionType: 'percentage', commissionValue: 0,
    },
  })

  const fetchProducts = async () => {
    try {
      const { data } = await api.get('/api/products')
      setProducts(data.data ?? data)
    } catch {
      toast.error('Error al cargar productos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchProducts() }, [])

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.sku ?? '').toLowerCase().includes(search.toLowerCase())
  )

  const lowStock = products.filter((p) => p.stock <= p.stockMin)

  const openCreate = () => {
    setEditing(null)
    form.reset({
      name: '', description: '', sku: '', salePrice: 0, costPrice: 0,
      stock: 0, stockMin: 0, unit: 'unidad', visibleOnline: true,
      commissionType: 'percentage', commissionValue: 0,
    })
    setDialogOpen(true)
  }

  const openEdit = (product: Product) => {
    setEditing(product)
    form.reset({
      name: product.name,
      description: product.description ?? '',
      sku: product.sku ?? '',
      salePrice: product.salePrice,
      costPrice: product.costPrice ?? 0,
      stock: product.stock,
      stockMin: product.stockMin,
      unit: product.unit as 'unidad' | 'kg' | 'ml' | 'lts',
      visibleOnline: product.visibleOnline ?? true,
      commissionType: product.commissionType as 'percentage' | 'fixed',
      commissionValue: product.commissionValue,
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: ProductForm) => {
    setSaving(true)
    try {
      if (editing) {
        await api.put(`/api/products/${editing.id}`, values)
        toast.success('Producto actualizado')
      } else {
        await api.post('/api/products', values)
        toast.success('Producto creado')
      }
      setDialogOpen(false)
      fetchProducts()
    } catch {
      toast.error('Error al guardar producto')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (product: Product) => {
    try {
      await api.put(`/api/products/${product.id}`, { isActive: !product.isActive })
      toast.success(`Producto ${product.isActive ? 'desactivado' : 'activado'}`)
      fetchProducts()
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
          <h1 className="text-3xl font-bold tracking-tight">Productos</h1>
          <p className="text-muted-foreground">Gestiona tu inventario de productos</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo Producto
        </Button>
      </div>

      {lowStock.length > 0 && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              Alertas de Stock Bajo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {lowStock.map((p) => (
                <div key={p.id} className="rounded-md border bg-background px-3 py-2">
                  <p className="text-sm font-medium truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Stock: <span className="text-destructive font-semibold">{p.stock}</span> / Mín: {p.stockMin}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar productos..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Precio Venta</TableHead>
                <TableHead>Costo</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>Unidad</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    No hay productos registrados
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell className="font-medium">{product.name}</TableCell>
                    <TableCell>{product.sku || '—'}</TableCell>
                    <TableCell>{formatCurrency(product.salePrice)}</TableCell>
                    <TableCell>{product.costPrice ? formatCurrency(product.costPrice) : '—'}</TableCell>
                    <TableCell>
                      <span className={product.stock <= product.stockMin ? 'text-destructive font-semibold' : ''}>
                        {product.stock}
                      </span>
                    </TableCell>
                    <TableCell>{product.unit}</TableCell>
                    <TableCell>
                      <Badge variant={product.isActive ? 'default' : 'secondary'}>
                        {product.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Switch
                          checked={product.isActive}
                          onCheckedChange={() => toggleActive(product)}
                        />
                        <Button variant="ghost" size="icon" onClick={() => openEdit(product)}>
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
            <DialogTitle>{editing ? 'Editar Producto' : 'Nuevo Producto'}</DialogTitle>
            <DialogDescription>
              {editing ? 'Actualiza los datos del producto' : 'Ingresa los datos del nuevo producto'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre *</Label>
                <Input id="name" {...form.register('name')} />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="sku">SKU</Label>
                <Input id="sku" {...form.register('sku')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Descripción</Label>
              <Input id="description" {...form.register('description')} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="salePrice">Precio de Venta *</Label>
                <Input id="salePrice" type="number" step="0.01" min={0} {...form.register('salePrice')} />
                {form.formState.errors.salePrice && (
                  <p className="text-sm text-destructive">{form.formState.errors.salePrice.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="costPrice">Precio de Costo</Label>
                <Input id="costPrice" type="number" step="0.01" min={0} {...form.register('costPrice')} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="stock">Stock *</Label>
                <Input id="stock" type="number" min={0} {...form.register('stock')} />
                {form.formState.errors.stock && (
                  <p className="text-sm text-destructive">{form.formState.errors.stock.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="stockMin">Stock Mínimo</Label>
                <Input id="stockMin" type="number" min={0} {...form.register('stockMin')} />
              </div>
              <div className="space-y-2">
                <Label>Unidad</Label>
                <Select
                  value={form.watch('unit')}
                  onValueChange={(v) => form.setValue('unit', v as 'unidad' | 'kg' | 'ml' | 'lts')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unidad">Unidad</SelectItem>
                    <SelectItem value="kg">Kg</SelectItem>
                    <SelectItem value="ml">Ml</SelectItem>
                    <SelectItem value="lts">Lts</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="visibleOnline"
                checked={form.watch('visibleOnline')}
                onCheckedChange={(v) => form.setValue('visibleOnline', v)}
              />
              <Label htmlFor="visibleOnline">Visible en tienda online</Label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo de Comisión</Label>
                <Select
                  value={form.watch('commissionType')}
                  onValueChange={(v) => form.setValue('commissionType', v as 'percentage' | 'fixed')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Porcentaje</SelectItem>
                    <SelectItem value="fixed">Monto Fijo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="commissionValue">
                  Valor {form.watch('commissionType') === 'percentage' ? '(%)' : '($)'}
                </Label>
                <Input
                  id="commissionValue"
                  type="number"
                  step="0.01"
                  min={0}
                  {...form.register('commissionValue')}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Guardar Cambios' : 'Crear Producto'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
