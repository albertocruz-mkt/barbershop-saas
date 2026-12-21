import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const userSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).optional().or(z.literal('')),
  name: z.string().min(1),
  phone: z.string().optional().or(z.literal('')),
  role: z.enum(['admin', 'profesional', 'receptionist']).default('profesional'),
  branchIds: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
  trialEnabled: z.boolean().optional(),
});

router.get('/', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const where: Record<string, unknown> = {};

    if (req.user!.role === 'super_admin') {
      // super_admin sees all users across all companies
    } else {
      where.companyId = req.companyId!;
      if (req.user!.role === 'profesional') {
        where.OR = [
          { role: 'receptionist' },
          { id: req.user!.id },
        ];
      }
    }

    const users = await prisma.user.findMany({
      where: where as any,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        photo: true,
        createdAt: true,
        trialEnabled: true,
        trialEndsAt: true,
        branchAssignments: {
          select: { branchId: true, branch: { select: { id: true, name: true } } },
        },
      },
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar usuarios' });
  }
});

router.post('/', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(userSchema), async (req: Request, res: Response) => {
  try {
    const { isTrialActive } = require('../utils/trial')
    if (await isTrialActive(req.user!.id)) {
      res.status(403).json({ error: 'Los usuarios en modo trial no pueden crear usuarios' });
      return;
    }
    const { email, password, name, phone, role, branchIds } = req.body;

    if (req.user!.role === 'profesional' && role !== 'receptionist') {
      res.status(403).json({ error: 'Los profesionales solo pueden crear recepcionistas' });
      return;
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(400).json({ error: 'El email ya está registrado' });
      return;
    }

    const passwordHash = password ? await bcrypt.hash(password, 10) : await bcrypt.hash('123456', 10);

    // When super_admin creates a profesional, create a new independent company
    let targetCompanyId = req.companyId!;

    if (req.user!.role === 'super_admin' && role === 'profesional') {
      const baseSlug = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '-');
      const slug = `${baseSlug}-${Date.now().toString(36)}`;
      const newCompany = await prisma.company.create({
        data: {
          name: `${name} - ${email}`,
          slug,
          email,
          phone: phone || null,
        },
      });
      targetCompanyId = newCompany.id;
    }

    const branchIdsToAssign = branchIds ?? [];

    const user = await prisma.user.create({
      data: {
        companyId: targetCompanyId,
        email,
        passwordHash,
        name,
        phone: phone || null,
        role,
        branchAssignments: branchIdsToAssign.length > 0
          ? { create: branchIdsToAssign.map((branchId: string) => ({ branchId })) }
          : undefined,
      },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        branchAssignments: {
          select: { branchId: true, branch: { select: { id: true, name: true } } },
        },
      },
    });

    if (req.user!.role !== 'super_admin' && role !== 'admin') {
      await prisma.employeeCreation.create({
        data: {
          adminUserId: req.user!.id,
          createdUserId: user.id,
          companyId: targetCompanyId,
          role,
        },
      }).catch(() => {});
    }

    res.status(201).json(user);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear usuario' });
  }
});

router.put('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(userSchema.partial()), async (req: Request, res: Response) => {
  try {
    const userWhere: Record<string, unknown> = { id: req.params.id };
    if (req.user!.role !== 'super_admin') {
      userWhere.companyId = req.companyId!;
    }
    const user = await prisma.user.findFirst({ where: userWhere });
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    if (req.user!.role === 'profesional' && user.role !== 'receptionist') {
      res.status(403).json({ error: 'Solo puedes editar recepcionistas' });
      return;
    }

    const { email, password, name, phone, role, branchIds, isActive } = req.body;

    if (email && email !== user.email) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        res.status(400).json({ error: 'El email ya está en uso' });
        return;
      }
    }

    const data: Record<string, unknown> = {};
    if (email !== undefined) data.email = email;
    if (name !== undefined) data.name = name;
    if (phone !== undefined) data.phone = phone || null;
    if (role !== undefined) data.role = role;
    if (isActive !== undefined) data.isActive = isActive;
    if (password) data.passwordHash = await bcrypt.hash(password, 10);

    const { trialEnabled } = req.body;
    if (trialEnabled !== undefined) {
      data.trialEnabled = trialEnabled;
      if (trialEnabled) {
        const ends = new Date();
        ends.setDate(ends.getDate() + 25);
        data.trialEndsAt = ends;
      } else {
        data.trialEndsAt = null;
      }
    }

    if (branchIds !== undefined) {
      await prisma.userBranch.deleteMany({ where: { userId: req.params.id } });
      if (branchIds.length > 0) {
        await prisma.userBranch.createMany({
          data: branchIds.map((branchId: string) => ({ userId: req.params.id, branchId })),
        });
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        trialEnabled: true,
        trialEndsAt: true,
        branchAssignments: {
          select: { branchId: true, branch: { select: { id: true, name: true } } },
        },
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar usuario' });
  }
});

router.delete('/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const where: Record<string, unknown> = { id: req.params.id };
    if (req.user!.role !== 'super_admin') {
      where.companyId = req.companyId!;
    }

    const user = await prisma.user.findFirst({ where: where as any });
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    if (req.user!.role === 'profesional' && user.role !== 'receptionist') {
      res.status(403).json({ error: 'Solo puedes eliminar recepcionistas' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      const professional = await tx.professional.findUnique({ where: { userId: req.params.id } });

      await tx.userBranch.deleteMany({ where: { userId: req.params.id } });
      await tx.session.deleteMany({ where: { userId: req.params.id } });
      await tx.authLog.deleteMany({ where: { userId: req.params.id } });
      await tx.employeeCreation.deleteMany({ where: { createdUserId: req.params.id } });
      await tx.employeeCreation.deleteMany({ where: { adminUserId: req.params.id } });
      await tx.commissionRecord.deleteMany({ where: { userId: req.params.id } });

      if (professional) {
        await tx.professionalBlock.deleteMany({ where: { professionalId: professional.id } });
        await tx.appointmentService.deleteMany({
          where: { appointment: { professionalId: professional.id } },
        });
        await tx.appointment.deleteMany({ where: { professionalId: professional.id } });
        await tx.professional.delete({ where: { id: professional.id } });
      }

      await tx.user.delete({ where: { id: req.params.id } });
    });

    res.json({ message: 'Usuario eliminado permanentemente' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar usuario' });
  }
});

export default router;
