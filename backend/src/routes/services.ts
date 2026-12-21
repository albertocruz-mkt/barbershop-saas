import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const serviceSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().or(z.literal('')),
  duration: z.number().min(1),
  price: z.number().min(0),
  commissionType: z.enum(['percentage', 'fixed']).default('percentage'),
  commissionValue: z.number().default(0),
});

const branchAssignSchema = z.object({
  branchId: z.string().min(1),
  active: z.boolean(),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const services = await prisma.service.findMany({
      where: { companyId: req.companyId! },
      orderBy: { name: 'asc' },
      include: {
        branchServices: {
          include: { branch: { select: { id: true, name: true } } },
        },
      },
    });
    res.json(services);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar servicios' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(serviceSchema), async (req: Request, res: Response) => {
  try {
    const service = await prisma.service.create({
      data: {
        companyId: req.companyId!,
        name: req.body.name,
        description: req.body.description || null,
        duration: req.body.duration,
        price: req.body.price,
        commissionType: req.body.commissionType,
        commissionValue: req.body.commissionValue,
      },
      include: { branchServices: { include: { branch: { select: { id: true, name: true } } } } },
    });
    res.status(201).json(service);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear servicio' });
  }
});

router.put('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(serviceSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.service.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Servicio no encontrado' });
      return;
    }

    const updated = await prisma.service.update({
      where: { id: req.params.id },
      data: {
        name: req.body.name,
        description: req.body.description || null,
        duration: req.body.duration,
        price: req.body.price,
        commissionType: req.body.commissionType,
        commissionValue: req.body.commissionValue,
      },
      include: { branchServices: { include: { branch: { select: { id: true, name: true } } } } },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar servicio' });
  }
});

router.delete('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.service.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Servicio no encontrado' });
      return;
    }

    await prisma.branchService.deleteMany({ where: { serviceId: req.params.id } });
    await prisma.service.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    res.json({ message: 'Servicio desactivado' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar servicio' });
  }
});

router.post('/:id/branches', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(branchAssignSchema), async (req: Request, res: Response) => {
  try {
    const service = await prisma.service.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!service) {
      res.status(404).json({ error: 'Servicio no encontrado' });
      return;
    }

    const branch = await prisma.branch.findFirst({
      where: { id: req.body.branchId, companyId: req.companyId! },
    });
    if (!branch) {
      res.status(400).json({ error: 'Sucursal no válida' });
      return;
    }

    if (req.body.active) {
      await prisma.branchService.upsert({
        where: { branchId_serviceId: { branchId: req.body.branchId, serviceId: req.params.id } },
        update: { isActive: true },
        create: { branchId: req.body.branchId, serviceId: req.params.id, isActive: true },
      });
    } else {
      await prisma.branchService.deleteMany({
        where: { branchId: req.body.branchId, serviceId: req.params.id },
      });
    }

    const updated = await prisma.service.findUnique({
      where: { id: req.params.id },
      include: { branchServices: { include: { branch: { select: { id: true, name: true } } } } },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al asignar sucursal' });
  }
});

export default router;
