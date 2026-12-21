import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import logger from './logger';
import { verifyAccessToken } from './jwt';

let io: Server;

export function initSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()) || ['http://localhost:5173'],
      credentials: true,
    },
  });

  io.use((socket: Socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Authentication required'));
    }
    try {
      const payload = verifyAccessToken(token);
      (socket as any).userId = payload.id;
      (socket as any).companyId = payload.companyId;
      (socket as any).role = payload.role;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    logger.debug({ socketId: socket.id, userId: (socket as any).userId }, 'Client connected');

    socket.on('join:company', (companyId: string) => {
      if ((socket as any).companyId && companyId !== (socket as any).companyId) {
        logger.warn({ socketId: socket.id, requested: companyId, actual: (socket as any).companyId }, 'Unauthorized company room access attempt');
        return;
      }
      socket.join(`company:${companyId}`);
      logger.debug({ socketId: socket.id, companyId }, 'Joined company room');
    });

    socket.on('join:branch', (branchId: string) => {
      socket.join(`branch:${branchId}`);
      logger.debug({ socketId: socket.id, branchId }, 'Joined branch room');
    });

    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'Client disconnected');
    });
  });

  logger.info('Socket.IO initialized');
  return io;
}

export function getIO(): Server {
  if (!io) {
    throw new Error('Socket.IO not initialized. Call initSocket first.');
  }
  return io;
}

export function emitAppointmentCreated(companyId: string, branchId: string, appointment: any) {
  if (!io) return;
  io.to(`company:${companyId}`).emit('appointment:created', appointment);
  io.to(`branch:${branchId}`).emit('appointment:created', appointment);
}

export function emitAppointmentUpdated(companyId: string, branchId: string, appointment: any) {
  if (!io) return;
  io.to(`company:${companyId}`).emit('appointment:updated', appointment);
  io.to(`branch:${branchId}`).emit('appointment:updated', appointment);
}

export function emitAppointmentCancelled(companyId: string, branchId: string, appointment: any) {
  if (!io) return;
  io.to(`company:${companyId}`).emit('appointment:cancelled', appointment);
  io.to(`branch:${branchId}`).emit('appointment:cancelled', appointment);
}
