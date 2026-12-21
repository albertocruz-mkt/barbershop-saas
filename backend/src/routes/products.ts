import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const productSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().or(z.literal('')),
  sku: z.string().optional().or(z.literal('')),
  salePrice: z.number().min(0),
  costPrice: z.number().min(0).optional(),
  stock: z.number().min(0).default(0),
  stockMin: z.number().min(0).default(0),
  unit: z.string().default('unidad'),
  visibleOnline: z.boolean().optional(),
  commissionType: z.enum(['percentage', 'fixed']).default('percentage'),
  commissionValue: z.number().default(0),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const { isActive, search } = req.query;
    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (isActive !== undefined) where.isActive = isActive === 'true';
    if (search) {
      where.OR = [
        { name: { contains: search as string } },
        { sku: { contains: search as string } },
      ];
    }

    const products = await prisma.product.findMany({
      where: where as any,
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { inventoryMovements: true, saleItems: true } },
      },
    });
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar productos' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(productSchema), async (req: Request, res: Response) => {
  try {
    const { isTrialActive } = require('../utils/trial')
    if (await isTrialActive(req.user!.id)) {
      const count = await prisma.product.count({ where: { companyId: req.companyId! } })
      if (count >= 10) {
        res.status(403).json({ error: 'Los usuarios en modo trial están limitados a 10 productos' })
        return
      }
    }
    const product = await prisma.product.create({
      data: {
        companyId: req.companyId!,
        name: req.body.name,
        description: req.body.description || null,
        sku: req.body.sku || null,
        salePrice: req.body.salePrice,
        costPrice: req.body.costPrice ?? null,
        stock: req.body.stock,
        stockMin: req.body.stockMin,
        unit: req.body.unit,
        visibleOnline: req.body.visibleOnline ?? true,
        commissionType: req.body.commissionType,
        commissionValue: req.body.commissionValue,
      },
    });
    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear producto' });
  }
});

router.put('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(productSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Producto no encontrado' });
      return;
    }

    const updated = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        name: req.body.name,
        description: req.body.description || null,
        sku: req.body.sku || null,
        salePrice: req.body.salePrice,
        costPrice: req.body.costPrice ?? null,
        stock: req.body.stock,
        stockMin: req.body.stockMin,
        unit: req.body.unit,
        visibleOnline: req.body.visibleOnline ?? true,
        commissionType: req.body.commissionType,
        commissionValue: req.body.commissionValue,
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar producto' });
  }
});

router.delete('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Producto no encontrado' });
      return;
    }

    await prisma.product.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    res.json({ message: 'Producto desactivado' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar producto' });
  }
});

export default router;
