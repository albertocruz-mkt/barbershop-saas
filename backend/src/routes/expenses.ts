import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const expenseSchema = z.object({
  description: z.string().min(1),
  amount: z.number().min(0.01),
  category: z.string().min(1),
  branchId: z.string().optional().or(z.literal('')),
  date: z.string().optional(),
});

router.get('/', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, category, branchId } = req.query;
    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (startDate && endDate) {
      where.date = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }
    if (category) where.category = category;
    if (branchId) where.branchId = branchId;

    const expenses = await prisma.expense.findMany({
      where: where as any,
      orderBy: { date: 'desc' },
      include: {
        branch: { select: { id: true, name: true } },
      },
    });

    const total = expenses.reduce((sum, e) => sum + e.amount, 0);

    res.json({ total, count: expenses.length, expenses });
  } catch (error) {
    res.status(500).json({ error: 'Error al listar gastos' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(expenseSchema), async (req: Request, res: Response) => {
  try {
    const { description, amount, category, branchId, date } = req.body;

    const expense = await prisma.expense.create({
      data: {
        companyId: req.companyId!,
        description,
        amount,
        category,
        branchId: branchId || null,
        date: date ? new Date(date) : new Date(),
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
    });
    res.status(201).json(expense);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear gasto' });
  }
});

export default router;
