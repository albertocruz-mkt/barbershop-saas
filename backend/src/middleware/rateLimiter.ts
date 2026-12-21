import rateLimit from 'express-rate-limit';

// General: 100 requests per minute per IP
export const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: 'Demasiadas peticiones, intenta de nuevo en 1 minuto' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth: 10 attempts per minute (brute-force protection)
export const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Demasiados intentos de inicio de sesión, espera 1 minuto' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Booking: 20 per minute per IP
export const bookingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'Demasiadas reservas, intenta de nuevo en 1 minuto' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public search: 60 per minute per IP
export const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'Demasiadas búsquedas, intenta de nuevo en 1 minuto' },
  standardHeaders: true,
  legacyHeaders: false,
});
