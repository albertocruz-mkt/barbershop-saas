import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth } from '../middleware/auth';

const router = Router();

const movementSchema = z.object({
  productId: z.string().min(1),
  branchId: z.string().optional().or(z.literal('')),
  type: z.enum(['in', 'out']),
  quantity: z.number().min(0.01),
  reason: z.string().optional().or(z.literal('')),
  reference: z.string().optional().or(z.literal('')),
});

router.get('/movements', auth, async (req: Request, res: Response) => {
  try {
    const { productId, type, startDate, endDate } = req.query;
    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (productId) where.productId = productId;
    if (type) where.type = type;
    if (startDate && endDate) {
      where.createdAt = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }

    const movements = await prisma.inventoryMovement.findMany({
      where: where as any,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        product: { select: { id: true, name: true, sku: true, unit: true } },
        branch: { select: { id: true, name: true } },
      },
    });
    res.json(movements);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar movimientos' });
  }
});

router.post('/movements', auth, validate(movementSchema), async (req: Request, res: Response) => {
  try {
    const { productId, branchId, type, quantity, reason, reference } = req.body;

    const product = await prisma.product.findFirst({
      where: { id: productId, companyId: req.companyId! },
    });
    if (!product) {
      res.status(400).json({ error: 'Producto no válido' });
      return;
    }

    if (type === 'out' && product.stock < quantity) {
      res.status(400).json({ error: 'Stock insuficiente' });
      return;
    }

    const movement = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: { stock: type === 'in' ? { increment: quantity } : { decrement: quantity } },
      });

      return tx.inventoryMovement.create({
        data: {
          companyId: req.companyId!,
          branchId: branchId || null,
          productId,
          type,
          quantity,
          reason: reason || null,
          reference: reference || null,
        },
        include: {
          product: { select: { id: true, name: true, sku: true, stock: true, unit: true } },
        },
      });
    });

    res.status(201).json(movement);
  } catch (error) {
    res.status(500).json({ error: 'Error al registrar movimiento' });
  }
});

router.get('/alerts', auth, async (req: Request, res: Response) => {
  try {
    const products = await prisma.product.findMany({
      where: {
        companyId: req.companyId!,
        isActive: true,
      },
      orderBy: [{ stock: 'asc' }],
      select: {
        id: true,
        name: true,
        sku: true,
        stock: true,
        stockMin: true,
        unit: true,
        salePrice: true,
      },
    });

    const alerts = products
      .filter((p) => p.stock <= p.stockMin)
      .map((p) => ({
        ...p,
        deficit: p.stockMin - p.stock,
    }));

    res.json({ count: alerts.length, alerts });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener alertas de inventario' });
  }
});

export default router;
