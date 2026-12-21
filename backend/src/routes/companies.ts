import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';

const router = Router();

const companySchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  logo: z.string().optional().or(z.literal('')),
});

const moduleSchema = z.object({
  moduleKey: z.string().min(1),
  enabled: z.boolean(),
});

router.get('/', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const companies = await prisma.company.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { users: true, branches: true, services: true, clients: true } },
        modules: true,
      },
    });
    res.json(companies);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar empresas' });
  }
});

router.post('/', auth, requiresRole('super_admin'), validate(companySchema), async (req: Request, res: Response) => {
  try {
    const { name, slug, email, phone, address, logo } = req.body;

    const existing = await prisma.company.findUnique({ where: { slug } });
    if (existing) {
      res.status(400).json({ error: 'El slug ya existe' });
      return;
    }

    const company = await prisma.company.create({
      data: {
        name,
        slug,
        email: email || null,
        phone: phone || null,
        address: address || null,
        logo: logo || null,
        modules: {
          create: [
            { moduleKey: 'appointments', enabled: true },
            { moduleKey: 'inventory', enabled: true },
            { moduleKey: 'sales', enabled: true },
            { moduleKey: 'clients', enabled: true },
            { moduleKey: 'reports', enabled: true },
          ],
        },
      },
      include: { modules: true },
    });

    res.status(201).json(company);
  } catch (error) {
    res.status(500).json({ error: 'Error al crear empresa' });
  }
});

router.get('/:id', auth, requiresRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: {
        modules: true,
        _count: { select: { users: true, branches: true, services: true, clients: true, products: true } },
      },
    });

    if (!company) {
      res.status(404).json({ error: 'Empresa no encontrada' });
      return;
    }

    res.json(company);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener empresa' });
  }
});

router.put('/:id', auth, requiresRole('super_admin'), validate(companySchema), async (req: Request, res: Response) => {
  try {
    const { name, slug, email, phone, address, logo } = req.body;

    const existing = await prisma.company.findFirst({
      where: { slug, NOT: { id: req.params.id } },
    });
    if (existing) {
      res.status(400).json({ error: 'El slug ya está en uso' });
      return;
    }

    const company = await prisma.company.update({
      where: { id: req.params.id },
      data: {
        name,
        slug,
        email: email || null,
        phone: phone || null,
        address: address || null,
        logo: logo || null,
      },
      include: { modules: true },
    });

    res.json(company);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar empresa' });
  }
});

router.put('/:id/modules', auth, requiresRole('super_admin'), validate(z.object({ modules: z.array(moduleSchema) })), async (req: Request, res: Response) => {
  try {
    const { modules } = req.body;

    const company = await prisma.company.findUnique({ where: { id: req.params.id } });
    if (!company) {
      res.status(404).json({ error: 'Empresa no encontrada' });
      return;
    }

    for (const mod of modules) {
      await prisma.companyModule.upsert({
        where: { companyId_moduleKey: { companyId: req.params.id, moduleKey: mod.moduleKey } },
        update: { enabled: mod.enabled },
        create: { companyId: req.params.id, moduleKey: mod.moduleKey, enabled: mod.enabled },
      });
    }

    const updated = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: { modules: true },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar módulos' });
  }
});

export default router;
