import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const professionalSchema = z.object({
  branchId: z.string().min(1),
  userId: z.string().optional().or(z.literal('')),
  name: z.string().min(1),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  photo: z.string().optional().or(z.literal('')),
  commissionType: z.enum(['percentage', 'fixed']).default('percentage'),
  commissionValue: z.number().default(0),
  schedule: z.string().optional().or(z.literal('')),
});

const blockSchema = z.object({
  blocks: z.array(z.object({
    id: z.string().optional(),
    dayOfWeek: z.number().min(0).max(6),
    startTime: z.string(),
    endTime: z.string(),
  })),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const { branchId, isActive } = req.query;

    const where: Record<string, unknown> = {};
    where.branch = { companyId: req.companyId! };
    if (branchId) where.branchId = branchId;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    const professionals = await prisma.professional.findMany({
      where: where as any,
      orderBy: { name: 'asc' },
      include: {
        branch: { select: { id: true, name: true } },
        blocks: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        _count: { select: { appointments: true } },
      },
    });
    res.json(professionals);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar profesionales' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(professionalSchema), async (req: Request, res: Response) => {
  try {
    const branch = await prisma.branch.findFirst({
      where: { id: req.body.branchId, companyId: req.companyId! },
    });
    if (!branch) {
      res.status(400).json({ error: 'Sucursal no válida' });
      return;
    }

    if (req.body.userId) {
      const user = await prisma.user.findFirst({
        where: { id: req.body.userId, companyId: req.companyId! },
      });
      if (!user) {
        res.status(400).json({ error: 'Usuario no válido' });
        return;
      }
    }

    const professional = await prisma.professional.create({
      data: {
        branchId: req.body.branchId,
        userId: req.body.userId || null,
        name: req.body.name,
        email: req.body.email || null,
        phone: req.body.phone || null,
        photo: req.body.photo || null,
        commissionType: req.body.commissionType,
        commissionValue: req.body.commissionValue,
        schedule: req.body.schedule || null,
      },
      include: { blocks: true, branch: { select: { id: true, name: true } } },
    });
    res.status(201).json(professional);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear profesional' });
  }
});

router.put('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(professionalSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.professional.findFirst({
      where: { id: req.params.id, branch: { companyId: req.companyId! } },
    });
    if (!existing) {
      res.status(404).json({ error: 'Profesional no encontrado' });
      return;
    }

    if (req.body.branchId) {
      const branch = await prisma.branch.findFirst({
        where: { id: req.body.branchId, companyId: req.companyId! },
      });
      if (!branch) {
        res.status(400).json({ error: 'Sucursal no válida' });
        return;
      }
    }

    const updated = await prisma.professional.update({
      where: { id: req.params.id },
      data: {
        branchId: req.body.branchId,
        userId: req.body.userId || null,
        name: req.body.name,
        email: req.body.email || null,
        phone: req.body.phone || null,
        photo: req.body.photo || null,
        commissionType: req.body.commissionType,
        commissionValue: req.body.commissionValue,
        schedule: req.body.schedule || null,
      },
      include: { blocks: true, branch: { select: { id: true, name: true } } },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar profesional' });
  }
});

router.delete('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.professional.findFirst({
      where: { id: req.params.id, branch: { companyId: req.companyId! } },
    });
    if (!existing) {
      res.status(404).json({ error: 'Profesional no encontrado' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.professionalBlock.deleteMany({ where: { professionalId: req.params.id } });
      await tx.appointmentService.deleteMany({ where: { appointment: { professionalId: req.params.id } } });
      await tx.commissionRecord.deleteMany({ where: { appointment: { professionalId: req.params.id } } });
      await tx.payment.deleteMany({ where: { appointment: { professionalId: req.params.id } } });
      await tx.appointment.deleteMany({ where: { professionalId: req.params.id } });
      await tx.professional.delete({ where: { id: req.params.id } });
    });

    res.json({ message: 'Profesional eliminado permanentemente' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar profesional' });
  }
});

router.put('/:id/blocks', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(blockSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.professional.findFirst({
      where: { id: req.params.id, branch: { companyId: req.companyId! } },
    });
    if (!existing) {
      res.status(404).json({ error: 'Profesional no encontrado' });
      return;
    }

    await prisma.professionalBlock.deleteMany({ where: { professionalId: req.params.id } });

    if (req.body.blocks.length > 0) {
      await prisma.professionalBlock.createMany({
        data: req.body.blocks.map((block: { dayOfWeek: number; startTime: string; endTime: string }) => ({
          professionalId: req.params.id,
          dayOfWeek: block.dayOfWeek,
          startTime: block.startTime,
          endTime: block.endTime,
        })),
      });
    }

    const blocks = await prisma.professionalBlock.findMany({
      where: { professionalId: req.params.id },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    res.json(blocks);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar bloques' });
  }
});

export default router;
