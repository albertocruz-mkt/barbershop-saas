import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { validate } from '../middleware/validate';
import { auth, requiresRole } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimiter';
import logger from '../utils/logger';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().trim().min(1),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  companyName: z.string().min(1),
  companySlug: z.string().min(1),
  phone: z.string().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const customerLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().trim().min(1),
});

router.post('/login', authLimiter, validate(loginSchema), async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
    const userAgent = req.headers['user-agent'] || '';

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      logger.warn({ email, ipAddress }, 'Login failed: user not found');
      res.status(401).json({ error: 'Credenciales inválidas' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      logger.warn({ email, userId: user.id, ipAddress }, 'Login failed: invalid password');
      await prisma.authLog.create({
        data: { userId: user.id, companyId: user.companyId, action: 'failed_login', ipAddress, userAgent },
      }).catch(() => {});
      res.status(401).json({ error: 'Credenciales inválidas' });
      return;
    }

    if (!user.isActive) {
      logger.warn({ email, userId: user.id, ipAddress }, 'Login failed: account disabled');
      res.status(403).json({ error: 'Usuario desactivado' });
      return;
    }

    const payload = { id: user.id, companyId: user.companyId, role: user.role, email: user.email };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    const [session] = await prisma.$transaction([
      prisma.session.create({
        data: {
          userId: user.id,
          token: accessToken,
          refreshToken,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          lastActiveAt: new Date(),
          ipAddress,
          userAgent,
        },
      }),
      prisma.authLog.create({
        data: {
          userId: user.id,
          companyId: user.companyId,
          action: 'login',
          ipAddress,
          userAgent,
        },
      }),
    ]);

    await prisma.user.update({ where: { id: user.id }, data: { refreshToken } });

    logger.info({ userId: user.id, email, ipAddress }, 'Login successful');

    res.json({
      accessToken,
      refreshToken,
      sessionId: session.id,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        companyId: user.companyId,
        phone: user.phone,
        photo: user.photo,
      },
    });
  } catch (error) {
    logger.error({ err: error }, 'Login error');
    res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

router.post('/register', auth, requiresRole('super_admin'), validate(registerSchema), async (req: Request, res: Response) => {
  try {
    const { email, password, name, companyName, companySlug, phone } = req.body;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(400).json({ error: 'El email ya está registrado' });
      return;
    }

    const existingCompany = await prisma.company.findUnique({ where: { slug: companySlug } });
    if (existingCompany) {
      res.status(400).json({ error: 'El slug de la empresa ya existe' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const company = await prisma.company.create({
      data: {
        name: companyName,
        slug: companySlug,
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
    });

    const user = await prisma.user.create({
      data: {
        companyId: company.id,
        email,
        passwordHash,
        name,
        role: 'admin',
        phone,
      },
    });

    res.status(201).json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      companyId: company.id,
    });
  } catch (error) {
    logger.error({ err: error }, 'Register error');
    res.status(500).json({ error: 'Error al registrar usuario' });
  }
});

router.post('/refresh', validate(refreshSchema), async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      res.status(401).json({ error: 'Refresh token inválido o expirado' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: payload.id } });
    if (!user || user.refreshToken !== refreshToken || !user.isActive) {
      logger.warn({ userId: payload.id }, 'Refresh token rejected');
      res.status(401).json({ error: 'Refresh token inválido' });
      return;
    }

    const newPayload = { id: user.id, companyId: user.companyId, role: user.role, email: user.email };
    const newAccessToken = generateAccessToken(newPayload);
    const newRefreshToken = generateRefreshToken(newPayload);

    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { refreshToken: newRefreshToken } }),
      prisma.session.updateMany({
        where: { refreshToken, isActive: true },
        data: { token: newAccessToken, refreshToken: newRefreshToken, lastActiveAt: new Date() },
      }),
    ]);

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (error) {
    logger.error({ err: error }, 'Refresh token error');
    res.status(500).json({ error: 'Error al refrescar token' });
  }
});

router.post('/logout', auth, async (req: Request, res: Response) => {
  try {
    const header = req.headers.authorization;
    const token = header?.substring(7);
    const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
    const userAgent = req.headers['user-agent'] || '';

    await prisma.$transaction([
      prisma.session.updateMany({
        where: { token, isActive: true },
        data: { isActive: false },
      }),
      prisma.user.update({
        where: { id: req.user!.id },
        data: { refreshToken: null },
      }),
      prisma.authLog.create({
        data: {
          userId: req.user!.id,
          companyId: req.companyId,
          action: 'logout',
          ipAddress,
          userAgent,
        },
      }),
    ]);

    logger.info({ userId: req.user!.id, ipAddress }, 'Logout');

    res.json({ message: 'Sesión cerrada' });
  } catch (error) {
    logger.error({ err: error }, 'Logout error');
    res.status(500).json({ error: 'Error al cerrar sesión' });
  }
});

router.get('/me', auth, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        photo: true,
        companyId: true,
        isActive: true,
        createdAt: true,
        trialEnabled: true,
        trialEndsAt: true,
        company: { select: { id: true, name: true, slug: true, logo: true } },
        branchAssignments: { select: { branchId: true, branch: { select: { id: true, name: true } } } },
      },
    });

    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    const header = req.headers.authorization;
    if (header) {
      const token = header.substring(7);
      await prisma.session.updateMany({
        where: { token, isActive: true },
        data: { lastActiveAt: new Date() },
      }).catch(() => {});
    }

    res.json(user);
  } catch (error) {
    logger.error({ err: error }, 'Get user error');
    res.status(500).json({ error: 'Error al obtener usuario' });
  }
});

// POST /api/auth/customer-login
router.post('/customer-login', authLimiter, validate(customerLoginSchema), async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '';
    const userAgent = req.headers['user-agent'] || '';

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      logger.warn({ email, ipAddress }, 'Customer login failed: user not found');
      res.status(401).json({ error: 'Credenciales inválidas' });
      return;
    }

    if (!user.isActive) {
      logger.warn({ email, userId: user.id, ipAddress }, 'Customer login failed: account disabled');
      res.status(403).json({ error: 'Usuario desactivado' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      logger.warn({ email, userId: user.id, ipAddress }, 'Customer login failed: wrong password');
      res.status(401).json({ error: 'Credenciales inválidas' });
      return;
    }

    const accessToken = generateAccessToken({ id: user.id, companyId: user.companyId, role: user.role, email: user.email });
    const refreshToken = generateRefreshToken({ id: user.id, companyId: user.companyId, role: user.role, email: user.email });

    await prisma.user.update({ where: { id: user.id }, data: { refreshToken } });

    logger.info({ userId: user.id, email, ipAddress }, 'Customer login successful');

    res.json({
      accessToken,
      refreshToken,
      user: { id: user.id, companyId: user.companyId, email: user.email, name: user.name, phone: user.phone, role: user.role, isActive: user.isActive },
    });
  } catch (error) {
    logger.error({ err: error }, 'Customer login error');
    res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

export default router;
