import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { validate } from '../middleware/validate';
import { auth } from '../middleware/auth';
import logger from '../utils/logger';
import { emitAppointmentCreated, emitAppointmentUpdated, emitAppointmentCancelled } from '../utils/socket';

const DEFAULT_WHATSAPP_TEMPLATE = 'Hola {nombre_cliente}, te confirmamos tu cita de {servicio} el {fecha} a las {hora} con {profesional} en {sucursal}. Tu número de cita es {numero_cita}.'

const DEFAULT_PROFESIONAL_TEMPLATE = 'Hola {profesional}, tienes una nueva cita reservada: {servicio} el {fecha} a las {hora} con el/la cliente {nombre_cliente} en {sucursal}. Cita #{numero_cita}.'

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`)
}

function buildWhatsAppLink(phone: string, message: string): string {
  const text = encodeURIComponent(message)
  const cleanPhone = phone.replace(/[^0-9]/g, '')
  return `https://wa.me/${cleanPhone}?text=${text}`
}

const router = Router();

const appointmentSchema = z.object({
  branchId: z.string().min(1),
  professionalId: z.string().min(1),
  clientId: z.string().optional().or(z.literal('')),
  clientName: z.string().min(1),
  clientPhone: z.string().optional().or(z.literal('')),
  clientEmail: z.string().email().optional().or(z.literal('')),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  notes: z.string().optional().or(z.literal('')),
  serviceIds: z.array(z.string()).optional(),
});

const statusSchema = z.object({
  status: z.enum(['pending', 'pending_confirmation', 'reserved_no_payment', 'confirmed', 'paid', 'cancelled', 'completed', 'no_show']),
});

router.get('/', auth, async (req: Request, res: Response) => {
  try {
    const { date, professionalId, branchId, status, startDate, endDate } = req.query;

    const where: Record<string, unknown> = { companyId: req.companyId! };

    if (date) {
      const dateStr = date as string;
      where.date = {
        gte: new Date(dateStr + 'T00:00:00.000Z'),
        lte: new Date(dateStr + 'T23:59:59.999Z'),
      } as any;
    }

    if (startDate && endDate) {
      where.date = {
        gte: new Date((startDate as string) + 'T00:00:00.000Z'),
        lte: new Date((endDate as string) + 'T23:59:59.999Z'),
      } as any;
    }

    if (req.user!.role === 'profesional') {
      const prof = await prisma.professional.findFirst({ where: { userId: req.user!.id } });
      if (prof) where.professionalId = prof.id;
    } else {
      if (professionalId) where.professionalId = professionalId;
    }
    if (branchId) where.branchId = branchId;
    if (status) where.status = status;

    const appointments = await prisma.appointment.findMany({
      where: where as any,
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      include: {
        professional: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        client: { select: { id: true, name: true, phone: true } },
        services: {
          include: { service: { select: { id: true, name: true, duration: true, price: true } } },
        },
      },
    });
    res.json(appointments);
  } catch (error) {
    res.status(500).json({ error: 'Error al listar citas' });
  }
});

