import { useState, useEffect } from 'react'
import { FileText, Loader2, AlertTriangle, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { formatCurrency } from '@/lib/utils'
import api from '@/lib/api'
import toast from 'react-hot-toast'

interface InvoiceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  saleId: string
  saleTotal: number
  onComplete: () => void
}

export default function InvoiceDialog({ open, onOpenChange, saleId, saleTotal, onComplete }: InvoiceDialogProps) {
  const [customerName, setCustomerName] = useState('')
  const [customerRtn, setCustomerRtn] = useState('')
  const [loading, setLoading] = useState(false)
  const [correlativeInfo, setCorrelativeInfo] = useState<any>(null)
  const [showRtnWarning, setShowRtnWarning] = useState(false)
  const [skipInvoice, setSkipInvoice] = useState(false)

  useEffect(() => {
    if (open) {
      setCustomerName('')
      setCustomerRtn('')
      setShowRtnWarning(false)
      setSkipInvoice(false)
      fetchCorrelativeInfo()
    }
  }, [open])

  const fetchCorrelativeInfo = async () => {
    try {
      const { data } = await api.get('/api/fiscal/correlative-info')
      setCorrelativeInfo(data)
    } catch {}
  }

  const handleEmitInvoice = async () => {
    if (!customerName.trim()) {
      toast.error('El nombre del cliente es requerido')
      return
    }
    if (!customerRtn.trim() && saleTotal > 100) {
      setShowRtnWarning(true)
      return
    }
    setLoading(true)
    try {
      await api.post('/api/fiscal/invoices', {
        saleId,
        customerName: customerName.trim(),
        customerRtn: customerRtn.trim() || undefined,
      })
      toast.success('Factura electrónica emitida exitosamente')
      onComplete()
      onOpenChange(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Error al emitir factura')
    } finally {
      setLoading(false)
    }
  }

  const handleEmitWithoutRtn = async () => {
    setShowRtnWarning(false)
    setLoading(true)
    try {
      await api.post('/api/fiscal/invoices', {
        saleId,
        customerName: customerName.trim(),
        customerRtn: undefined,
      })
      toast.success('Factura electrónica emitida exitosamente')
      onComplete()
      onOpenChange(false)
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Error al emitir factura')
    } finally {
      setLoading(false)
    }
  }

  const handleSkip = () => {
    setSkipInvoice(true)
    onComplete()
    onOpenChange(false)
  }

  return (
    <>
      <Dialog open={open && !skipInvoice} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Emitir Factura Electrónica (SAR)
            </DialogTitle>
            <DialogDescription>
              Complete los datos del cliente para emitir una factura válida ante el SAR de Honduras.
              Total de la venta: <strong>{formatCurrency(saleTotal)}</strong>
            </DialogDescription>
          </DialogHeader>

          {correlativeInfo && !correlativeInfo.hasActiveCAI && (
            <div className="flex items-start gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">No hay CAI activo</p>
                <p>Configure un CAI en Configuración Fiscal antes de emitir facturas.</p>
              </div>
            </div>
          )}

          {correlativeInfo && correlativeInfo.hasActiveCAI && correlativeInfo.available <= 0 && (
            <div className="flex items-start gap-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">CAI sin correlativos disponibles</p>
                <p>El CAI activo ha agotado su rango. Active otro CAI.</p>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="inv-customer">Nombre del Cliente *</Label>
              <Input
                id="inv-customer"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nombre o razón social"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inv-rtn">
                RTN {saleTotal > 100 ? '*' : '(opcional)'}
              </Label>
              <Input
                id="inv-rtn"
                value={customerRtn}
                onChange={(e) => setCustomerRtn(e.target.value)}
                placeholder="XXXX-XXXX-XXXXX"
              />
              {saleTotal > 100 && (
                <p className="text-xs text-muted-foreground">
                  Obligatorio para montos mayores a L. 100.00 según normativa SAR
                </p>
              )}
            </div>
          </div>

          {showRtnWarning && (
            <div className="flex items-start gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">RTN no proporcionado</p>
                <p>El monto excede L. 100.00. La normativa SAR exige RTN. ¿Desea continuar?</p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={handleSkip}>
              No emitir factura
            </Button>
            {showRtnWarning ? (
              <>
                <Button variant="outline" onClick={() => setShowRtnWarning(false)}>
                  Volver
                </Button>
                <Button variant="default" onClick={handleEmitWithoutRtn} disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Emitir sin RTN
                </Button>
              </>
            ) : (
              <Button
                onClick={handleEmitInvoice}
                disabled={loading || !customerName.trim() || (correlativeInfo && (!correlativeInfo.hasActiveCAI || correlativeInfo.available <= 0))}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Emitir Factura
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
