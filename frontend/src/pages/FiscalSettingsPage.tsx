// @ts-nocheck
import { useState, useEffect } from 'react'
import { Save, Plus, Shield, Check, AlertTriangle, FileText, QrCode, Calendar } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { CompanySettings, CAIConfig, CorrelativeInfo } from '@/types'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

export default function FiscalSettingsPage() {
  const [settings, setSettings] = useState<CompanySettings | null>(null)
  const [cais, setCais] = useState<CAIConfig[]>([])
  const [correlativeInfo, setCorrelativeInfo] = useState<CorrelativeInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [businessName, setBusinessName] = useState('')
  const [rtn, setRtn] = useState('')
  const [commercialName, setCommercialName] = useState('')
  const [fiscalAddress, setFiscalAddress] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')

  const [caiDialogOpen, setCaiDialogOpen] = useState(false)
  const [newCaiCode, setNewCaiCode] = useState('')
  const [newRangeStart, setNewRangeStart] = useState('')
  const [newRangeEnd, setNewRangeEnd] = useState('')
  const [newExpirationDate, setNewExpirationDate] = useState('')
  const [creatingCai, setCreatingCai] = useState(false)

  const fetchData = async () => {
    try {
      const [settingsRes, caiRes, correlativeRes] = await Promise.all([
        api.get('/api/fiscal/settings'),
        api.get('/api/fiscal/cai'),
        api.get('/api/fiscal/correlative-info'),
      ])

      const s = settingsRes.data.data ?? settingsRes.data
      if (s && s.businessName) {
        setSettings(s)
        setBusinessName(s.businessName ?? '')
        setRtn(s.rtn ?? '')
        setCommercialName(s.commercialName ?? '')
        setFiscalAddress(s.fiscalAddress ?? '')
        setPhone(s.phone ?? '')
        setEmail(s.email ?? '')
      }

      setCais(caiRes.data.data ?? caiRes.data)
      setCorrelativeInfo(correlativeRes.data.data ?? correlativeRes.data)
    } catch {
      toast.error('Error al cargar configuración fiscal')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData() }, [])

  const saveSettings = async () => {
    setSaving(true)
    try {
      await api.put('/api/fiscal/settings', {
        businessName,
        rtn,
        commercialName: commercialName || undefined,
        fiscalAddress,
        phone,
        email,
      })
      toast.success('Datos fiscales guardados')
    } catch {
      toast.error('Error al guardar datos fiscales')
    } finally {
      setSaving(false)
    }
  }

  const createCai = async () => {
    const start = parseInt(newRangeStart, 10)
    const end = parseInt(newRangeEnd, 10)

    if (isNaN(start) || isNaN(end)) {
      toast.error('Los rangos deben ser números válidos')
      return
    }
    if (start >= end) {
      toast.error('El inicio del rango debe ser menor que el final')
      return
    }

    const overlapping = cais.some(
      (c) => c.rangeStart <= end && c.rangeEnd >= start
    )
    if (overlapping) {
      toast.error('El rango se superpone con un CAI existente')
      return
    }

    setCreatingCai(true)
    try {
      await api.post('/api/fiscal/cai', {
        caiCode: newCaiCode,
        rangeStart: start,
        rangeEnd: end,
        expirationDate: newExpirationDate,
      })
      toast.success('CAI registrado exitosamente')
      setCaiDialogOpen(false)
      setNewCaiCode('')
      setNewRangeStart('')
      setNewRangeEnd('')
      setNewExpirationDate('')
      const caiRes = await api.get('/api/fiscal/cai')
      setCais(caiRes.data.data ?? caiRes.data)
    } catch {
      toast.error('Error al registrar CAI')
    } finally {
      setCreatingCai(false)
    }
  }

  const activateCai = async (id: number) => {
    try {
      await api.put(`/api/fiscal/cai/${id}/activate`)
      toast.success('CAI activado')
      const [caiRes, correlativeRes] = await Promise.all([
        api.get('/api/fiscal/cai'),
        api.get('/api/fiscal/correlative-info'),
      ])
      setCais(caiRes.data.data ?? caiRes.data)
      setCorrelativeInfo(correlativeRes.data.data ?? correlativeRes.data)
    } catch {
      toast.error('Error al activar CAI')
    }
  }

  const isExpired = (dateStr: string) => {
    return new Date(dateStr) < new Date()
  }

  const isExpiringSoon = (dateStr: string) => {
    const exp = new Date(dateStr)
    const now = new Date()
    const diffMs = exp.getTime() - now.getTime()
    const diffDays = diffMs / (1000 * 60 * 60 * 24)
    return diffDays >= 0 && diffDays <= 30
  }

  const activeCai = cais.find((c) => c.isActive)
  const totalRange = activeCai ? activeCai.rangeEnd - activeCai.rangeStart + 1 : 0
  const usedCorrelatives = activeCai ? activeCai.currentCorrelative - activeCai.rangeStart : 0
  const usagePercent = totalRange > 0 ? Math.round((usedCorrelatives / totalRange) * 100) : 0

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Cargando configuración fiscal...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configuración Fiscal (SAR)</h1>
        <p className="text-muted-foreground">Administra los datos fiscales y CAI para facturación electrónica en Honduras</p>
      </div>

      <Separator />

      {/* Section 1: Datos Fiscales */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Datos Fiscales
          </CardTitle>
          <CardDescription>
            Información del negocio registrada ante el SAR (Servicio de Administración de Rentas)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="businessName">Nombre del Negocio *</Label>
                <Input id="businessName" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rtn">RTN *</Label>
                <Input id="rtn" value={rtn} onChange={(e) => setRtn(e.target.value)} placeholder="08019000123456" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="commercialName">Nombre Comercial</Label>
                <Input id="commercialName" value={commercialName} onChange={(e) => setCommercialName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Teléfono</Label>
                <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fiscalAddress">Dirección Fiscal *</Label>
              <Input id="fiscalAddress" value={fiscalAddress} onChange={(e) => setFiscalAddress(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Correo Electrónico</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <Button onClick={saveSettings} disabled={saving}>
              {saving ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Guardando...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Save className="h-4 w-4" />
                  Guardar Datos Fiscales
                </span>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Section 2: CAI Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <QrCode className="h-5 w-5" />
            Configuración de CAI
          </CardTitle>
          <CardDescription>
            Códigos de Autorización de Impresión (CAI) emitidos por el SAR para facturación electrónica
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {correlativeInfo && correlativeInfo.hasActiveCAI && (
            <Card className="border-primary/50 bg-primary/5">
              <CardContent className="pt-6">
                <div className="flex items-start gap-4">
                  <Shield className="h-8 w-8 text-primary mt-1" />
                  <div className="flex-1 space-y-3">
                    <div>
                      <h3 className="font-semibold text-base">CAI Activo</h3>
                      <p className="text-sm text-muted-foreground font-mono">{correlativeInfo.caiCode}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <p className="text-xs text-muted-foreground">Rango</p>
                        <p className="text-sm font-medium">
                          {String(correlativeInfo.rangeStart).padStart(3, '0')} - {String(correlativeInfo.rangeEnd).padStart(3, '0')}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Correlativo Actual</p>
                        <p className="text-sm font-medium">{String(correlativeInfo.currentCorrelative).padStart(3, '0')}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Disponibles</p>
                        <p className="text-sm font-medium">{correlativeInfo.available}</p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Progreso ({usedCorrelatives}/{totalRange})</span>
                        <span>{usagePercent}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-primary transition-all"
                          style={{ width: `${Math.min(usagePercent, 100)}%` }}
                        />
                      </div>
                    </div>
                    {activeCai && isExpired(activeCai.expirationDate) && (
                      <div className="flex items-center gap-2 text-sm text-destructive">
                        <AlertTriangle className="h-4 w-4" />
                        Este CAI ha expirado. Debes registrar uno nuevo.
                      </div>
                    )}
                    {activeCai && isExpiringSoon(activeCai.expirationDate) && !isExpired(activeCai.expirationDate) && (
                      <div className="flex items-center gap-2 text-sm text-amber-600">
                        <AlertTriangle className="h-4 w-4" />
                        Este CAI expirará pronto ({new Date(activeCai.expirationDate).toLocaleDateString('es-HN')}). Gestiona un nuevo CAI.
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {!correlativeInfo?.hasActiveCAI && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <AlertTriangle className="h-5 w-5 flex-shrink-0" />
              No hay un CAI activo. Debes activar un CAI para poder emitir facturas electrónicas.
            </div>
          )}

          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">CAIs Registrados</h3>
            <Button size="sm" onClick={() => setCaiDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Nuevo CAI
            </Button>
          </div>

          {cais.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No hay CAIs registrados. Haz clic en "Nuevo CAI" para agregar uno.
            </p>
          ) : (
            <div className="space-y-3">
              {cais.map((cai) => {
                const expired = isExpired(cai.expirationDate)
                const expiringSoon = isExpiringSoon(cai.expirationDate) && !expired
                return (
                  <div
                    key={cai.id}
                    className={`rounded-lg border p-4 ${
                      cai.isActive ? 'border-primary/50 bg-primary/5' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <code className="rounded bg-muted px-2 py-0.5 text-xs font-mono">
                            {cai.caiCode}
                          </code>
                          {cai.isActive ? (
                            <Badge variant="default" className="flex items-center gap-1">
                              <Check className="h-3 w-3" />
                              Activo
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Inactivo</Badge>
                          )}
                          {expired && (
                            <Badge variant="destructive" className="flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Expirado
                            </Badge>
                          )}
                          {expiringSoon && (
                            <Badge variant="outline" className="border-amber-300 text-amber-700 flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              Próximo a vencer
                            </Badge>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-sm">
                          <div>
                            <span className="text-muted-foreground">Rango: </span>
                            <span className="font-medium">
                              {String(cai.rangeStart).padStart(3, '0')} - {String(cai.rangeEnd).padStart(3, '0')}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Correlativo: </span>
                            <span className="font-medium">{String(cai.currentCorrelative).padStart(3, '0')}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Vence: </span>
                            <span className="font-medium">{new Date(cai.expirationDate).toLocaleDateString('es-HN')}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          Creado: {new Date(cai.createdAt).toLocaleDateString('es-HN')}
                        </div>
                      </div>
                      <div className="flex-shrink-0">
                        {!cai.isActive && !expired && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => activateCai(cai.id)}
                          >
                            <Check className="mr-1 h-3 w-3" />
                            Activar
                          </Button>
                        )}
                        {cai.isActive && !expired && (
                          <Badge variant="default" className="flex items-center gap-1">
                            <Shield className="h-3 w-3" />
                            En uso
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={caiDialogOpen} onOpenChange={setCaiDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Registrar Nuevo CAI
            </DialogTitle>
            <DialogDescription>
              Ingresa los datos del CAI emitido por el SAR de Honduras.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="caiCode">Código CAI *</Label>
              <Input
                id="caiCode"
                value={newCaiCode}
                onChange={(e) => setNewCaiCode(e.target.value)}
                placeholder="Ingresa el código CAI"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="rangeStart">Inicio del Rango *</Label>
                <Input
                  id="rangeStart"
                  type="number"
                  value={newRangeStart}
                  onChange={(e) => setNewRangeStart(e.target.value)}
                  placeholder="001"
                  min="1"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rangeEnd">Fin del Rango *</Label>
                <Input
                  id="rangeEnd"
                  type="number"
                  value={newRangeEnd}
                  onChange={(e) => setNewRangeEnd(e.target.value)}
                  placeholder="500"
                  min="1"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="expirationDate">Fecha de Expiración *</Label>
              <Input
                id="expirationDate"
                type="date"
                value={newExpirationDate}
                onChange={(e) => setNewExpirationDate(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCaiDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={createCai} disabled={creatingCai || !newCaiCode || !newRangeStart || !newRangeEnd || !newExpirationDate}>
              {creatingCai ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Registrando...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Save className="h-4 w-4" />
                  Registrar CAI
                </span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
