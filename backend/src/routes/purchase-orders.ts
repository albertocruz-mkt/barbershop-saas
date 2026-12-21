import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const purchaseOrderSchema = z.object({
  providerId: z.string().min(1),
  branchId: z.string().optional().or(z.literal('')),
  notes: z.string().optional().or(z.literal('')),
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.number().min(0.01),
    unitPrice: z.number().min(0),
  })).min(1),
});

router.get('/', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const { status, providerId } = req.query;
    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (status) where.status = status;
    if (providerId) where.providerId = providerId;

    const orders = await prisma.purchaseOrder.findMany({
      where: where as any,
      orderBy: { createdAt: 'desc' },
      include: {
        provider: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        items: {
          include: { product: { select: { id: true, name: true, sku: true, unit: true } } },
        },
      },
    });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar órdenes de compra' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(purchaseOrderSchema), async (req: Request, res: Response) => {
  try {
    const { providerId, branchId, notes, items } = req.body;

    const provider = await prisma.provider.findFirst({
      where: { id: providerId, companyId: req.companyId! },
    });
    if (!provider) {
      res.status(400).json({ error: 'Proveedor no válido' });
      return;
    }

    let total = 0;
    const itemData = await Promise.all(
      items.map(async (item: { productId: string; quantity: number; unitPrice: number }) => {
        const product = await prisma.product.findFirst({
          where: { id: item.productId, companyId: req.companyId! },
        });
        if (!product) throw new Error(`Producto ${item.productId} no válido`);
        const lineTotal = item.quantity * item.unitPrice;
        total += lineTotal;
        return {
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: lineTotal,
        };
      })
    );

    const order = await prisma.purchaseOrder.create({
      data: {
        companyId: req.companyId!,
        providerId,
        branchId: branchId || null,
        notes: notes || null,
        total,
        items: { create: itemData },
      },
      include: {
        provider: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });
    res.status(201).json(order);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error al crear orden de compra' });
  }
});

router.put('/:id/receive', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const order = await prisma.purchaseOrder.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
      include: { items: true },
    });
    if (!order) {
      res.status(404).json({ error: 'Orden de compra no encontrada' });
      return;
    }

    if (order.status === 'received') {
      res.status(400).json({ error: 'La orden ya fue recibida' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });

        await tx.inventoryMovement.create({
          data: {
            companyId: req.companyId!,
            branchId: order.branchId,
            productId: item.productId,
            type: 'in',
            quantity: item.quantity,
            reason: 'purchase_order_received',
            reference: `PO-${order.id}`,
          },
        });
      }

      await tx.purchaseOrder.update({
        where: { id: req.params.id },
        data: { status: 'received' },
      });
    });

    const updated = await prisma.purchaseOrder.findUnique({
      where: { id: req.params.id },
      include: {
        provider: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true, stock: true } } } },
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al recibir orden de compra' });
  }
});

export default router;
