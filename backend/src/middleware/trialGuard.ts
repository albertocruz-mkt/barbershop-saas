import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { isTrialExpired } from '../utils/trial';

export async function trialGuard(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7);
    const payload = verifyAccessToken(token);
    if (!payload?.id) return next();

    const expired = await isTrialExpired(payload.id);
    if (expired) {
      res.status(403).json({ error: 'Tu periodo de prueba ha expirado. Inicia sesion para continuar.' });
      return;
    }
    next();
  } catch {
    next();
  }
}
