import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth } from '../middleware/auth';

const router = Router();

const clientSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  notes: z.string().optional().or(z.literal('')),
  birthDate: z.string().optional().or(z.literal('')),
});

const importSchema = z.object({
  clients: z.array(z.object({
    name: z.string().min(1),
    email: z.string().optional().or(z.literal('')),
    phone: z.string().optional().or(z.literal('')),
    address: z.string().optional().or(z.literal('')),
    notes: z.string().optional().or(z.literal('')),
  })),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const { search, page, limit } = req.query;
    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50));

    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (req.user!.role === 'profesional') {
      const prof = await prisma.professional.findFirst({ where: { userId: req.user!.id } });
      if (prof) {
        where.appointments = { some: { professionalId: prof.id } };
      }
    }

    if (search) {
      const searchOr = [
        { name: { contains: search as string } },
        { email: { contains: search as string } },
        { phone: { contains: search as string } },
      ];
      if (req.user!.role === 'profesional' && where.appointments) {
        where.AND = { OR: searchOr } as any;
      } else {
        where.OR = searchOr;
      }
    }

    const [clients, total] = await Promise.all([
      prisma.client.findMany({
        where: where as any,
        orderBy: { name: 'asc' },
        skip: (pageNum - 1) * limitNum,
        take: limitNum,
        include: {
          _count: { select: { appointments: true, sales: true } },
        },
      }),
      prisma.client.count({ where: where as any }),
    ]);

    res.json({
      clients,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al listar clientes' });
  }
});

router.post('/', auth, validate(clientSchema), async (req: Request, res: Response) => {
  try {
    const { name, email, phone, address, notes, birthDate } = req.body;

    const client = await prisma.client.create({
      data: {
        companyId: req.companyId!,
        name,
        email: email || null,
        phone: phone || null,
        address: address || null,
        notes: notes || null,
        birthDate: birthDate ? new Date(birthDate) : null,
      },
    });
    res.status(201).json(client);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear cliente' });
  }
});

router.put('/:id', auth, validate(clientSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.client.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Cliente no encontrado' });
      return;
    }

    const { name, email, phone, address, notes, birthDate } = req.body;

    const updated = await prisma.client.update({
      where: { id: req.params.id },
      data: {
        name,
        email: email || null,
        phone: phone || null,
        address: address || null,
        notes: notes || null,
        birthDate: birthDate ? new Date(birthDate) : null,
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar cliente' });
  }
});

router.get('/:id/history', auth, async (req: Request, res: Response) => {
  try {
    const client = await prisma.client.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!client) {
      res.status(404).json({ error: 'Cliente no encontrado' });
      return;
    }

    const [appointments, sales] = await Promise.all([
      prisma.appointment.findMany({
        where: { clientId: req.params.id, companyId: req.companyId! },
        orderBy: { date: 'desc' },
        take: 50,
        include: {
          professional: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
          services: { include: { service: { select: { id: true, name: true, price: true } } } },
        },
      }),
      prisma.sale.findMany({
        where: { clientId: req.params.id, companyId: req.companyId! },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          branch: { select: { id: true, name: true } },
          itemsDetail: {
            include: {
              product: { select: { id: true, name: true } },
              service: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    res.json({ client, appointments, sales });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener historial del cliente' });
  }
});

router.post('/import', auth, validate(importSchema), async (req: Request, res: Response) => {
  try {
    const { clients } = req.body;

    const created = await prisma.client.createMany({
      data: clients.map((c: { name: string; email?: string; phone?: string; address?: string; notes?: string }) => ({
        companyId: req.companyId!,
        name: c.name,
        email: c.email || null,
        phone: c.phone || null,
        address: c.address || null,
        notes: c.notes || null,
      })),
    });

    res.status(201).json({ imported: created.count });
  } catch (error) {
    res.status(500).json({ error: 'Error al importar clientes' });
  }
});

router.get('/export', auth, async (req: Request, res: Response) => {
  try {
    const clients = await prisma.client.findMany({
      where: { companyId: req.companyId! },
      orderBy: { name: 'asc' },
    });

    const header = 'name,email,phone,address,notes,birthDate';
    const rows = clients.map((c) =>
      `"${c.name}","${c.email || ''}","${c.phone || ''}","${(c.address || '').replace(/"/g, '""')}","${(c.notes || '').replace(/"/g, '""')}","${c.birthDate ? c.birthDate.toISOString().split('T')[0] : ''}"`
    );

    const csv = [header, ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=clientes-${Date.now()}.csv`);
    res.send(csv);
  } catch (error) {
    res.status(500).json({ error: 'Error al exportar clientes' });
  }
});

export default router;
