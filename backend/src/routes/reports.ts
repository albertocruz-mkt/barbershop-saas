import { Router, Request, Response } from 'express';
import { prisma } from '../utils/prisma';
import { auth } from '../middleware/auth';

const router = Router();

function localDateToUTC(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function startOfDayUTC(dateStr: string): Date {
  return new Date(dateStr + 'T00:00:00.000Z');
}

function endOfDayUTC(dateStr: string): Date {
  return new Date(dateStr + 'T23:59:59.999Z');
}

function startOfWeekUTC(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return startOfDayUTC(localDateToUTC(d));
}

function startOfMonthUTC(date: Date): Date {
  const d = new Date(date);
  d.setDate(1);
  return startOfDayUTC(localDateToUTC(d));
}

router.get('/dashboard', auth, async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStr = localDateToUTC(now);
    const todayStart = startOfDayUTC(todayStr);
    const todayEnd = endOfDayUTC(todayStr);
    const weekStart = startOfWeekUTC(now);
    const monthStart = startOfMonthUTC(now);

    let profId: string | undefined;
    if (req.user!.role === 'profesional') {
      const prof = await prisma.professional.findFirst({ where: { userId: req.user!.id } });
      if (prof) profId = prof.id;
    }

    const isProf = req.user!.role === 'profesional';
    const saleUserId = isProf ? req.user!.id : undefined;
    const profFilter = profId ? { professionalId: profId } : {};
    const clientFilter = profId ? { appointments: { some: { professionalId: profId } } } : {};

    const baseSaleWhere = { companyId: req.companyId! } as any;
    if (saleUserId) baseSaleWhere.userId = saleUserId;

    const baseAppWhere = { companyId: req.companyId!, ...profFilter } as any;
    const baseClientWhere = { companyId: req.companyId!, ...clientFilter } as any;

    const [
      todaySales,
      weekSales,
      monthSales,
      todayAppointments,
      weekAppointments,
      monthAppointments,
      pendingAppointments,
      totalClients,
      totalProfessionals,
      lowStockProducts,
    ] = await Promise.all([
      prisma.sale.aggregate({
        where: { ...baseSaleWhere, createdAt: { gte: todayStart, lte: todayEnd } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.sale.aggregate({
        where: { ...baseSaleWhere, createdAt: { gte: weekStart, lte: now } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.sale.aggregate({
        where: { ...baseSaleWhere, createdAt: { gte: monthStart, lte: now } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.appointment.count({
        where: { ...baseAppWhere, date: { gte: todayStart, lte: todayEnd } },
      }),
      prisma.appointment.count({
        where: { ...baseAppWhere, date: { gte: weekStart, lte: now } },
      }),
      prisma.appointment.count({
        where: { ...baseAppWhere, date: { gte: monthStart, lte: now } },
      }),
      prisma.appointment.count({
        where: { ...baseAppWhere, status: { in: ['pending', 'confirmed'] }, date: { gte: now } },
      }),
      prisma.client.count({ where: baseClientWhere }),
      prisma.professional.count({ where: { branch: { companyId: req.companyId! }, isActive: true } }),
      prisma.product.findMany({
        where: { companyId: req.companyId!, isActive: true },
        select: { stock: true, stockMin: true },
      }),
    ]);

    const lowStockCount = lowStockProducts.filter((p) => p.stock <= p.stockMin).length;

    res.json({
      revenues: {
        today: todaySales._sum.total || 0,
        todaySalesCount: todaySales._count,
        week: weekSales._sum.total || 0,
        weekSalesCount: weekSales._count,
        month: monthSales._sum.total || 0,
        monthSalesCount: monthSales._count,
      },
      appointments: {
        today: todayAppointments,
        week: weekAppointments,
        month: monthAppointments,
        pending: pendingAppointments,
      },
      clients: totalClients,
      professionals: totalProfessionals,
      lowStockAlerts: lowStockCount,
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener dashboard' });
  }
});

router.get('/professionals/:id/performance', auth, async (req: Request, res: Response) => {
  try {
    if (req.user!.role === 'profesional' && req.params.id !== req.user!.id) {
      const selfProf = await prisma.professional.findFirst({ where: { userId: req.user!.id } });
      if (!selfProf || selfProf.id !== req.params.id) {
        res.status(403).json({ error: 'Solo puedes ver tu propio rendimiento' });
        return;
      }
    }

    const professional = await prisma.professional.findFirst({
      where: { id: req.params.id, branch: { companyId: req.companyId! } },
    });
    if (!professional) {
      res.status(404).json({ error: 'Profesional no encontrado' });
      return;
    }

    const { startDate, endDate } = req.query;
    const dateFilter: Record<string, unknown> = { professionalId: req.params.id };

    if (startDate && endDate) {
      dateFilter.date = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }

    const appointments = await prisma.appointment.findMany({
      where: { ...dateFilter, companyId: req.companyId! } as any,
      orderBy: { date: 'desc' },
      include: {
        services: { include: { service: { select: { id: true, name: true, price: true } } } },
      },
    });

    const totalAppointments = appointments.length;
    const completedAppointments = appointments.filter((a) => a.status === 'completed').length;
    const cancelledAppointments = appointments.filter((a) => a.status === 'cancelled').length;
    const noShowAppointments = appointments.filter((a) => a.status === 'no_show').length;
    const totalRevenue = appointments
      .filter((a) => a.status === 'completed')
      .reduce((sum, a) => sum + a.services.reduce((s, sv) => s + sv.price, 0), 0);

    res.json({
      professional: { id: professional.id, name: professional.name },
      period: { startDate: startDate || 'all', endDate: endDate || 'all' },
      stats: {
        totalAppointments,
        completedAppointments,
        cancelledAppointments,
        noShowAppointments,
        completionRate: totalAppointments > 0 ? (completedAppointments / totalAppointments) * 100 : 0,
        totalRevenue,
      },
      recentAppointments: appointments.slice(0, 20),
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener rendimiento del profesional' });
  }
});

router.get('/commissions', auth, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, userId } = req.query;
    const where: Record<string, unknown> = {
      user: { companyId: req.companyId! },
    };

    if (startDate && endDate) {
      where.createdAt = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }
    if (req.user!.role === 'profesional') {
      where.userId = req.user!.id;
    } else if (userId) {
      where.userId = userId;
    }

    const commissions = await prisma.commissionRecord.findMany({
      where: where as any,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        sale: { select: { id: true, total: true, createdAt: true } },
        appointment: {
          select: {
            id: true,
            date: true,
            startTime: true,
            clientName: true,
            services: { include: { service: { select: { id: true, name: true } } } },
          },
        },
      },
    });

    const summary = {
      totalCommissions: commissions.reduce((sum, c) => sum + c.amount, 0),
      pendingCommissions: commissions.filter((c) => c.status === 'pending').reduce((sum, c) => sum + c.amount, 0),
      paidCommissions: commissions.filter((c) => c.status === 'paid').reduce((sum, c) => sum + c.amount, 0),
      totalRecords: commissions.length,
    };

    res.json({ summary, commissions });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener comisiones' });
  }
});

router.get('/products/top', auth, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, limit } = req.query;
    const takeNum = Math.min(50, parseInt(limit as string) || 10);

    const dateFilter: Record<string, unknown> = {};
    if (startDate && endDate) {
      dateFilter.createdAt = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }

    const sales = await prisma.sale.findMany({
      where: {
        companyId: req.companyId!,
        ...(req.user!.role === 'profesional' ? { userId: req.user!.id } : {}),
        ...dateFilter,
      } as any,
      include: {
        itemsDetail: {
          where: { productId: { not: null } },
          include: { product: { select: { id: true, name: true, sku: true } } },
        },
      },
    });

    const productMap = new Map<string, { id: string; name: string; sku: string | null; quantity: number; revenue: number }>();

    for (const sale of sales) {
      for (const item of sale.itemsDetail) {
        if (!item.product) continue;
        const existing = productMap.get(item.product.id);
        if (existing) {
          existing.quantity += item.quantity;
          existing.revenue += item.total;
        } else {
          productMap.set(item.product.id, {
            id: item.product.id,
            name: item.product.name,
            sku: item.product.sku,
            quantity: item.quantity,
            revenue: item.total,
          });
        }
      }
    }

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, takeNum);

    res.json({ topProducts });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener productos top' });
  }
});

export default router;
