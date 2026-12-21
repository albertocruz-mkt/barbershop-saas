import { Router, Request, Response } from 'express';
import { prisma } from '../utils/prisma';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

router.get('/sessions', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const sessions = await prisma.session.findMany({
      where: { isActive: true },
      orderBy: { lastActiveAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            companyId: true,
            company: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    });
    res.json({ sessions });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener sesiones activas' });
  }
});

router.get('/employee-creations', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const creations = await prisma.employeeCreation.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        adminUser: { select: { id: true, name: true, email: true } },
        createdUser: { select: { id: true, name: true, email: true, role: true } },
        company: { select: { id: true, name: true, slug: true } },
      },
    });

    const byAdmin = new Map<string, { admin: { id: string; name: string; email: string }; company: { id: string; name: string; slug: string }; total: number; byRole: Record<string, number> }>();
    for (const c of creations) {
      const key = c.adminUserId;
      if (!byAdmin.has(key)) {
        byAdmin.set(key, {
          admin: c.adminUser,
          company: c.company,
          total: 0,
          byRole: {},
        });
      }
      const entry = byAdmin.get(key)!;
      entry.total++;
      entry.byRole[c.role] = (entry.byRole[c.role] || 0) + 1;
    }

    res.json({
      totalCreations: creations.length,
      byAdmin: Array.from(byAdmin.values()),
      recentCreations: creations.slice(0, 50),
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener datos de creación de empleados' });
  }
});

router.get('/clients', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const clients = await prisma.client.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        company: { select: { id: true, name: true } },
        _count: { select: { appointments: true, sales: true } },
      },
    });

    const enriched = await Promise.all(
      clients.map(async (client) => {
        const salesAgg = await prisma.sale.aggregate({
          where: { clientId: client.id },
          _sum: { total: true },
        });

        const lastAppointment = await prisma.appointment.findFirst({
          where: { clientId: client.id },
          orderBy: { date: 'desc' },
          select: { date: true, branch: { select: { id: true, name: true } } },
        });

        const branchCounts = await prisma.appointment.groupBy({
          by: ['branchId'],
          where: { clientId: client.id },
          _count: true,
          orderBy: { _count: { branchId: 'desc' } },
          take: 1,
        });

        let favoriteBranch = null;
        if (branchCounts.length > 0) {
          const branch = await prisma.branch.findUnique({
            where: { id: branchCounts[0].branchId },
            select: { id: true, name: true },
          });
          favoriteBranch = branch;
        }

        return {
          id: client.id,
          name: client.name,
          phone: client.phone,
          email: client.email,
          company: client.company,
          totalAppointments: client._count.appointments,
          totalSales: client._count.sales,
          totalSpent: salesAgg._sum.total || 0,
          lastAppointmentDate: lastAppointment?.date || null,
          favoriteBranch,
          createdAt: client.createdAt,
        };
      })
    );

    res.json({ clients: enriched, total: enriched.length });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener clientes' });
  }
});

router.get('/companies', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const companies = await prisma.company.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            users: true,
            branches: true,
            clients: true,
            services: true,
            products: true,
            appointments: true,
            sales: true,
          },
        },
      },
    });

    const enriched = await Promise.all(
      companies.map(async (c) => {
        const userRoles = await prisma.user.groupBy({
          by: ['role'],
          where: { companyId: c.id },
          _count: true,
        });

        const salesAgg = await prisma.sale.aggregate({
          where: { companyId: c.id },
          _sum: { total: true },
        });

        const monthStart = new Date();
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        const monthSalesAgg = await prisma.sale.aggregate({
          where: { companyId: c.id, createdAt: { gte: monthStart } },
          _sum: { total: true },
          _count: true,
        });

        const activeSessions = await prisma.session.count({
          where: { user: { companyId: c.id }, isActive: true },
        });

        const roleCounts: Record<string, number> = {};
        for (const r of userRoles) {
          roleCounts[r.role] = r._count;
        }

        const adminUser = await prisma.user.findFirst({
          where: { companyId: c.id, role: 'admin' },
          select: { id: true, name: true, email: true },
          orderBy: { createdAt: 'asc' },
        });

        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          email: c.email,
          phone: c.phone,
          isActive: c.isActive,
          adminUser,
          totalUsers: c._count.users,
          usersByRole: roleCounts,
          totalBranches: c._count.branches,
          totalClients: c._count.clients,
          totalServices: c._count.services,
          totalProducts: c._count.products,
          totalAppointments: c._count.appointments,
          totalSales: c._count.sales,
          totalRevenue: salesAgg._sum.total || 0,
          monthRevenue: monthSalesAgg._sum.total || 0,
          monthSalesCount: monthSalesAgg._count,
          activeSessions,
          createdAt: c.createdAt,
        };
      })
    );

    res.json({ companies: enriched, total: enriched.length });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener empresas' });
  }
});

