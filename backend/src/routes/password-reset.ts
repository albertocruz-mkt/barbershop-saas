import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { sendPasswordResetEmail } from '../utils/email';
import { authLimiter } from '../middleware/rateLimiter';
import logger from '../utils/logger';

const router = Router();

const forgotSchema = z.object({
  email: z.string().email('Correo inválido'),
});

const resetSchema = z.object({
  token: z.string().min(1, 'Token requerido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

// POST /api/auth/forgot-password
router.post('/forgot-password', authLimiter, validate(forgotSchema), async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // No revelar si el email existe o no
      res.json({ message: 'Si el correo existe, recibirás un enlace para restablecer tu contraseña' });
      return;
    }

    if (!user.isActive) {
      res.json({ message: 'Si el correo existe, recibirás un enlace para restablecer tu contraseña' });
      return;
    }

    // Invalidar tokens anteriores de este usuario
    await prisma.passwordReset.updateMany({
      where: { userId: user.id, used: false },
      data: { used: true },
    });

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    await prisma.passwordReset.create({
      data: {
        userId: user.id,
        token,
        expiresAt,
      },
    });

    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
    await sendPasswordResetEmail(email, resetUrl);

    res.json({ message: 'Si el correo existe, recibirás un enlace para restablecer tu contraseña' });
  } catch (error) {
    logger.error({ err: error }, 'Error in forgot-password');
    res.status(500).json({ error: 'Error al procesar la solicitud' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', validate(resetSchema), async (req: Request, res: Response) => {
  try {
    const { token, password } = req.body;

    const resetRecord = await prisma.passwordReset.findUnique({ where: { token } });
    if (!resetRecord) {
      res.status(400).json({ error: 'Token inválido' });
      return;
    }

    if (resetRecord.used) {
      res.status(400).json({ error: 'Token ya utilizado' });
      return;
    }

    if (new Date() > resetRecord.expiresAt) {
      res.status(400).json({ error: 'Token expirado, solicita uno nuevo' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: resetRecord.userId },
      data: { passwordHash },
    });

    await prisma.passwordReset.update({
      where: { id: resetRecord.id },
      data: { used: true },
    });

    res.json({ message: 'Contraseña actualizada correctamente' });
  } catch (error) {
    logger.error({ err: error }, 'Error in reset-password');
    res.status(500).json({ error: 'Error al restablecer la contraseña' });
  }
});

export default router;
