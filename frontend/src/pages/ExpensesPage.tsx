import { useState, useEffect, useCallback } from 'react'
import { Plus, Loader2, Search } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { Expense, Branch } from '@/types'
import { formatCurrency, formatDate, getLocalDateString } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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

const expenseSchema = z.object({
  description: z.string().min(1, 'La descripción es requerida'),
  amount: z.coerce.number().min(0.01, 'El monto debe ser mayor a 0'),
  category: z.enum(['rent', 'supplies', 'salary', 'utilities', 'other']).default('other'),
  branchId: z.string().optional().default(''),
  date: z.string().min(1, 'La fecha es requerida'),
})

type ExpenseForm = z.infer<typeof expenseSchema>

const categoryLabel: Record<string, string> = {
  rent: 'Renta',
  supplies: 'Insumos',
  salary: 'Salarios',
  utilities: 'Servicios',
  other: 'Otros',
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')

  const form = useForm<ExpenseForm>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      description: '',
      amount: 0,
      category: 'other',
      branchId: '',
      date: getLocalDateString(),
    },
  })

  const fetchData = useCallback(async () => {
    try {
      const params: Record<string, string> = {}
      if (categoryFilter) params.category = categoryFilter
      if (dateStart) params.startDate = dateStart
      if (dateEnd) params.endDate = dateEnd

      const [expRes, branchRes] = await Promise.all([
        api.get('/api/expenses', { params }),
        api.get('/api/branches'),
      ])
      setExpenses(expRes.data.expenses ?? expRes.data.data ?? expRes.data)
      setBranches(branchRes.data.data ?? branchRes.data)
    } catch {
      toast.error('Error al cargar gastos')
    } finally {
      setLoading(false)
    }
  }, [categoryFilter, dateStart, dateEnd])

  useEffect(() => { fetchData() }, [fetchData])

  const openCreate = () => {
    form.reset({
      description: '',
      amount: 0,
      category: 'other',
      branchId: '',
      date: getLocalDateString(),
    })
    setDialogOpen(true)
  }

  const onSubmit = async (values: ExpenseForm) => {
    setSaving(true)
    try {
      await api.post('/api/expenses', {
        ...values,
        branchId: values.branchId || undefined,
      })
      toast.success('Gasto registrado')
      setDialogOpen(false)
      fetchData()
    } catch {
      toast.error('Error al registrar gasto')
    } finally {
      setSaving(false)
    }
  }

  const branchName = (id?: string) => {
    if (!id) return '—'
    return branches.find((b) => b.id === id)?.name ?? id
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
          <h1 className="text-3xl font-bold tracking-tight">Gastos</h1>
          <p className="text-muted-foreground">Registra y consulta los gastos del negocio</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nuevo Gasto
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-end gap-4 flex-wrap">
            <div className="space-y-2">
              <Label className="text-sm">Categoría</Label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {Object.entries(categoryLabel).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Desde</Label>
              <Input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} className="w-[180px]" />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Hasta</Label>
              <Input type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} className="w-[180px]" />
            </div>
            {(categoryFilter || dateStart || dateEnd) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setCategoryFilter('')
                  setDateStart('')
                  setDateEnd('')
                }}
              >
                Limpiar Filtros
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descripción</TableHead>
                <TableHead>Monto</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Sucursal</TableHead>
                <TableHead>Fecha</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    No hay gastos registrados
                  </TableCell>
                </TableRow>
              ) : (
                expenses.map((expense) => (
                  <TableRow key={expense.id}>
                    <TableCell className="font-medium">{expense.description}</TableCell>
                    <TableCell>{formatCurrency(expense.amount)}</TableCell>
                    <TableCell>{categoryLabel[expense.category] ?? expense.category}</TableCell>
                    <TableCell>{branchName(expense.branchId)}</TableCell>
                    <TableCell>{formatDate(expense.date)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo Gasto</DialogTitle>
            <DialogDescription>Registra un nuevo gasto del negocio</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="description">Descripción *</Label>
              <Input id="description" {...form.register('description')} />
              {form.formState.errors.description && (
                <p className="text-sm text-destructive">{form.formState.errors.description.message}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="amount">Monto *</Label>
                <Input id="amount" type="number" step="0.01" min={0.01} {...form.register('amount')} />
                {form.formState.errors.amount && (
                  <p className="text-sm text-destructive">{form.formState.errors.amount.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Categoría *</Label>
                <Select
                  value={form.watch('category')}
                  onValueChange={(v) => form.setValue('category', v as ExpenseForm['category'])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(categoryLabel).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Sucursal</Label>
                <Select
                  value={form.watch('branchId')}
                  onValueChange={(v) => form.setValue('branchId', v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="date">Fecha *</Label>
                <Input id="date" type="date" {...form.register('date')} />
                {form.formState.errors.date && (
                  <p className="text-sm text-destructive">{form.formState.errors.date.message}</p>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Registrar Gasto
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
