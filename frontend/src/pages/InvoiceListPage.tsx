// @ts-nocheck
import { useState, useEffect, useCallback } from 'react'
import {
  FileText,
  Download,
  Search,
  Filter,
  XCircle,
  Eye,
  Calendar,
  AlertTriangle,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  Loader2,
  Printer,
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Invoice, InvoiceAuditLog } from '@/types'
import { formatCurrency, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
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
import { Separator } from '@/components/ui/separator'

export default function InvoiceListPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Detail
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)

  // Cancel
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)

  // Audit log
  const [auditLogs, setAuditLogs] = useState<InvoiceAuditLog[]>([])
  const [auditOpen, setAuditOpen] = useState(false)
  const [auditLoading, setAuditLoading] = useState(false)

  const fetchInvoices = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string> = {}
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate
      if (search) params.search = search
      if (statusFilter) params.status = statusFilter

      const res = await api.get('/api/fiscal/invoices', { params })
      setInvoices(res.data.data ?? res.data)
    } catch {
      toast.error('Error al cargar facturas')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, search, statusFilter])

  useEffect(() => { fetchInvoices() }, [fetchInvoices])

  const fetchInvoiceDetail = async (id: number) => {
    setDetailLoading(true)
    try {
      const res = await api.get(`/api/fiscal/invoices/${id}`)
      setSelectedInvoice(res.data.data ?? res.data)
      setDetailOpen(true)
    } catch {
      toast.error('Error al cargar detalle de factura')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleCancel = async () => {
    if (!cancelReason.trim()) {
      toast.error('Debes ingresar un motivo de cancelación')
      return
    }
    if (!selectedInvoice) return
    setCancelling(true)
    try {
      await api.post(`/api/fiscal/invoices/${selectedInvoice.id}/cancel`, {
        reason: cancelReason,
      })
      toast.success('Factura cancelada exitosamente')
      setCancelDialogOpen(false)
      setCancelReason('')
      setDetailOpen(false)
      setSelectedInvoice(null)
      fetchInvoices()
    } catch {
      toast.error('Error al cancelar factura')
    } finally {
      setCancelling(false)
    }
  }

  const handleDownloadExcel = async () => {
    try {
      const params: Record<string, string> = {}
      if (startDate) params.startDate = startDate
      if (endDate) params.endDate = endDate

      const res = await api.get('/api/fiscal/sales-book', {
        params,
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `libro-ventas-${startDate || 'inicio'}-${endDate || 'fin'}.xlsx`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      toast.success('Libro de ventas descargado')
    } catch {
      toast.error('Error al descargar libro de ventas')
    }
  }

  const fetchAuditLogs = async () => {
    setAuditLoading(true)
    try {
      const res = await api.get('/api/fiscal/audit-log')
      setAuditLogs(res.data.data ?? res.data)
      setAuditOpen(!auditOpen)
    } catch {
      toast.error('Error al cargar bitácora de auditoría')
    } finally {
      setAuditLoading(false)
    }
  }

  const openCancelDialog = () => {
    setCancelReason('')
    setCancelDialogOpen(true)
  }

  const statusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge variant="default" className="bg-green-600">Activa</Badge>
      case 'cancelled':
        return <Badge variant="destructive">Cancelada</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  if (loading && invoices.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Facturación Electrónica (SAR)</h1>
          <p className="text-muted-foreground">Facturas electrónicas emitidas ante el SAR de Honduras</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleDownloadExcel}>
            <Download className="mr-2 h-4 w-4" />
            Descargar Excel
          </Button>
          <Button variant="outline" onClick={fetchAuditLogs}>
            <ClipboardList className="mr-2 h-4 w-4" />
            Auditoría
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-end gap-3 flex-wrap">
            <div className="space-y-2">
              <Label className="text-sm">Desde</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-[180px]"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Hasta</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-[180px]"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Buscar</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cliente / RTN / No. Factura"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-[250px] pl-8"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Estado</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="active">Activas</SelectItem>
                  <SelectItem value="cancelled">Canceladas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={fetchInvoices} className="mb-0.5">
              <Filter className="mr-2 h-4 w-4" />
              Buscar
            </Button>
            {(startDate || endDate || search || statusFilter) && (
              <Button
                variant="ghost"
                className="mb-0.5"
                onClick={() => {
                  setStartDate('')
                  setEndDate('')
                  setSearch('')
                  setStatusFilter('')
                }}
              >
                Limpiar
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Invoice table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No. Factura</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>RTN</TableHead>
                <TableHead className="text-right">Total (L)</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No hay facturas registradas
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((inv) => (
                  <TableRow
                    key={inv.id}
                    className="cursor-pointer"
                    onClick={() => fetchInvoiceDetail(inv.id)}
                  >
                    <TableCell className="font-mono text-sm">{inv.invoiceNumber}</TableCell>
                    <TableCell>{formatDate(inv.issueDate)}</TableCell>
                    <TableCell className="font-medium">{inv.customerName}</TableCell>
                    <TableCell className="font-mono text-sm">{inv.customerRtn || '—'}</TableCell>
                    <TableCell className="text-right font-medium">
                      {formatCurrency(inv.total)}
                    </TableCell>
                    <TableCell>{statusBadge(inv.status)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          fetchInvoiceDetail(inv.id)
                        }}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Invoice detail dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {detailLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : selectedInvoice ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <FileText className="h-5 w-5" />
                  Factura {selectedInvoice.invoiceNumber}
                  <span className="ml-2">{statusBadge(selectedInvoice.status)}</span>
                </DialogTitle>
                <DialogDescription>
                  Emitida el {formatDate(selectedInvoice.issueDate)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6">
                {/* Invoice info */}
                <div className="grid grid-cols-2 gap-4 rounded-lg border p-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Cliente: </span>
                    <span className="font-medium">{selectedInvoice.customerName}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">RTN: </span>
                    <span className="font-mono">{selectedInvoice.customerRtn || '—'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">CAI: </span>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono">
                      {selectedInvoice.caiCode}
                    </code>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Correlativo: </span>
                    <span className="font-mono">{String(selectedInvoice.correlative).padStart(3, '0')}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Fecha de emisión: </span>
                    <span>{formatDate(selectedInvoice.issueDate)}</span>
                  </div>
                  {selectedInvoice.cancelledAt && (
                    <>
                      <div>
                        <span className="text-muted-foreground">Cancelada el: </span>
                        <span>{formatDate(selectedInvoice.cancelledAt)}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-muted-foreground">Motivo: </span>
                        <span>{selectedInvoice.cancelReason || '—'}</span>
                      </div>
                    </>
                  )}
                </div>

                <Separator />

                {/* Items table */}
                <div>
                  <h3 className="text-sm font-semibold mb-2">Detalle de Factura</h3>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Descripción</TableHead>
                        <TableHead className="text-right">Cant.</TableHead>
                        <TableHead className="text-right">P. Unit.</TableHead>
                        <TableHead className="text-right">Tasa ISV</TableHead>
                        <TableHead className="text-right">Subtotal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(selectedInvoice.items ?? []).length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                            Sin detalle de items
                          </TableCell>
                        </TableRow>
                      ) : (
                        (selectedInvoice.items ?? []).map((item) => (
                          <TableRow key={item.id}>
                            <TableCell>{item.description}</TableCell>
                            <TableCell className="text-right">{item.quantity}</TableCell>
                            <TableCell className="text-right">{formatCurrency(item.unitPrice)}</TableCell>
                            <TableCell className="text-right">{item.taxRate}%</TableCell>
                            <TableCell className="text-right font-medium">
                              {formatCurrency(item.subtotal)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <Separator />

                {/* Totals breakdown */}
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Exento</span>
                    <span>{formatCurrency(selectedInvoice.subtotalExempt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gravado 15%</span>
                    <span>{formatCurrency(selectedInvoice.subtotalTaxable15)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gravado 18%</span>
                    <span>{formatCurrency(selectedInvoice.subtotalTaxable18)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">ISV 15%</span>
                    <span>{formatCurrency(selectedInvoice.isv15)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">ISV 18%</span>
                    <span>{formatCurrency(selectedInvoice.isv18)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-base font-bold">
                    <span>Total</span>
                    <span>{formatCurrency(selectedInvoice.total)}</span>
                  </div>
                </div>

                <Separator />

                {/* Actions */}
                <div className="flex items-center gap-2">
                  {selectedInvoice.status === 'active' && (
                    <Button variant="destructive" onClick={openCancelDialog}>
                      <XCircle className="mr-2 h-4 w-4" />
                      Cancelar Factura
                    </Button>
                  )}
                  {selectedInvoice.pdfPath && (
                    <Button variant="outline" asChild>
                      <a href={`/api/invoices/${selectedInvoice.id}/pdf`} target="_blank" rel="noopener noreferrer">
                        <Printer className="mr-2 h-4 w-4" />
                        Ver PDF
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Cancel confirmation dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Confirmar Cancelación
            </DialogTitle>
            <DialogDescription>
              Estás a punto de cancelar la factura {selectedInvoice?.invoiceNumber}. Esta acción se
              registrará en el SAR de Honduras. Solo se puede cancelar dentro de los 5 días hábiles
              posteriores a la emisión.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <span>
                  La cancelación es irreversible y quedará registrada en el SAR. Asegúrate de tener
                  un motivo válido.
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cancelReason">Motivo de cancelación *</Label>
              <textarea
                id="cancelReason"
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="Describe el motivo de la cancelación..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)} disabled={cancelling}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelling || !cancelReason.trim()}>
              {cancelling ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Cancelando...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <XCircle className="h-4 w-4" />
                  Confirmar Cancelación
                </span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Audit log section */}
      <Card>
        <CardHeader
          className="cursor-pointer select-none"
          onClick={fetchAuditLogs}
        >
          <CardTitle className="flex items-center gap-2 text-lg">
            {auditOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
            <ClipboardList className="h-5 w-5" />
            Bitácora de Auditoría
          </CardTitle>
          <CardDescription>
            Registro de acciones realizadas en el módulo fiscal del SAR
          </CardDescription>
        </CardHeader>
        {auditOpen && (
          <CardContent className="p-0">
            {auditLoading ? (
              <div className="flex items-center justify-center h-24">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : auditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No hay registros de auditoría
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Usuario</TableHead>
                    <TableHead>Acción</TableHead>
                    <TableHead>Detalles</TableHead>
                    <TableHead>IP</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDate(log.createdAt)}
                      </TableCell>
                      <TableCell className="font-medium">{log.userName}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{log.action}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[250px] truncate">
                        {log.details || '—'}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{log.ipAddress || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  )
}
