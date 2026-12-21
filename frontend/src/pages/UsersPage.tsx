import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import { useAuth } from '@/lib/auth'
import type { User, Branch } from '@/types'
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
import { useTheme } from '@/context/ThemeContext'

const userSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres').optional().or(z.literal('')),
  role: z.enum(['admin', 'profesional', 'receptionist']),
  branchIds: z.array(z.string()).default([]),
})

type UserForm = z.infer<typeof userSchema>

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const { theme } = useTheme()
  const [users, setUsers] = useState<User[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [saving, setSaving] = useState(false)

  const roleOptions = [
    { value: 'admin', label: 'Administrador' },
    { value: 'profesional', label: theme.labels.professional },
    { value: 'receptionist', label: 'Recepcionista' },
  ] as const

  const availableRoles = currentUser?.role === 'profesional'
    ? roleOptions.filter((r) => r.value === 'receptionist')
    : roleOptions

  const form = useForm<UserForm>({
    resolver: zodResolver(userSchema),
    defaultValues: { name: '', email: '', password: '', role: availableRoles[0]?.value ?? 'receptionist', branchIds: [] },
  })

  const fetchUsers = async () => {
    try {
      const [userRes, branchRes] = await Promise.all([
        api.get('/api/users'),
        api.get('/api/branches'),
      ])
      setUsers(userRes.data.data ?? userRes.data)
      setBranches(branchRes.data.data ?? branchRes.data)
    } catch {
      toast.error('Error al cargar datos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchUsers() }, [])

  const openCreate = () => {
    setEditing(null)
    form.reset({ name: '', email: '', password: '', role: 'profesional', branchIds: [] })
    setDialogOpen(true)
  }

  const openEdit = (user: User) => {
    setEditing(user)
    form.reset({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role as UserForm['role'],
      branchIds: user.branchAssignments?.map((b) => b.branchId) ?? [],
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: UserForm) => {
    setSaving(true)
    try {
      const { branchIds, ...payload } = values
      const body = {
        ...payload,
        password: payload.password || undefined,
        branchIds,
      }
      if (editing) {
        await api.put(`/api/users/${editing.id}`, body)
        toast.success('Usuario actualizado')
      } else {
        await api.post('/api/users', body)
        toast.success('Usuario creado')
      }
      setDialogOpen(false)
      fetchUsers()
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.details?.[0]?.message || 'Error al guardar usuario'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (user: User) => {
    try {
      await api.put(`/api/users/${user.id}`, { isActive: !user.isActive })
      toast.success(`Usuario ${user.isActive ? 'desactivado' : 'activado'}`)
      fetchUsers()
    } catch {
      toast.error('Error al cambiar estado')
    }
  }

  const toggleTrial = async (user: User) => {
    try {
      const newTrial = !user.trialEnabled
      await api.put(`/api/users/${user.id}`, { trialEnabled: newTrial })
      toast.success(newTrial ? 'Trial activado (25 días)' : 'Trial desactivado')
      fetchUsers()
    } catch {
      toast.error('Error al cambiar trial')
    }
  }

  const deleteUser = async (user: User) => {
    if (!confirm(`¿Eliminar permanentemente a "${user.name}" (${user.email})? Esta acción no se puede deshacer.`)) return
    try {
      await api.delete(`/api/users/${user.id}`)
      toast.success('Usuario eliminado permanentemente')
      fetchUsers()
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Error al eliminar usuario'
      toast.error(msg)
    }
  }

  const toggleBranchId = (branchId: string) => {
    const current = form.getValues('branchIds')
    if (current.includes(branchId)) {
      form.setValue('branchIds', current.filter((id) => id !== branchId))
    } else {
      form.setValue('branchIds', [...current, branchId])
    }
  }

  const roleLabel = (role: string) =>
    roleOptions.find((r) => r.value === role)?.label ?? role

  const branchLabels = (user: User) =>
    user.branchAssignments
      ?.map((ba) => branches.find((b) => b.id === ba.branchId)?.name)
      .filter(Boolean)
      .join(', ') || '—'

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
          <h1 className="text-3xl font-bold tracking-tight">Usuarios</h1>
          <p className="text-muted-foreground">Gestiona los usuarios del sistema</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo Usuario
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Sucursales</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Trial</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No hay usuarios registrados
                  </TableCell>
                </TableRow>
              ) : (
                users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.name}</TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{roleLabel(user.role)}</Badge>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate">{branchLabels(user)}</TableCell>
                    <TableCell>
                      <Badge variant={user.isActive ? 'default' : 'secondary'}>
                        {user.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {user.role === 'profesional' ? (
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={!!user.trialEnabled}
                            onCheckedChange={() => toggleTrial(user)}
                          />
                          {user.trialEnabled && user.trialEndsAt ? (
                            new Date(user.trialEndsAt) > new Date() ? (
                              <Badge variant="default" className="bg-amber-500 hover:bg-amber-600 text-white">
                                Trial — {new Date(user.trialEndsAt).toLocaleDateString('es-HN')}
                              </Badge>
                            ) : (
                              <Badge variant="destructive">Expirado</Badge>
                            )
                          ) : (
                            <Badge variant="secondary">Sin trial</Badge>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Switch
                          checked={user.isActive}
                          onCheckedChange={() => toggleActive(user)}
                        />
                        <Button variant="ghost" size="icon" onClick={() => openEdit(user)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {currentUser && ['super_admin', 'profesional'].includes(currentUser.role) && (
                          <Button variant="ghost" size="icon" onClick={() => deleteUser(user)}>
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar Usuario' : 'Nuevo Usuario'}</DialogTitle>
            <DialogDescription>
              {editing ? 'Actualiza los datos del usuario' : 'Ingresa los datos del nuevo usuario'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="user-name">Nombre *</Label>
                <Input id="user-name" {...form.register('name')} />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="user-email">Email *</Label>
                <Input id="user-email" type="email" {...form.register('email')} />
                {form.formState.errors.email && (
                  <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="user-password">
                  {editing ? 'Nueva Contraseña (dejar vacío para mantener)' : 'Contraseña *'}
                </Label>
                <Input
                  id="user-password"
                  type="password"
                  {...form.register('password')}
                  required={!editing}
                />
                {form.formState.errors.password && (
                  <p className="text-sm text-destructive">{form.formState.errors.password.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="user-role">Rol *</Label>
                <Select
                  value={form.watch('role')}
                  onValueChange={(v) => form.setValue('role', v as UserForm['role'])}
                >
                  <SelectTrigger id="user-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableRoles.map((r) => (
                      <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Asignación de Sucursales</Label>
              <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 max-h-40 overflow-y-auto">
                {branches.length === 0 ? (
                  <p className="text-sm text-muted-foreground col-span-2">
                    No hay sucursales disponibles
                  </p>
                ) : (
                  branches.map((branch) => {
                    const selected = form.watch('branchIds').includes(branch.id)
                    return (
                      <label
                        key={branch.id}
                        className="flex items-center gap-2 rounded-md border p-2 cursor-pointer hover:bg-accent text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleBranchId(branch.id)}
                          className="h-4 w-4"
                        />
                        {branch.name}
                      </label>
                    )
                  })
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Guardar Cambios' : 'Crear Usuario'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
