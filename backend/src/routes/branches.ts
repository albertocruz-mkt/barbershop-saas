import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const branchSchema = z.object({
  name: z.string().min(1),
  address: z.string().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  email: z.string().email().optional().or(z.literal('')),
  schedule: z.string().optional().or(z.literal('')),
  latitude: z.coerce.number().optional(),
  longitude: z.coerce.number().optional(),
  whatsappPhone: z.string().optional().or(z.literal('')),
  whatsappEnabled: z.boolean().optional(),
  whatsappTemplate: z.string().optional().or(z.literal('')),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const branches = await prisma.branch.findMany({
      where: { companyId: req.companyId! },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { professionals: true, appointments: true } },
      },
    });
    res.json(branches);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar sucursales' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(branchSchema), async (req: Request, res: Response) => {
  try {
    const branch = await prisma.branch.create({
      data: {
        companyId: req.companyId!,
        name: req.body.name,
        address: req.body.address || null,
        phone: req.body.phone || null,
        email: req.body.email || null,
        schedule: req.body.schedule || null,
        latitude: req.body.latitude || null,
        longitude: req.body.longitude || null,
        whatsappPhone: req.body.whatsappPhone || null,
        whatsappEnabled: req.body.whatsappEnabled ?? false,
        whatsappTemplate: req.body.whatsappTemplate || null,
      },
    });
    res.status(201).json(branch);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear sucursal' });
  }
});

router.put('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(branchSchema), async (req: Request, res: Response) => {
  try {
    const branch = await prisma.branch.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!branch) {
      res.status(404).json({ error: 'Sucursal no encontrada' });
      return;
    }

    const updated = await prisma.branch.update({
      where: { id: req.params.id },
      data: {
        name: req.body.name,
        address: req.body.address || null,
        phone: req.body.phone || null,
        email: req.body.email || null,
        schedule: req.body.schedule || null,
        latitude: req.body.latitude || null,
        longitude: req.body.longitude || null,
        whatsappPhone: req.body.whatsappPhone || null,
        whatsappEnabled: req.body.whatsappEnabled ?? false,
        whatsappTemplate: req.body.whatsappTemplate || null,
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar sucursal' });
  }
});

router.delete('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const branch = await prisma.branch.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!branch) {
      res.status(404).json({ error: 'Sucursal no encontrada' });
      return;
    }

    const professionalCount = await prisma.professional.count({ where: { branchId: req.params.id } });
    if (professionalCount > 0) {
      res.status(400).json({ error: 'No se puede eliminar una sucursal con profesionales asignados' });
      return;
    }

    await prisma.branch.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    res.json({ message: 'Sucursal desactivada' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar sucursal' });
  }
});

export default router;
