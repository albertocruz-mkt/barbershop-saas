import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquare, Clock, AlertCircle, CheckCircle, XCircle, Filter, Building2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import api from '@/lib/api'

const statusConfig: Record<string, { label: string; icon: any; variant: string }> = {
  open: { label: 'Abierto', icon: AlertCircle, variant: 'bg-yellow-100 text-yellow-800' },
  in_progress: { label: 'En progreso', icon: Clock, variant: 'bg-blue-100 text-blue-800' },
  resolved: { label: 'Resuelto', icon: CheckCircle, variant: 'bg-green-100 text-green-800' },
  closed: { label: 'Cerrado', icon: XCircle, variant: 'bg-gray-100 text-gray-800' },
}

const priorityConfig: Record<string, { label: string; variant: string }> = {
  low: { label: 'Baja', variant: 'bg-gray-100 text-gray-700' },
  medium: { label: 'Media', variant: 'bg-yellow-100 text-yellow-700' },
  high: { label: 'Alta', variant: 'bg-orange-100 text-orange-700' },
  urgent: { label: 'Urgente', variant: 'bg-red-100 text-red-700' },
}

const categoryLabels: Record<string, string> = {
  general: 'General',
  billing: 'Facturación',
  appointment: 'Citas',
  technical: 'Técnico',
}

interface AdminTicket {
  id: string
  subject: string
  description: string
  category: string
  priority: string
  status: string
  createdAt: string
  user: { id: string; name: string; email: string } | null
  company: { id: string; name: string } | null
  replies: { createdAt: string }[]
}

export default function SuperAdminSupport() {
  const [tickets, setTickets] = useState<AdminTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [priorityFilter, setPriorityFilter] = useState<string>('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    fetchTickets()
  }, [statusFilter, priorityFilter, page])

  const fetchTickets = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (statusFilter) params.set('status', statusFilter)
      if (priorityFilter) params.set('priority', priorityFilter)
      params.set('page', String(page))
      params.set('limit', '20')

      const { data } = await api.get(`/api/support/admin/tickets?${params}`)
      setTickets(data.tickets)
      setTotalPages(data.totalPages)
      setTotal(data.total)
    } catch (err) {
      console.error('Error fetching tickets:', err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Soporte - Panel Admin</h1>
        <p className="text-muted-foreground">{total} tickets de todas las empresas</p>
      </div>

      <div className="flex gap-3">
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v === 'all' ? '' : v); setPage(1) }}>
          <SelectTrigger className="w-[160px]">
            <Filter className="mr-2 h-4 w-4" />
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="open">Abierto</SelectItem>
            <SelectItem value="in_progress">En progreso</SelectItem>
            <SelectItem value="resolved">Resuelto</SelectItem>
            <SelectItem value="closed">Cerrado</SelectItem>
          </SelectContent>
        </Select>

        <Select value={priorityFilter} onValueChange={(v) => { setPriorityFilter(v === 'all' ? '' : v); setPage(1) }}>
          <SelectTrigger className="w-[160px]">
            <Filter className="mr-2 h-4 w-4" />
            <SelectValue placeholder="Prioridad" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            <SelectItem value="low">Baja</SelectItem>
            <SelectItem value="medium">Media</SelectItem>
            <SelectItem value="high">Alta</SelectItem>
            <SelectItem value="urgent">Urgente</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Cargando tickets...</div>
      ) : tickets.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No hay tickets</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tickets.map((ticket) => {
            const status = statusConfig[ticket.status]
            const priority = priorityConfig[ticket.priority]
            const StatusIcon = status.icon
            return (
              <Link key={ticket.id} to={`/super-admin/support/${ticket.id}`}>
                <Card className="hover:shadow-md transition-shadow cursor-pointer">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="font-semibold truncate">{ticket.subject}</h3>
                          <Badge className={status.variant}>
                            <StatusIcon className="mr-1 h-3 w-3" />
                            {status.label}
                          </Badge>
                          <Badge className={priority.variant}>{priority.label}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-1">{ticket.description}</p>
                        <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground flex-wrap">
                          <span>{categoryLabels[ticket.category]}</span>
                          {ticket.company && (
                            <span className="flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              {ticket.company.name}
                            </span>
                          )}
                          {ticket.user && <span>· {ticket.user.name}</span>}
                          <span>· {new Date(ticket.createdAt).toLocaleDateString('es')}</span>
                          {ticket.replies && ticket.replies.length > 0 && (
                            <span>· {ticket.replies.length} respuestas</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Anterior</Button>
          <span className="py-2 px-4 text-sm text-muted-foreground">Página {page} de {totalPages}</span>
          <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Siguiente</Button>
        </div>
      )}
    </div>
  )
}
