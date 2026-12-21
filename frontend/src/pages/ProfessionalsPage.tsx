import { useState, useEffect, useCallback } from 'react'
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/context/ThemeContext'
import type { Professional, Branch } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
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

const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const breakBlockSchema = z.object({
  dayOfWeek: z.coerce.number().min(0).max(6),
  startTime: z.string().min(1, 'Requerido'),
  endTime: z.string().min(1, 'Requerido'),
})

const scheduleEntrySchema = z.object({
  dayOfWeek: z.coerce.number().min(0).max(6),
  startTime: z.string().optional().default(''),
  endTime: z.string().optional().default(''),
  breaks: z.array(breakBlockSchema).default([]),
})

const professionalSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  email: z.string().email('Email inválido').optional().or(z.literal('')).default(''),
  phone: z.string().optional().default(''),
  branchId: z.string().min(1, 'La sucursal es requerida'),
  commissionType: z.enum(['percentage', 'fixed']).default('percentage'),
  commissionValue: z.coerce.number().min(0, 'El valor no puede ser negativo').default(0),
  schedule: z.array(scheduleEntrySchema).default([]),
})

type ProfessionalForm = z.infer<typeof professionalSchema>

export default function ProfessionalsPage() {
  const { theme } = useTheme()
  const [professionals, setProfessionals] = useState<Professional[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Professional | null>(null)
  const [saving, setSaving] = useState(false)
  const [branchFilter, setBranchFilter] = useState<string>('')
  const [deleting, setDeleting] = useState<Professional | null>(null)
  const { user: currentUser } = useAuth()

  const form = useForm<ProfessionalForm>({
    resolver: zodResolver(professionalSchema),
    defaultValues: {
      name: '', email: '', phone: '', branchId: '',
      commissionType: 'percentage', commissionValue: 0,
      schedule: [],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'schedule',
  })

  const fetchData = useCallback(async () => {
    try {
      const [profRes, branchRes] = await Promise.all([
        api.get('/api/professionals', { params: branchFilter ? { branchId: branchFilter } : {} }),
        api.get('/api/branches'),
      ])
      setProfessionals(profRes.data.data ?? profRes.data)
      setBranches(branchRes.data.data ?? branchRes.data)
    } catch {
      toast.error('Error al cargar datos')
    } finally {
      setLoading(false)
    }
  }, [branchFilter])

  useEffect(() => { fetchData() }, [fetchData])

  const openCreate = () => {
    setEditing(null)
    form.reset({
      name: '', email: '', phone: '', branchId: '',
      commissionType: 'percentage', commissionValue: 0,
      schedule: [],
    })
    setDialogOpen(true)
  }

  const openEdit = (prof: Professional) => {
    setEditing(prof)
    const schedule = prof.blocks?.length
      ? [...new Set(prof.blocks.map((b) => b.dayOfWeek))].map((day) => {
          const dayBlocks = prof.blocks!.filter((b) => b.dayOfWeek === day)
          const main = dayBlocks.find((b) => !b.id?.startsWith('break-'))
          return {
            dayOfWeek: day,
            startTime: main?.startTime ?? dayBlocks[0]?.startTime ?? '',
            endTime: main?.endTime ?? dayBlocks[0]?.endTime ?? '',
            breaks: dayBlocks.filter((b) => b.id?.startsWith('break-')).map((b) => ({
              dayOfWeek: b.dayOfWeek,
              startTime: b.startTime,
              endTime: b.endTime,
            })),
          }
        })
      : []
    form.reset({
      name: prof.name,
      email: prof.email ?? '',
      phone: prof.phone ?? '',
      branchId: prof.branchId,
      commissionType: prof.commissionType as 'percentage' | 'fixed',
      commissionValue: prof.commissionValue,
      schedule,
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: ProfessionalForm) => {
    setSaving(true)
    try {
      const { schedule, ...payload } = values
      const blocks = schedule.flatMap((entry) => {
        const result: { dayOfWeek: number; startTime: string; endTime: string }[] = []
        if (entry.startTime && entry.endTime) {
          result.push({ dayOfWeek: entry.dayOfWeek, startTime: entry.startTime, endTime: entry.endTime })
        }
        if (entry.breaks) {
          for (const b of entry.breaks) {
            if (b.startTime && b.endTime) {
              result.push({ dayOfWeek: entry.dayOfWeek, startTime: b.startTime, endTime: b.endTime })
            }
          }
        }
        return result
      })
      if (editing) {
        await api.put(`/api/professionals/${editing.id}`, payload)
        await api.put(`/api/professionals/${editing.id}/blocks`, { blocks })
        toast.success(`${theme.labels.professional} actualizado`)
      } else {
        const { data } = await api.post('/api/professionals', payload)
        await api.put(`/api/professionals/${data.data?.id ?? data.id}/blocks`, { blocks })
        toast.success(`${theme.labels.professional} creado`)
      }
      setDialogOpen(false)
      fetchData()
    } catch {
      toast.error(`Error al guardar ${theme.labels.professional}`)
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (prof: Professional) => {
    try {
      await api.put(`/api/professionals/${prof.id}`, { isActive: !prof.isActive })
      toast.success(`${theme.labels.professional} ${prof.isActive ? 'desactivado' : 'activado'}`)
      fetchData()
    } catch {
      toast.error('Error al cambiar estado')
    }
  }

  const deleteProf = async (prof: Professional) => {
    try {
      await api.delete(`/api/professionals/${prof.id}`)
      toast.success(`${theme.labels.professional} eliminado`)
      setDeleting(null)
      fetchData()
    } catch (err: any) {
      const msg = err?.response?.data?.error || `Error al eliminar ${theme.labels.professional}`
      toast.error(msg)
    }
  }

  const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? id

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
          <h1 className="text-3xl font-bold tracking-tight">{theme.labels.professionalPlural}</h1>
          <p className="text-muted-foreground">Gestiona los {theme.labels.professionalPlural} del negocio</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo {theme.labels.professional}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="space-y-1">
              <Label htmlFor="branchFilter">Filtrar por sucursal</Label>
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger id="branchFilter" className="w-[250px]">
                  <SelectValue placeholder="Todas las sucursales" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las sucursales</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Sucursal</TableHead>
                <TableHead>Comisión</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {professionals.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No hay {theme.labels.professionalPlural} registrados
                  </TableCell>
                </TableRow>
              ) : (
                professionals.map((prof) => (
                  <TableRow key={prof.id}>
                    <TableCell className="font-medium">{prof.name}</TableCell>
                    <TableCell>{prof.email || '—'}</TableCell>
                    <TableCell>{prof.phone || '—'}</TableCell>
                    <TableCell>{branchName(prof.branchId)}</TableCell>
                    <TableCell>
                      {prof.commissionValue > 0
                        ? `${prof.commissionValue}${prof.commissionType === 'percentage' ? '%' : '$'}`
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={prof.isActive ? 'default' : 'secondary'}>
                        {prof.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Switch
                          checked={prof.isActive}
                          onCheckedChange={() => toggleActive(prof)}
                        />
                        <Button variant="ghost" size="icon" onClick={() => openEdit(prof)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {currentUser && ['super_admin', 'admin', 'profesional'].includes(currentUser.role) && (
                          <Button variant="ghost" size="icon" onClick={() => setDeleting(prof)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Editar ${theme.labels.professional}` : `Nuevo ${theme.labels.professional}`}</DialogTitle>
            <DialogDescription>
              {editing ? `Actualiza los datos del ${theme.labels.professional}` : `Ingresa los datos del nuevo ${theme.labels.professional}`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="prof-name">Nombre *</Label>
                <Input id="prof-name" {...form.register('name')} />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="prof-branch">Sucursal *</Label>
                <Select
                  value={form.watch('branchId')}
                  onValueChange={(v) => form.setValue('branchId', v)}
                >
                  <SelectTrigger id="prof-branch">
                    <SelectValue placeholder="Seleccionar sucursal" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {form.formState.errors.branchId && (
                  <p className="text-sm text-destructive">{form.formState.errors.branchId.message}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="prof-email">Email</Label>
                <Input id="prof-email" type="email" {...form.register('email')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prof-phone">Teléfono</Label>
                <Input id="prof-phone" {...form.register('phone')} />
              </div>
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
                <Label htmlFor="prof-commission">
                  Valor {form.watch('commissionType') === 'percentage' ? '(%)' : '($)'}
                </Label>
                <Input
                  id="prof-commission"
                  type="number"
                  step="0.01"
                  min={0}
                  {...form.register('commissionValue')}
                />
              </div>
            </div>

            <Separator />
            <div>
              <h3 className="text-lg font-medium mb-2">Horario Semanal</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Configura el horario y descansos para cada día
              </p>
              <div className="space-y-3">
                {[0, 1, 2, 3, 4, 5, 6].map((day) => {
                  const entry = fields.find((f) => f.dayOfWeek === day)
                  const idx = fields.findIndex((f) => f.dayOfWeek === day)
                  return (
                    <div key={day} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium">{dayNames[day]}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (entry) {
                              remove(idx)
                            } else {
                              append({ dayOfWeek: day, startTime: '09:00', endTime: '18:00', breaks: [] })
                            }
                          }}
                        >
                          {entry ? 'Quitar' : 'Agregar'}
                        </Button>
                      </div>
                      {entry && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              <Label className="text-xs">Inicio</Label>
                              <Input
                                type="time"
                                value={form.watch(`schedule.${idx}.startTime`)}
                                onChange={(e) => form.setValue(`schedule.${idx}.startTime`, e.target.value)}
                              />
                            </div>
                            <div className="flex-1">
                              <Label className="text-xs">Fin</Label>
                              <Input
                                type="time"
                                value={form.watch(`schedule.${idx}.endTime`)}
                                onChange={(e) => form.setValue(`schedule.${idx}.endTime`, e.target.value)}
                              />
                            </div>
                          </div>
                          <BreakBlocksEditor
                            dayIdx={idx}
                            form={form}
                          />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Guardar Cambios' : `Crear ${theme.labels.professional}`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={() => setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar {theme.labels.professional}</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de eliminar a "{deleting?.name}"? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => deleting && deleteProf(deleting)}>Eliminar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function BreakBlocksEditor({
  dayIdx,
  form,
}: {
  dayIdx: number
  form: ReturnType<typeof useForm<ProfessionalForm>>
}) {
  const breaks = form.watch(`schedule.${dayIdx}.breaks`) ?? []

  const addBreak = () => {
    const current = form.getValues(`schedule.${dayIdx}.breaks`) ?? []
    form.setValue(`schedule.${dayIdx}.breaks`, [
      ...current,
      { dayOfWeek: form.getValues(`schedule.${dayIdx}.dayOfWeek`), startTime: '12:00', endTime: '13:00' },
    ])
  }

  const removeBreak = (bIdx: number) => {
    const current = form.getValues(`schedule.${dayIdx}.breaks`) ?? []
    form.setValue(`schedule.${dayIdx}.breaks`, current.filter((_, i) => i !== bIdx))
  }

  return (
    <div className="ml-4 space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Descansos</span>
        <Button type="button" variant="ghost" size="sm" className="h-6 text-xs" onClick={addBreak}>
          + Agregar descanso
        </Button>
      </div>
      {breaks.map((_, bIdx) => (
        <div key={bIdx} className="flex items-center gap-2">
          <Input
            type="time"
            className="h-8 w-28 text-xs"
            value={form.watch(`schedule.${dayIdx}.breaks.${bIdx}.startTime`)}
            onChange={(e) => form.setValue(`schedule.${dayIdx}.breaks.${bIdx}.startTime`, e.target.value)}
          />
          <span className="text-xs text-muted-foreground">a</span>
          <Input
            type="time"
            className="h-8 w-28 text-xs"
            value={form.watch(`schedule.${dayIdx}.breaks.${bIdx}.endTime`)}
            onChange={(e) => form.setValue(`schedule.${dayIdx}.breaks.${bIdx}.endTime`, e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => removeBreak(bIdx)}
          >
            <Trash2 className="h-3 w-3 text-destructive" />
          </Button>
        </div>
      ))}
    </div>
  )
}
