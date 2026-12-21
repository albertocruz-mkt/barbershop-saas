import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { auth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import logger from '../utils/logger';

const router = Router();

const createTicketSchema = z.object({
  subject: z.string().min(1).max(200),
  description: z.string().min(1).max(2000),
  category: z.enum(['general', 'billing', 'appointment', 'technical']).default('general'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
});

const replySchema = z.object({
  message: z.string().min(1).max(2000),
  isInternal: z.boolean().default(false),
});

const updateTicketSchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
});

const listQuerySchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  category: z.enum(['general', 'billing', 'appointment', 'technical']).optional(),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(50).default(20),
});

// POST /api/support/tickets - Create ticket
router.post('/tickets', auth, validate(createTicketSchema), async (req: Request, res: Response) => {
  try {
    const { subject, description, category, priority } = req.body;

    const ticket = await prisma.supportTicket.create({
      data: {
        companyId: req.companyId!,
        userId: req.user!.id,
        subject,
        description,
        category,
        priority,
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    logger.info({ ticketId: ticket.id, userId: req.user!.id }, 'Support ticket created');

    res.status(201).json(ticket);
  } catch (error) {
    logger.error({ err: error }, 'Error creating support ticket');
    res.status(500).json({ error: 'Error al crear ticket' });
  }
});

// GET /api/support/tickets - List tickets
router.get('/tickets', auth, async (req: Request, res: Response) => {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Parámetros inválidos', details: parsed.error.errors });
      return;
    }
    const { status, priority, category, page, limit } = parsed.data;
    const isAdmin = ['super_admin', 'admin'].includes(req.user!.role);

    const where: any = { companyId: req.companyId };
    if (!isAdmin) where.userId = req.user!.id;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;

    const [tickets, total] = await prisma.$transaction([
      prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          replies: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    res.json({ tickets, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    logger.error({ err: error }, 'Error listing support tickets');
    res.status(500).json({ error: 'Error al listar tickets' });
  }
});

// GET /api/support/tickets/:id - Get ticket detail
router.get('/tickets/:id', auth, async (req: Request, res: Response) => {
  try {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, name: true, email: true } },
        replies: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!ticket) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    if (ticket.companyId !== req.companyId) {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const isAdmin = ['super_admin', 'admin'].includes(req.user!.role);
    if (!isAdmin && ticket.userId !== req.user!.id) {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    if (!isAdmin) {
      ticket.replies = ticket.replies.filter((r: any) => !r.isInternal);
    }

    res.json(ticket);
  } catch (error) {
    logger.error({ err: error }, 'Error getting support ticket');
    res.status(500).json({ error: 'Error al obtener ticket' });
  }
});

// POST /api/support/tickets/:id/reply - Reply to ticket
router.post('/tickets/:id/reply', auth, validate(replySchema), async (req: Request, res: Response) => {
  try {
    const { message, isInternal } = req.body;

    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    if (ticket.companyId !== req.companyId) {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const isAdmin = ['super_admin', 'admin'].includes(req.user!.role);
    if (!isAdmin && ticket.userId !== req.user!.id) {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const reply = await prisma.supportReply.create({
      data: {
        ticketId: ticket.id,
        userId: req.user!.id,
        message,
        isInternal: isInternal && isAdmin,
      },
      include: { user: { select: { id: true, name: true, email: true, role: true } } },
    });

    if (ticket.status === 'open' && isAdmin) {
      await prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { status: 'in_progress' },
      });
    }

    logger.info({ ticketId: ticket.id, userId: req.user!.id }, 'Support reply created');

    res.status(201).json(reply);
  } catch (error) {
    logger.error({ err: error }, 'Error creating support reply');
    res.status(500).json({ error: 'Error al responder ticket' });
  }
});

// PATCH /api/support/tickets/:id - Update ticket status/priority
router.patch('/tickets/:id', auth, validate(updateTicketSchema), async (req: Request, res: Response) => {
  try {
    const { status, priority } = req.body;

    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    if (ticket.companyId !== req.companyId) {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const isAdmin = ['super_admin', 'admin'].includes(req.user!.role);
    if (!isAdmin) {
      res.status(403).json({ error: 'Solo los administradores pueden actualizar tickets' });
      return;
    }

    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        ...(status && { status }),
        ...(priority && { priority }),
      },
    });

    res.json(updated);
  } catch (error) {
    logger.error({ err: error }, 'Error updating support ticket');
    res.status(500).json({ error: 'Error al actualizar ticket' });
  }
});

// GET /api/support/admin/tickets - Super admin: list ALL tickets across all companies
router.get('/admin/tickets', auth, async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Parámetros inválidos', details: parsed.error.errors });
      return;
    }
    const { status, priority, category, page, limit } = parsed.data;

    const where: any = {};
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;

    const [tickets, total] = await prisma.$transaction([
      prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true } },
          replies: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    res.json({ tickets, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    logger.error({ err: error }, 'Error listing all support tickets');
    res.status(500).json({ error: 'Error al listar tickets' });
  }
});

// GET /api/support/admin/tickets/:id - Super admin: get any ticket detail
router.get('/admin/tickets/:id', auth, async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { id: true, name: true, email: true } },
        company: { select: { id: true, name: true } },
        replies: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!ticket) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    res.json(ticket);
  } catch (error) {
    logger.error({ err: error }, 'Error getting support ticket (admin)');
    res.status(500).json({ error: 'Error al obtener ticket' });
  }
});

// POST /api/support/admin/tickets/:id/reply - Super admin: reply to any ticket
router.post('/admin/tickets/:id/reply', auth, validate(replySchema), async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const { message, isInternal } = req.body;

    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    const reply = await prisma.supportReply.create({
      data: {
        ticketId: ticket.id,
        userId: req.user!.id,
        message,
        isInternal,
      },
      include: { user: { select: { id: true, name: true, email: true, role: true } } },
    });

    if (ticket.status === 'open') {
      await prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { status: 'in_progress' },
      });
    }

    logger.info({ ticketId: ticket.id, userId: req.user!.id }, 'Support reply created (admin)');
    res.status(201).json(reply);
  } catch (error) {
    logger.error({ err: error }, 'Error creating support reply (admin)');
    res.status(500).json({ error: 'Error al responder ticket' });
  }
});

// PATCH /api/support/admin/tickets/:id - Super admin: update any ticket
router.patch('/admin/tickets/:id', auth, validate(updateTicketSchema), async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'Acceso denegado' });
      return;
    }

    const { status, priority } = req.body;

    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket no encontrado' });
      return;
    }

    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        ...(status && { status }),
        ...(priority && { priority }),
      },
    });

    res.json(updated);
  } catch (error) {
    logger.error({ err: error }, 'Error updating support ticket (admin)');
    res.status(500).json({ error: 'Error al actualizar ticket' });
  }
});

export default router;