router.post('/', auth, validate(appointmentSchema), async (req: Request, res: Response) => {
  try {
    const { isTrialActive } = require('../utils/trial')
    if (await isTrialActive(req.user!.id)) {
      const dateStr = req.body.date as string;
      const dayStart = new Date(dateStr + 'T00:00:00.000Z');
      const dayEnd = new Date(dateStr + 'T23:59:59.999Z');
      const dayCount = await prisma.appointment.count({
        where: {
          companyId: req.companyId!,
          date: { gte: dayStart, lte: dayEnd },
          status: { not: 'cancelled' },
        },
      })
      if (dayCount >= 10) {
        res.status(403).json({ error: 'Los usuarios en modo trial están limitados a 10 citas por día' })
        return
      }
    }
    const { branchId, professionalId, clientId, clientName, clientPhone, clientEmail, date, startTime, endTime, notes, serviceIds } = req.body;

    const professional = await prisma.professional.findFirst({
      where: { id: professionalId, branch: { companyId: req.companyId! } },
    });
    if (!professional) {
      res.status(400).json({ error: 'Profesional no válido' });
      return;
    }

    const professionalWithPhone = await prisma.professional.findFirst({
      where: { id: professionalId },
      select: { id: true, name: true, phone: true },
    });

    const servicePrices = new Map<string, number>();
    if (serviceIds?.length) {
      const services = await prisma.service.findMany({
        where: { id: { in: serviceIds }, companyId: req.companyId! },
        select: { id: true, price: true },
      });
      for (const s of services) {
        servicePrices.set(s.id, s.price);
      }
    }

    const appointmentDate = new Date(date);

    const appointment = await prisma.appointment.create({
      data: {
        companyId: req.companyId!,
        branchId,
        professionalId,
        clientId: clientId || null,
        clientName,
        clientPhone: clientPhone || null,
        clientEmail: clientEmail || null,
        date: appointmentDate,
        startTime,
        endTime,
        notes: notes || null,
        createdById: req.user!.id,
        services: serviceIds?.length
          ? {
              create: serviceIds.map((serviceId: string) => ({
                serviceId,
                price: servicePrices.get(serviceId) || 0,
              })),
            }
          : undefined,
      },
      include: {
        professional: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, whatsappPhone: true, whatsappEnabled: true, whatsappTemplate: true } },
        client: { select: { id: true, name: true } },
        services: { include: { service: { select: { id: true, name: true, price: true } } } },
      },
    });

    let whatsappClientLink: string | undefined
    let whatsappProfessionalLink: string | undefined
    const branchWA = appointment.branch
    const serviceNames = appointment.services.map(s => s.service?.name).filter(Boolean).join(', ')
    const templateVars = {
      nombre_cliente: clientName,
      servicio: serviceNames,
      fecha: appointmentDate.toLocaleDateString('es-HN'),
      hora: startTime,
      profesional: appointment.professional.name,
      sucursal: appointment.branch.name,
      total: '',
      numero_cita: appointment.id.slice(-6).toUpperCase(),
    }

    // Link for client
    if (clientPhone) {
      const template = branchWA.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE
      const message = renderTemplate(template, templateVars)
      whatsappClientLink = buildWhatsAppLink(clientPhone, message)
    }

    // Link for professional
    const profPhone = professionalWithPhone?.phone
    if (profPhone) {
      const message = renderTemplate(DEFAULT_PROFESIONAL_TEMPLATE, templateVars)
      whatsappProfessionalLink = buildWhatsAppLink(profPhone, message)
    }

    // Emit real-time event
    emitAppointmentCreated(req.companyId!, branchId, appointment);

    res.status(201).json({ ...appointment, whatsappClientLink, whatsappProfessionalLink });
  } catch (error) {
    res.status(500).json({ error: 'Error al crear cita' });
  }
});

router.put('/:id', auth, validate(appointmentSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.appointment.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
      include: { services: true },
    });
    if (!existing) {
      res.status(404).json({ error: 'Cita no encontrada' });
      return;
    }

    const { branchId, professionalId, clientId, clientName, clientPhone, clientEmail, date, startTime, endTime, notes, serviceIds } = req.body;
    const appointmentDate = new Date(date);

    await prisma.appointmentService.deleteMany({ where: { appointmentId: req.params.id } });

    const updated = await prisma.appointment.update({
      where: { id: req.params.id },
      data: {
        branchId,
        professionalId,
        clientId: clientId || null,
        clientName,
        clientPhone: clientPhone || null,
        clientEmail: clientEmail || null,
        date: appointmentDate,
        startTime,
        endTime,
        notes: notes || null,
        services: serviceIds?.length
          ? {
              create: await Promise.all(
                serviceIds.map(async (serviceId: string) => {
                  const service = await prisma.service.findFirst({
                    where: { id: serviceId, companyId: req.companyId! },
                  });
                  return { serviceId, price: service?.price || 0 };
                })
              ),
            }
          : undefined,
      },
      include: {
        professional: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        client: { select: { id: true, name: true } },
        services: { include: { service: { select: { id: true, name: true, price: true } } } },
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar cita' });
  }
});