router.get('/employees', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const employees = await prisma.user.findMany({
      where: { role: { not: 'super_admin' } },
      orderBy: [{ companyId: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        isActive: true,
        createdAt: true,
        company: { select: { id: true, name: true, slug: true } },
        branchAssignments: {
          select: { branch: { select: { id: true, name: true } } },
        },
      },
    });

    const creations = await prisma.employeeCreation.findMany({
      select: {
        createdUserId: true,
        adminUser: { select: { id: true, name: true, email: true } },
        createdAt: true,
      },
    });
    const creationMap = new Map(creations.map(c => [c.createdUserId, c]));

    const sessionsCounts = await prisma.session.groupBy({
      by: ['userId'],
      where: { isActive: true },
      _count: true,
    });
    const sessionMap = new Map(sessionsCounts.map(s => [s.userId, s._count]));

    const enriched = employees.map((e) => ({
      id: e.id,
      name: e.name,
      email: e.email,
      role: e.role,
      phone: e.phone,
      isActive: e.isActive,
      company: e.company,
      branches: e.branchAssignments.map(ba => ba.branch),
      createdBy: creationMap.get(e.id)?.adminUser || null,
      createdAt: e.createdAt,
      isOnline: (sessionMap.get(e.id) || 0) > 0,
    }));

    res.json({
      employees: enriched,
      total: enriched.length,
      byCompany: enriched.reduce((acc: Record<string, number>, e) => {
        const name = e.company?.name ?? 'Sin empresa';
        acc[name] = (acc[name] || 0) + 1;
        return acc;
      }, {}),
      byRole: enriched.reduce((acc: Record<string, number>, e) => {
        acc[e.role] = (acc[e.role] || 0) + 1;
        return acc;
      }, {}),
    });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener empleados' });
  }
});

router.get('/auth-logs', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, action, userId } = req.query;
    const where: Record<string, unknown> = {};

    if (startDate && endDate) {
      where.timestamp = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      } as any;
    }
    if (action) where.action = action;
    if (userId) where.userId = userId;

    const logs = await prisma.authLog.findMany({
      where: where as any,
      orderBy: { timestamp: 'desc' },
      take: 200,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        company: { select: { id: true, name: true } },
      },
    });

    const enriched = await Promise.all(
      logs.map(async (log) => {
        let duration: number | null = null;
        if (log.action === 'logout' && log.sessionId) {
          const sessionLog = await prisma.authLog.findFirst({
            where: { sessionId: log.sessionId, action: 'login' },
            select: { timestamp: true },
          });
          if (sessionLog) {
            duration = log.timestamp.getTime() - sessionLog.timestamp.getTime();
          }
        }
        return { ...log, duration };
      })
    );

    res.json({ logs: enriched, total: enriched.length });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener logs de autenticación' });
  }
});

router.delete('/companies/:id', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const company = await prisma.company.findUnique({ where: { id } });
    if (!company) { res.status(404).json({ error: 'Empresa no encontrada' }); return; }

    await prisma.$transaction(async (tx) => {
      await tx.authLog.deleteMany({ where: { companyId: id } });
      await tx.employeeCreation.deleteMany({ where: { companyId: id } });

      const appointments = await tx.appointment.findMany({ where: { companyId: id }, select: { id: true } });
      for (const a of appointments) {
        await tx.appointmentService.deleteMany({ where: { appointmentId: a.id } });
        await tx.commissionRecord.deleteMany({ where: { appointmentId: a.id } });
        await tx.payment.deleteMany({ where: { appointmentId: a.id } });
      }
      await tx.appointment.deleteMany({ where: { companyId: id } });

      const sales = await tx.sale.findMany({ where: { companyId: id }, select: { id: true } });
      for (const s of sales) {
        await tx.saleItem.deleteMany({ where: { saleId: s.id } });
        await tx.commissionRecord.deleteMany({ where: { saleId: s.id } });
      }
      await tx.sale.deleteMany({ where: { companyId: id } });

      const invoices = await tx.invoice.findMany({ where: { companyId: id }, select: { id: true } });
      for (const inv of invoices) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: inv.id } });
      }
      await tx.invoiceAuditLog.deleteMany({ where: { companyId: id } });
      await tx.invoice.deleteMany({ where: { companyId: id } });

      const branches = await tx.branch.findMany({ where: { companyId: id }, select: { id: true } });
      for (const br of branches) {
        const profs = await tx.professional.findMany({ where: { branchId: br.id }, select: { id: true } });
        for (const prof of profs) {
          await tx.professionalBlock.deleteMany({ where: { professionalId: prof.id } });
          await tx.professional.delete({ where: { id: prof.id } });
        }
      }

      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: id } } });
      await tx.purchaseOrder.deleteMany({ where: { companyId: id } });
      await tx.providerProduct.deleteMany({ where: { provider: { companyId: id } } });
      await tx.provider.deleteMany({ where: { companyId: id } });
      await tx.inventoryMovement.deleteMany({ where: { companyId: id } });
      await tx.product.deleteMany({ where: { companyId: id } });
      await tx.branchService.deleteMany({ where: { branch: { companyId: id } } });
      await tx.service.deleteMany({ where: { companyId: id } });
      await tx.client.deleteMany({ where: { companyId: id } });
      await tx.expense.deleteMany({ where: { companyId: id } });

      const users = await tx.user.findMany({ where: { companyId: id }, select: { id: true } });
      for (const u of users) {
        await tx.userBranch.deleteMany({ where: { userId: u.id } });
        await tx.session.deleteMany({ where: { userId: u.id } });
        await tx.commissionRecord.deleteMany({ where: { userId: u.id } });
      }
      await tx.user.deleteMany({ where: { companyId: id } });
      await tx.branch.deleteMany({ where: { companyId: id } });
      await tx.companySettings.deleteMany({ where: { companyId: id } });
      await tx.cAIConfig.deleteMany({ where: { companyId: id } });
      await tx.companyModule.deleteMany({ where: { companyId: id } });
      await tx.company.delete({ where: { id } });
    });

    res.json({ message: `Empresa "${company.name}" eliminada permanentemente` });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar empresa' });
  }
});

export default router;