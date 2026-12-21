import { useState, useEffect } from 'react'
import { Loader2, Upload, Building2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Company, CompanyModule } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import ImageUpload from '@/components/ImageUpload'

const modulesList = [
  { key: 'products', label: 'Productos' },
  { key: 'pos', label: 'Punto de Venta (POS)' },
  { key: 'inventory', label: 'Inventario' },
  { key: 'online_bookings', label: 'Reservas Online' },
  { key: 'expenses', label: 'Gastos' },
  { key: 'purchases', label: 'Compras' },
  { key: 'clients', label: 'Clientes' },
  { key: 'reports', label: 'Reportes' },
] as const

const companySchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  slug: z.string().min(1, 'El slug es requerido'),
  email: z.string().email('Email inválido').optional().or(z.literal('')).default(''),
  phone: z.string().optional().default(''),
  address: z.string().optional().default(''),
})

type CompanyForm = z.infer<typeof companySchema>

export default function SettingsPage() {
  const [company, setCompany] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modules, setModules] = useState<CompanyModule[]>([])

  const form = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    defaultValues: { name: '', slug: '', email: '', phone: '', address: '' },
  })

  const fetchCompany = async () => {
    try {
      const { data: compData } = await api.get('/api/companies')
      const companyData = compData.data ?? compData
      const companyId = Array.isArray(companyData) ? companyData[0]?.id : companyData.id
      if (!companyId) {
        setLoading(false)
        return
      }
      const { data: detail } = await api.get(`/api/companies/${companyId}`)
      const c = detail.data ?? detail
      setCompany(c)
      form.reset({
        name: c.name ?? '',
        slug: c.slug ?? '',
        email: c.email ?? '',
        phone: c.phone ?? '',
        address: c.address ?? '',
      })
      setModules(c.modules ?? [])
    } catch {
      toast.error('Error al cargar configuración')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchCompany() }, [])

  const onSubmit = async (values: CompanyForm) => {
    if (!company) return
    setSaving(true)
    try {
      await api.put(`/api/companies/${company.id}`, values)
      toast.success('Datos actualizados')
    } catch {
      toast.error('Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  const toggleModule = async (moduleKey: string, enabled: boolean) => {
    if (!company) return
    const updated = modules.map((m) =>
      m.moduleKey === moduleKey ? { ...m, enabled } : m
    )
    if (!updated.find((m) => m.moduleKey === moduleKey)) {
      updated.push({
        id: '',
        companyId: company.id,
        moduleKey,
        enabled,
      })
    }
    setModules(updated)
    try {
      await api.put(`/api/companies/${company.id}/modules`, { modules: updated })
      toast.success(`Módulo ${enabled ? 'activado' : 'desactivado'}`)
    } catch {
      toast.error('Error al actualizar módulos')
      setModules(modules)
    }
  }

  const moduleEnabled = (key: string) => modules.find((m) => m.moduleKey === key)?.enabled ?? false

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!company) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">No se encontró la empresa</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configuración</h1>
        <p className="text-muted-foreground">Administra la configuración del negocio</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5" />
            Información de la Empresa
          </CardTitle>
          <CardDescription>Datos generales del negocio</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="company-name">Nombre *</Label>
                <Input id="company-name" {...form.register('name')} />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-slug">Slug *</Label>
                <Input id="company-slug" {...form.register('slug')} />
                {form.formState.errors.slug && (
                  <p className="text-sm text-destructive">{form.formState.errors.slug.message}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="company-email">Email</Label>
                <Input id="company-email" type="email" {...form.register('email')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-phone">Teléfono</Label>
                <Input id="company-phone" {...form.register('phone')} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-address">Dirección</Label>
              <Input id="company-address" {...form.register('address')} />
            </div>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar Cambios
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Upload className="h-5 w-5" />
            Branding
          </CardTitle>
          <CardDescription>Logotipo e imagen de la empresa</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-6">
            <ImageUpload
              value={company.logo || ''}
              onChange={async (url) => {
                try {
                  await api.put(`/api/companies/${company.id}`, { logo: url })
                  setCompany({ ...company, logo: url })
                  toast.success('Logo actualizado')
                } catch {
                  toast.error('Error al guardar logo')
                }
              }}
            />
            <div className="space-y-2">
              <p className="text-sm font-medium">Logo de la empresa</p>
              <p className="text-xs text-muted-foreground">
                PNG, JPG o WebP. Máximo 5MB.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Módulos del Sistema</CardTitle>
          <CardDescription>Activa o desactiva los módulos de la plataforma</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {modulesList.map((mod) => (
              <div key={mod.key} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="font-medium text-sm">{mod.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {moduleEnabled(mod.key) ? 'Activado' : 'Desactivado'}
                  </p>
                </div>
                <Switch
                  checked={moduleEnabled(mod.key)}
                  onCheckedChange={(v) => toggleModule(mod.key, v)}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