router.put('/:id/status', auth, validate(statusSchema), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.appointment.findFirst({
      where: { id: req.params.id, companyId: req.companyId! },
    });
    if (!existing) {
      res.status(404).json({ error: 'Cita no encontrada' });
      return;
    }

    const { status } = req.body;
    const updated = await prisma.appointment.update({
      where: { id: req.params.id },
      data: { status },
      include: {
        professional: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        client: { select: { id: true, name: true } },
        services: { include: { service: { select: { id: true, name: true } } } },
      },
    });

    // Send cancellation email if status changed to cancelled
    if (status === 'cancelled' && existing.clientEmail) {
      try {
        const { sendBookingCancellationEmail } = await import('../utils/email');
        await sendBookingCancellationEmail(existing.clientEmail, {
          clientName: existing.clientName,
          service: 'Servicio',
          date: existing.date.toISOString().slice(0, 10),
          time: existing.startTime,
        });
      } catch (emailErr) {
        logger.error({ err: emailErr }, 'Failed to send cancellation email');
      }
    }

    // Emit real-time event
    if (status === 'cancelled') {
      emitAppointmentCancelled(req.companyId!, existing.branchId, updated);
    } else {
      emitAppointmentUpdated(req.companyId!, existing.branchId, updated);
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Error al actualizar estado de cita' });
  }
});

router.get('/availability', auth, async (req: Request, res: Response) => {
  try {
    const { professionalId, date } = req.query;

    if (!professionalId || !date) {
      res.status(400).json({ error: 'Se requieren professionalId y date' });
      return;
    }

    const professional = await prisma.professional.findFirst({
      where: { id: professionalId as string, branch: { companyId: req.companyId! } },
      include: { blocks: true },
    });
    if (!professional) {
      res.status(404).json({ error: 'Profesional no encontrado' });
      return;
    }

    const dateStr = date as string;
    const [year, month, day] = dateStr.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day);
    const dayOfWeek = dateObj.getDay();

    const dayBlocks = professional.blocks.filter((b) => b.dayOfWeek === dayOfWeek);

    let workingHours = { start: '09:00', end: '18:00' };

    if (dayBlocks.length > 0) {
      const earliest = dayBlocks.reduce((min, b) => b.startTime < min ? b.startTime : min, dayBlocks[0].startTime);
      const latest = dayBlocks.reduce((max, b) => b.endTime > max ? b.endTime : max, dayBlocks[0].endTime);
      workingHours = { start: earliest, end: latest };
    } else if (professional.schedule) {
      try {
        const schedule = JSON.parse(professional.schedule);
        const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const dayName = days[dayOfWeek];
        if (schedule[dayName]) {
          workingHours = schedule[dayName];
        }
      } catch {
        workingHours = { start: '09:00', end: '18:00' };
      }
    }

    const dayStart = new Date(dateStr + 'T00:00:00.000Z');
    const dayEnd = new Date(dateStr + 'T23:59:59.999Z');

    const existingAppointments = await prisma.appointment.findMany({
      where: {
        companyId: req.companyId!,
        professionalId: professionalId as string,
        date: { gte: dayStart, lte: dayEnd } as any,
        status: { notIn: ['cancelled', 'no_show'] },
      },
      orderBy: { startTime: 'asc' },
    });

    const slots: string[] = [];
    const [startHour, startMin] = workingHours.start.split(':').map(Number);
    const [endHour, endMin] = workingHours.end.split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    function timeToMinutes(t: string): number {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    }

    function minutesToTime(m: number): string {
      const h = Math.floor(m / 60).toString().padStart(2, '0');
      const min = (m % 60).toString().padStart(2, '0');
      return `${h}:${min}`;
    }

    const occupiedIntervals = existingAppointments.map((a) => ({
      start: timeToMinutes(a.startTime),
      end: timeToMinutes(a.endTime),
    }));

    for (let m = startMinutes; m < endMinutes; m += 30) {
      const slotStart = m;
      const slotEnd = m + 30;

      let blocked = false;
      for (const occ of occupiedIntervals) {
        if (slotStart < occ.end && slotEnd > occ.start) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      slots.push(minutesToTime(slotStart));
    }

    res.json({ date: date as string, professionalId: professionalId as string, slots });
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar disponibilidad' });
  }
});

export default router;
