import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth } from '../middleware/auth';

const router = Router();

const saleItemInput = z.object({
  productId: z.string().optional(),
  serviceId: z.string().optional(),
  quantity: z.number().min(1).default(1),
  unitPrice: z.number().min(0),
});

const saleSchema = z.object({
  branchId: z.string().optional().or(z.literal('')),
  clientId: z.string().optional().or(z.literal('')),
  userId: z.string().optional().or(z.literal('')),
  items: z.array(saleItemInput).min(1),
  paymentMethod: z.string().default('cash'),
  total: z.number().min(0),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, branchId, clientId } = req.query;
    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (startDate && endDate) {
      where.createdAt = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }
    if (branchId) where.branchId = branchId;
    if (clientId) where.clientId = clientId;
    if (req.user!.role === 'profesional') {
      where.userId = req.user!.id;
    }

    const sales = await prisma.sale.findMany({
      where: where as any,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        branch: { select: { id: true, name: true } },
        client: { select: { id: true, name: true } },
        user: { select: { id: true, name: true } },
        itemsDetail: {
          include: {
            product: { select: { id: true, name: true } },
            service: { select: { id: true, name: true } },
          },
        },
        commissions: true,
      },
    });
    res.json(sales);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar ventas' });
  }
});

router.post('/', auth, validate(saleSchema), async (req: Request, res: Response) => {
  try {
    const { branchId, clientId, userId, items, paymentMethod, total } = req.body;

    const sale = await prisma.$transaction(async (tx) => {
      const itemRecords = [];
      let commissionTotal = 0;

      for (const item of items) {
        if (item.productId) {
          const product = await tx.product.findFirst({
            where: { id: item.productId, companyId: req.companyId! },
          });
          if (!product) throw new Error(`Producto ${item.productId} no encontrado`);
          if (product.stock < item.quantity) throw new Error(`Stock insuficiente para ${product.name}`);

          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { decrement: item.quantity } },
          });

          await tx.inventoryMovement.create({
            data: {
              companyId: req.companyId!,
              branchId: branchId || null,
              productId: item.productId,
              type: 'out',
              quantity: item.quantity,
              reason: 'sale',
              reference: `Venta`,
            },
          });

          let commissionAmount = 0;
          if (product.commissionType === 'percentage') {
            commissionAmount = (item.unitPrice * product.commissionValue / 100) * item.quantity;
          } else if (product.commissionType === 'fixed') {
            commissionAmount = product.commissionValue * item.quantity;
          }
          commissionTotal += commissionAmount;
        }

        if (item.serviceId) {
          const service = await tx.service.findFirst({
            where: { id: item.serviceId, companyId: req.companyId! },
          });
          if (!service) throw new Error(`Servicio ${item.serviceId} no encontrado`);

          let commissionAmount = 0;
          if (service.commissionType === 'percentage') {
            commissionAmount = (item.unitPrice * service.commissionValue / 100) * item.quantity;
          } else if (service.commissionType === 'fixed') {
            commissionAmount = service.commissionValue * item.quantity;
          }
          commissionTotal += commissionAmount;
        }

        itemRecords.push({
          productId: item.productId || null,
          serviceId: item.serviceId || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.unitPrice * item.quantity,
        });
      }

      const newSale = await tx.sale.create({
        data: {
          companyId: req.companyId!,
          branchId: branchId || null,
          clientId: clientId || null,
          userId: userId || req.user!.id,
          items: JSON.stringify(items),
          total,
          paymentMethod,
          status: 'completed',
          itemsDetail: { create: itemRecords },
        },
      });

      const effectiveUserId = userId || req.user!.id;

      if (commissionTotal > 0) {
        await tx.commissionRecord.create({
          data: {
            userId: effectiveUserId,
            saleId: newSale.id,
            amount: commissionTotal,
            type: 'sale',
            status: 'pending',
          },
        });
      }

      return tx.sale.findUnique({
        where: { id: newSale.id },
        include: {
          branch: { select: { id: true, name: true } },
          client: { select: { id: true, name: true } },
          user: { select: { id: true, name: true } },
          itemsDetail: {
            include: {
              product: { select: { id: true, name: true } },
              service: { select: { id: true, name: true } },
            },
          },
          commissions: true,
        },
      });
    });

    res.status(201).json(sale);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error al crear venta' });
  }
});

router.get('/:id', auth, async (req: Request, res: Response) => {
  try {
    const sale = await prisma.sale.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
      include: {
        branch: { select: { id: true, name: true } },
        client: { select: { id: true, name: true, phone: true, email: true } },
        user: { select: { id: true, name: true } },
        itemsDetail: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            service: { select: { id: true, name: true } },
          },
        },
        commissions: true,
      },
    });

    if (!sale) {
      res.status(404).json({ error: 'Venta no encontrada' });
      return;
    }

    res.json(sale);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener venta' });
  }
});

export default router;
