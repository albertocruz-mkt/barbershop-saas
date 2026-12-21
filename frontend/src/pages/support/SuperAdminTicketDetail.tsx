import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Send, AlertCircle, Clock, CheckCircle, XCircle, Building2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/lib/auth'
import toast from 'react-hot-toast'
import api from '@/lib/api'
import type { SupportTicket, SupportReply } from '@/types'

const statusConfig: Record<string, { label: string; icon: any; variant: string }> = {
  open: { label: 'Abierto', icon: AlertCircle, variant: 'bg-yellow-100 text-yellow-800' },
  in_progress: { label: 'En progreso', icon: Clock, variant: 'bg-blue-100 text-blue-800' },
  resolved: { label: 'Resuelto', icon: CheckCircle, variant: 'bg-green-100 text-green-800' },
  closed: { label: 'Cerrado', icon: XCircle, variant: 'bg-gray-100 text-gray-800' },
}

const priorityConfig: Record<string, string> = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
}

const categoryLabels: Record<string, string> = {
  general: 'General',
  billing: 'Facturación',
  appointment: 'Citas',
  technical: 'Técnico',
}

interface AdminTicketDetail extends SupportTicket {
  company?: { id: string; name: string } | null
}

export default function SuperAdminTicketDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [ticket, setTicket] = useState<AdminTicketDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const [isInternal, setIsInternal] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchTicket()
  }, [id])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [ticket?.replies])

  const fetchTicket = async () => {
    try {
      const { data } = await api.get(`/api/support/admin/tickets/${id}`)
      setTicket(data)
    } catch (err) {
      toast.error('Ticket no encontrado')
      navigate('/super-admin/support')
    } finally {
      setLoading(false)
    }
  }

  const handleReply = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!reply.trim()) return

    try {
      setSending(true)
      const { data } = await api.post(`/api/support/admin/tickets/${id}/reply`, {
        message: reply,
        isInternal,
      })
      setTicket(prev => prev ? { ...prev, replies: [...(prev.replies || []), data] } : null)
      setReply('')
      setIsInternal(false)
      toast.success('Respuesta enviada')
    } catch (err) {
      toast.error('Error al enviar respuesta')
    } finally {
      setSending(false)
    }
  }

  const handleStatusChange = async (status: string) => {
    try {
      await api.patch(`/api/support/admin/tickets/${id}`, { status })
      setTicket(prev => prev ? { ...prev, status: status as any } : null)
      toast.success('Estado actualizado')
    } catch (err) {
      toast.error('Error al actualizar estado')
    }
  }

  const handlePriorityChange = async (priority: string) => {
    try {
      await api.patch(`/api/support/admin/tickets/${id}`, { priority })
      setTicket(prev => prev ? { ...prev, priority: priority as any } : null)
      toast.success('Prioridad actualizada')
    } catch (err) {
      toast.error('Error al actualizar prioridad')
    }
  }

  if (loading) {
    return <div className="text-center py-12 text-muted-foreground">Cargando ticket...</div>
  }

  if (!ticket) return null

  const status = statusConfig[ticket.status]

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Button variant="ghost" onClick={() => navigate('/super-admin/support')}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Volver a tickets
      </Button>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle>{ticket.subject}</CardTitle>
              <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground flex-wrap">
                <span>{categoryLabels[ticket.category]}</span>
                {ticket.company && (
                  <span className="flex items-center gap-1">
                    <Building2 className="h-3 w-3" />
                    {ticket.company.name}
                  </span>
                )}
                {ticket.user && (
                  <span className="flex items-center gap-1">
                    <User className="h-3 w-3" />
                    {ticket.user.name} ({ticket.user.email})
                  </span>
                )}
                <span>{new Date(ticket.createdAt).toLocaleString('es')}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className={status.variant}>
                <status.icon className="mr-1 h-3 w-3" />
                {status.label}
              </Badge>
              <Badge className={priorityConfig[ticket.priority]}>
                {ticket.priority === 'low' ? 'Baja' : ticket.priority === 'medium' ? 'Media' : ticket.priority === 'high' ? 'Alta' : 'Urgente'}
              </Badge>
            </div>
          </div>
          <div className="flex gap-3 mt-3 flex-wrap">
            <Select value={ticket.status} onValueChange={handleStatusChange}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Abierto</SelectItem>
                <SelectItem value="in_progress">En progreso</SelectItem>
                <SelectItem value="resolved">Resuelto</SelectItem>
                <SelectItem value="closed">Cerrado</SelectItem>
              </SelectContent>
            </Select>
            <Select value={ticket.priority} onValueChange={handlePriorityChange}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Baja</SelectItem>
                <SelectItem value="medium">Media</SelectItem>
                <SelectItem value="high">Alta</SelectItem>
                <SelectItem value="urgent">Urgente</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="bg-muted/50 rounded-lg p-4 mb-6">
            <p className="text-sm whitespace-pre-wrap">{ticket.description}</p>
            {ticket.user && (
              <p className="text-xs text-muted-foreground mt-2">— {ticket.user.name} ({ticket.user.email})</p>
            )}
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold text-sm text-muted-foreground uppercase">Conversación</h3>
            {ticket.replies?.map((reply) => {
              const isOwn = reply.userId === user?.id
              const isStaff = reply.user?.role === 'admin' || reply.user?.role === 'super_admin'
              return (
                <div key={reply.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] rounded-lg p-3 ${
                    reply.isInternal
                      ? 'bg-purple-100 border border-purple-200'
                      : isOwn
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted'
                  }`}>
                    {reply.isInternal && (
                      <p className="text-xs text-purple-600 font-medium mb-1">Nota interna</p>
                    )}
                    <p className="text-sm whitespace-pre-wrap">{reply.message}</p>
                    <div className={`text-xs mt-1 ${isOwn ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                      {isStaff && !isOwn && reply.user?.name && <span>{reply.user.name} · </span>}
                      {new Date(reply.createdAt).toLocaleString('es')}
                    </div>
                  </div>
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </div>

          {ticket.status !== 'closed' && (
            <form onSubmit={handleReply} className="mt-6 space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(e) => setIsInternal(e.target.checked)}
                  className="rounded"
                />
                Nota interna (solo visible para admins)
              </label>
              <div className="flex gap-2">
                <Textarea
                  placeholder="Escribe tu respuesta..."
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={3}
                  className="flex-1"
                />
                <Button type="submit" disabled={sending || !reply.trim()} className="self-end">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
