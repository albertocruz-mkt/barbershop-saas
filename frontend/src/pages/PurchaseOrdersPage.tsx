import { useState, useEffect, useCallback } from 'react'
import { Plus, Loader2, Eye, PackageCheck, Search, X } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { PurchaseOrder, Provider, Product } from '@/types'
import { formatCurrency, formatDate, getLocalDateString } from '@/lib/utils'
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

interface OrderItem {
  productId: string
  productName: string
  quantity: number
  unitPrice: number
  total: number
}

const statusBadge: Record<string, 'default' | 'secondary' | 'outline'> = {
  pending: 'default',
  received: 'secondary',
  cancelled: 'outline',
}

const statusLabel: Record<string, string> = {
  pending: 'Pendiente',
  received: 'Recibido',
  cancelled: 'Cancelado',
}

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [providers, setProviders] = useState<Provider[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null)
  const [saving, setSaving] = useState(false)

  const [selectedProviderId, setSelectedProviderId] = useState('')
  const [items, setItems] = useState<OrderItem[]>([])
  const [productSearch, setProductSearch] = useState('')

  const [receiveDate, setReceiveDate] = useState(getLocalDateString())

  const fetchData = useCallback(async () => {
    try {
      const [ordRes, provRes, prodRes] = await Promise.all([
        api.get('/api/purchase-orders'),
        api.get('/api/providers'),
        api.get('/api/products'),
      ])
      setOrders(ordRes.data.data ?? ordRes.data)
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
    setSelectedProviderId('')
    setItems([])
    setProductSearch('')
    setCreateOpen(true)
  }

  const providerProducts = products.filter((p) => p.isActive)

  const filteredProducts = providerProducts.filter((p) =>
    p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
    (p.sku ?? '').toLowerCase().includes(productSearch.toLowerCase())
  )

  const addItem = (product: Product) => {
    const existing = items.find((i) => i.productId === product.id)
    if (existing) {
      setItems((prev) =>
        prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitPrice } : i
        )
      )
    } else {
      setItems((prev) => [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          quantity: 1,
          unitPrice: product.costPrice ?? product.salePrice,
          total: product.costPrice ?? product.salePrice,
        },
      ])
    }
  }

  const updateItemQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.productId !== productId))
    } else {
      setItems((prev) =>
        prev.map((i) =>
          i.productId === productId ? { ...i, quantity, total: quantity * i.unitPrice } : i
        )
      )
    }
  }

  const updateItemPrice = (productId: string, unitPrice: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId ? { ...i, unitPrice, total: i.quantity * unitPrice } : i
      )
    )
  }

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId))
  }

  const orderTotal = items.reduce((sum, i) => sum + i.total, 0)

  const createOrder = async () => {
    if (!selectedProviderId) {
      toast.error('Selecciona un proveedor')
      return
    }
    if (items.length === 0) {
      toast.error('Agrega al menos un producto')
      return
    }
    setSaving(true)
    try {
      await api.post('/api/purchase-orders', {
        providerId: selectedProviderId,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
        total: orderTotal,
      })
      toast.success('Orden de compra creada')
      setCreateOpen(false)
      fetchData()
    } catch {
      toast.error('Error al crear orden')
    } finally {
      setSaving(false)
    }
  }

  const viewDetail = (order: PurchaseOrder) => {
    setSelectedOrder(order)
    setDetailOpen(true)
  }

  const openReceive = (order: PurchaseOrder) => {
    setSelectedOrder(order)
    setReceiveDate(getLocalDateString())
    setReceiveOpen(true)
  }

  const confirmReceive = async () => {
    if (!selectedOrder) return
    setSaving(true)
    try {
      await api.put(`/api/purchase-orders/${selectedOrder.id}/receive`, {
        receivedAt: receiveDate,
      })
      toast.success('Orden recibida exitosamente')
      setReceiveOpen(false)
      setSelectedOrder(null)
      fetchData()
    } catch {
      toast.error('Error al recibir orden')
    } finally {
      setSaving(false)
    }
  }

  const shortId = (id: string) => id.slice(0, 8).toUpperCase()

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
          <h1 className="text-3xl font-bold tracking-tight">Órdenes de Compra</h1>
          <p className="text-muted-foreground">Gestiona las órdenes de compra a proveedores</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nueva Orden
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No. Orden</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No hay órdenes de compra
                  </TableCell>
                </TableRow>
              ) : (
                orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-mono text-sm">{shortId(order.id)}</TableCell>
                    <TableCell className="font-medium">{order.provider?.name ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={statusBadge[order.status] ?? 'outline'}>
                        {statusLabel[order.status] ?? order.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatCurrency(order.total)}</TableCell>
                    <TableCell>{formatDate(order.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => viewDetail(order)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        {order.status === 'pending' && (
                          <Button variant="ghost" size="icon" onClick={() => openReceive(order)}>
                            <PackageCheck className="h-4 w-4 text-green-600" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nueva Orden de Compra</DialogTitle>
            <DialogDescription>
              Selecciona el proveedor y agrega los productos a ordenar
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Proveedor *</Label>
              <Select value={selectedProviderId} onValueChange={setSelectedProviderId}>
                <SelectTrigger>
                  <SelectValue placeholder="Seleccionar proveedor" />
                </SelectTrigger>
                <SelectContent>
                  {providers.filter((p) => p.isActive).map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Agregar Productos</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar producto..."
                  className="pl-9"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
              </div>
              <div className="max-h-40 overflow-y-auto rounded-md border">
                {filteredProducts.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    {productSearch ? 'Sin resultados' : 'No hay productos activos'}
                  </p>
                ) : (
                  filteredProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3 py-2 hover:bg-accent cursor-pointer text-sm"
                      onClick={() => addItem(p)}
                    >
                      <span className="font-medium">{p.name}</span>
                      <span className="text-muted-foreground">{formatCurrency(p.costPrice ?? p.salePrice)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {items.length > 0 && (
              <div className="space-y-2">
                <Label>Productos en la Orden</Label>
                <div className="rounded-md border divide-y">
                  {items.map((item) => (
                    <div key={item.productId} className="flex items-center gap-2 p-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{item.productName}</p>
                      </div>
                      <Input
                        type="number"
                        min={1}
                        className="w-16 h-8 text-sm"
                        value={item.quantity}
                        onChange={(e) => updateItemQuantity(item.productId, parseInt(e.target.value) || 0)}
                      />
                      <Input
                        type="number"
                        step="0.01"
                        min={0}
                        className="w-24 h-8 text-sm"
                        value={item.unitPrice}
                        onChange={(e) => updateItemPrice(item.productId, parseFloat(e.target.value) || 0)}
                      />
                      <span className="text-sm font-medium w-24 text-right">{formatCurrency(item.total)}</span>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeItem(item.productId)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="text-right text-lg font-bold">
                  Total: {formatCurrency(orderTotal)}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={createOrder} disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Crear Orden
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalle de Orden</DialogTitle>
            <DialogDescription>
              {selectedOrder && (
                <span>No. {shortId(selectedOrder.id)} — {selectedOrder.provider?.name}</span>
              )}
            </DialogDescription>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Estado</span>
                <Badge variant={statusBadge[selectedOrder.status] ?? 'outline'}>
                  {statusLabel[selectedOrder.status] ?? selectedOrder.status}
                </Badge>
              </div>
              <div className="text-sm">
                <span className="text-muted-foreground">Fecha: </span>
                {formatDate(selectedOrder.createdAt)}
              </div>
              {selectedOrder.items && selectedOrder.items.length > 0 && (
                <div className="rounded-md border divide-y">
                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{item.product?.name ?? 'Producto'}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.quantity} x {formatCurrency(item.unitPrice)}
                        </p>
                      </div>
                      <span className="font-medium">{formatCurrency(item.total)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-right text-lg font-bold">
                Total: {formatCurrency(selectedOrder.total)}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setDetailOpen(false)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Recibir Mercancía</DialogTitle>
            <DialogDescription>
              {selectedOrder && `Orden No. ${shortId(selectedOrder.id)}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Al recibir la mercancía se actualizará el stock de los productos y se crearán los movimientos de inventario correspondientes.
            </p>
            <div className="space-y-2">
              <Label htmlFor="receiveDate">Fecha de Recepción</Label>
              <Input
                id="receiveDate"
                type="date"
                value={receiveDate}
                onChange={(e) => setReceiveDate(e.target.value)}
              />
            </div>
            {selectedOrder && (
              <div className="text-sm font-medium">
                Total a recibir: {formatCurrency(selectedOrder.total)}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReceiveOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={confirmReceive} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar Recepción
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
