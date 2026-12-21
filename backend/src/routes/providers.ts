import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const providerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
});

router.get('/', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const providers = await prisma.provider.findMany({
      where: { companyId: req.companyId!, isActive: true },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { purchaseOrders: true, providerProducts: true } },
      },
    });
    res.json(providers);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar proveedores' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(providerSchema), async (req: Request, res: Response) => {
  try {
    const provider = await prisma.provider.create({
      data: {
        companyId: req.companyId!,
        name: req.body.name,
        email: req.body.email || null,
        phone: req.body.phone || null,
        address: req.body.address || null,
      },
    });
    res.status(201).json(provider);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear proveedor' });
  }
});

router.put('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(providerSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.provider.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Proveedor no encontrado' });
      return;
    }

    const updated = await prisma.provider.update({
      where: { id: req.params.id },
      data: {
        name: req.body.name,
        email: req.body.email || null,
        phone: req.body.phone || null,
        address: req.body.address || null,
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar proveedor' });
  }
});

export default router;
