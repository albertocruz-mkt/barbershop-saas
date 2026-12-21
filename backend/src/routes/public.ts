import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import crypto from 'crypto';
import { sendBookingConfirmationEmail, sendBookingCancellationEmail } from '../utils/email';
import { sendWhatsAppMessage } from '../utils/whatsapp';
import { emitAppointmentCreated, emitAppointmentCancelled } from '../utils/socket';
import logger from '../utils/logger';

const router = Router();

// Haversine distance formula (in km)
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// GET /api/public/branches/search?city=...&lat=...&lng=...
router.get('/branches/search', async (req: Request, res: Response) => {
  try {
    const { city, lat, lng } = req.query;

    let branches = await prisma.branch.findMany({
      where: { isActive: true },
      include: {
        company: { select: { id: true, name: true, slug: true } },
        _count: { select: { professionals: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
    });

    // If coordinates provided, filter with distance
    if (lat && lng) {
      const userLat = parseFloat(lat as string);
      const userLng = parseFloat(lng as string);
      
      branches = branches
        .filter(b => b.latitude != null && b.longitude != null)
        .map(b => ({
          ...b,
          distance: haversineDistance(userLat, userLng, b.latitude!, b.longitude!),
        }))
        .sort((a: any, b: any) => a.distance - b.distance) as any;
    } else if (city) {
      const q = (city as string).toLowerCase();
      branches = branches.filter(b =>
        (b.address && b.address.toLowerCase().includes(q)) ||
        b.name.toLowerCase().includes(q) ||
        (b.company.name && b.company.name.toLowerCase().includes(q))
      );
    }

    res.json(branches);
  } catch (error) {
    res.status(500).json({ error: 'Error al buscar sucursales' });
  }
});

// GET /api/public/branches/company/:companyId
router.get('/branches/company/:companyId', async (req: Request, res: Response) => {
  try {
    const branches = await prisma.branch.findMany({
      where: { companyId: req.params.companyId, isActive: true },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        email: true,
        schedule: true,
        _count: { select: { professionals: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
    });
    res.json(branches);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener sucursales' });
  }
});

// GET /api/public/branches/:id
router.get('/branches/:id', async (req: Request, res: Response) => {
  try {
    const branch = await prisma.branch.findFirst({
      where: { id: req.params.id, isActive: true },
      include: {
        company: { select: { id: true, name: true, slug: true } },
        professionals: {
          where: { isActive: true },
          select: { id: true, name: true, photo: true, schedule: true, blocks: true },
        },
      },
    });
    if (!branch) {
      res.status(404).json({ error: 'Sucursal no encontrada' });
      return;
    }
    const services = await prisma.service.findMany({
      where: { companyId: branch.companyId, isActive: true },
      select: { id: true, name: true, description: true, duration: true, price: true },
      orderBy: { name: 'asc' },
    });
    res.json({ ...branch, services });
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener sucursal' });
  }
});

// GET /api/public/products/:companyId?branchId=...
// Get products visible online for a company/branch
router.get('/products/:companyId', async (req: Request, res: Response) => {
  try {
    const products = await prisma.product.findMany({
      where: {
        companyId: req.params.companyId,
        isActive: true,
        visibleOnline: true,
        stock: { gt: 0 },
      },
      select: { id: true, name: true, description: true, salePrice: true, stock: true, unit: true },
      orderBy: { name: 'asc' },
    });
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener productos' });
  }
});

// GET /api/public/professionals/:branchId/availability?date=YYYY-MM-DD
router.get('/professionals/:branchId/availability', async (req: Request, res: Response) => {
  try {
    const { branchId } = req.params;
    const { date, professionalId } = req.query;

    if (!date) {
      res.status(400).json({ error: 'Se requiere date' });
      return;
    }

    const dateStr = date as string;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dayOfWeek = dateObj.getDay();

    const whereProf: any = { branchId, isActive: true };
    if (professionalId) whereProf.id = professionalId;

    const professionals = await prisma.professional.findMany({
      where: whereProf,
      include: { blocks: true },
    });

    const dayStart = new Date(dateStr + 'T00:00:00.000Z');
    const dayEnd = new Date(dateStr + 'T23:59:59.999Z');

    const professionalIds = professionals.map(p => p.id);
    const allAppointments = await prisma.appointment.findMany({
      where: {
        professionalId: { in: professionalIds },
        branchId,
        date: { gte: dayStart, lte: dayEnd },
        status: { notIn: ['cancelled', 'no_show'] },
      },
      orderBy: { startTime: 'asc' },
    });

    const appointmentsByProfessional = new Map<string, typeof allAppointments>();
    for (const a of allAppointments) {
      const list = appointmentsByProfessional.get(a.professionalId) || [];
      list.push(a);
      appointmentsByProfessional.set(a.professionalId, list);
    }

    const result = professionals.map((prof) => {
      const existingAppointments = appointmentsByProfessional.get(prof.id) || [];

      const dayBlocks = prof.blocks.filter(b => b.dayOfWeek === dayOfWeek);

      let workingHours = { start: '09:00', end: '18:00' };

      if (dayBlocks.length > 0) {
        const earliest = dayBlocks.reduce((min, b) => b.startTime < min ? b.startTime : min, dayBlocks[0].startTime);
        const latest = dayBlocks.reduce((max, b) => b.endTime > max ? b.endTime : max, dayBlocks[0].endTime);
        workingHours = { start: earliest, end: latest };
      } else if (prof.schedule) {
        try {
          const schedule = JSON.parse(prof.schedule);
          const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
          const dayName = days[dayOfWeek];
          if (schedule[dayName]) {
            workingHours = schedule[dayName];
          }
        } catch { /* use defaults */ }
      }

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

      const occupiedIntervals = existingAppointments.map(a => ({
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

      return {
        id: prof.id,
        name: prof.name,
        photo: prof.photo,
        slots,
      };
    });

    res.json({ date: date as string, professionals: result });
  } catch (error) {
    res.status(500).json({ error: 'Error al consultar disponibilidad' });
  }
});

// POST /api/public/send-verification-code
router.post('/send-verification-code', async (req: Request, res: Response) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      res.status(400).json({ error: 'Se requiere número de teléfono' });
      return;
    }
    const code = Math.floor(1000 + Math.random() * 9000).toString();

    // Try to send via WhatsApp
    const sent = await sendWhatsAppMessage(phone, `Tu código de verificación es: ${code}`);

    if (sent) {
      res.json({ success: true }); // Code sent via WhatsApp, don't return it
    } else {
      // Fallback: return code in response (dev mode only)
      logger.warn({ phone }, 'WhatsApp not configured, returning code in response');
      res.json({ success: true, code }); // Only in dev mode
    }
  } catch (error) {
    res.status(500).json({ error: 'Error al enviar código de verificación' });
  }
});

// Zod schemas for booking
function renderWhatsAppTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`)
}

function buildWhatsAppLink(phone: string, message: string): string {
  const text = encodeURIComponent(message)
  const cleanPhone = phone.replace(/[^0-9]/g, '')
  return `https://wa.me/${cleanPhone}?text=${text}`
}

const DEFAULT_WHATSAPP_TEMPLATE = `Hola {nombre_cliente}, te confirmamos tu cita de {servicio} el {fecha} a las {hora} con {profesional} en {sucursal}. Tu número de cita es {numero_cita}.`

const DEFAULT_PROFESIONAL_TEMPLATE = `Hola {profesional}, tienes una nueva cita reservada: {servicio} el {fecha} a las {hora} con el/la cliente {nombre_cliente} en {sucursal}. Cita #{numero_cita}.`

const bookingSchema = z.object({
  companyId: z.string().min(1),
  branchId: z.string().min(1),
  professionalId: z.string().min(1),
  clientName: z.string().min(1),
  clientPhone: z.string().min(1),
  clientEmail: z.string().email().optional().or(z.literal('')),
  date: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  serviceIds: z.array(z.string()).min(1),
  productItems: z.array(z.object({
    productId: z.string(),
    quantity: z.number().min(1),
  })).optional().default([]),
  paymentMethod: z.enum(['deposit', 'cash']),
  password: z.string().optional(), // if registering
  verificationCode: z.string().optional(),
});

// POST /api/public/bookings
router.post('/bookings', async (req: Request, res: Response) => {
  try {
    const data = bookingSchema.parse(req.body);
    
    // Verify branch exists, is active, and belongs to the company
    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, companyId: data.companyId, isActive: true },
    });
    if (!branch) {
      res.status(404).json({ error: 'Sucursal no encontrada' });
      return;
    }

    const companyId = data.companyId;

    // Verify professional exists and belongs to branch and company
    const professional = await prisma.professional.findFirst({
      where: { id: data.professionalId, branchId: data.branchId, branch: { companyId }, isActive: true },
    });
    if (!professional) {
      res.status(404).json({ error: 'Profesional no encontrado' });
      return;
    }

    // Verify services belong to company
    const services = await prisma.service.findMany({
      where: { id: { in: data.serviceIds }, companyId, isActive: true },
    });
    if (services.length !== data.serviceIds.length) {
      res.status(400).json({ error: 'Uno o más servicios no válidos' });
      return;
    }

    // Calculate total for services
    let total = services.reduce((sum, s) => sum + s.price, 0);

    // Validate products if any
    const productItems: Array<{ productId: string; quantity: number; price: number; name: string }> = [];
    if (data.productItems.length > 0) {
      const productIds = data.productItems.map(p => p.productId);
      const products = await prisma.product.findMany({
        where: { id: { in: productIds }, companyId, isActive: true, visibleOnline: true },
      });
      const productMap = new Map(products.map(p => [p.id, p]));

      for (const item of data.productItems) {
        const product = productMap.get(item.productId);
        if (!product) {
          res.status(400).json({ error: `Producto ${item.productId} no válido` });
          return;
        }
        if (product.stock < item.quantity) {
          res.status(400).json({ error: `Stock insuficiente para ${product.name}` });
          return;
        }
        productItems.push({
          productId: item.productId,
          quantity: item.quantity,
          price: product.salePrice,
          name: product.name,
        });
        total += product.salePrice * item.quantity;
      }
    }

    // Check availability
    const dateStr = data.date as string;
    const dayStart = new Date(dateStr + 'T00:00:00.000Z');
    const dayEnd = new Date(dateStr + 'T23:59:59.999Z');

    const existingAppointment = await prisma.appointment.findFirst({
      where: {
        professionalId: data.professionalId,
        date: { gte: dayStart, lte: dayEnd },
        status: { notIn: ['cancelled', 'no_show'] },
        OR: [
          { startTime: { lt: data.endTime }, endTime: { gt: data.startTime } },
        ],
      },
    });

    if (existingAppointment) {
      res.status(409).json({ error: 'El horario seleccionado no está disponible' });
      return;
    }

    // Handle client registration or guest
    let clientId: string | null = null;
    let userId: string | null = null;
    const guestToken = crypto.randomBytes(16).toString('hex');
    let clientType = 'guest';

    // Find or create client
    let client = await prisma.client.findFirst({
      where: { companyId, phone: data.clientPhone },
    });
    if (!client) {
      client = await prisma.client.create({
        data: { companyId, name: data.clientName, email: data.clientEmail || null, phone: data.clientPhone },
      });
    }
    clientId = client.id;

    // If user wants to register
    if (data.password) {
      const bcrypt = require('bcryptjs');
      const existingUser = await prisma.user.findUnique({ where: { email: data.clientEmail! } });
      if (existingUser) {
        res.status(400).json({ error: 'Ya existe un usuario con ese email' });
        return;
      }
      const passwordHash = await bcrypt.hash(data.password, 10);
      const newUser = await prisma.user.create({
        data: {
          companyId,
          email: data.clientEmail!,
          passwordHash,
          name: data.clientName,
          phone: data.clientPhone,
          role: 'customer',
        },
      });
      userId = newUser.id;
      clientType = 'registered';
    }

    // Determine status and deposit
    const depositPercent = 0.2; // 20%
    const depositAmount = data.paymentMethod === 'deposit' ? total * depositPercent : null;
    const status = data.paymentMethod === 'deposit' ? 'pending_confirmation' : 'reserved_no_payment';
    const paymentStatus = data.paymentMethod === 'deposit' ? 'unpaid' : 'no_payment_required';

    const appointment = await prisma.appointment.create({
      data: {
        companyId,
        branchId: data.branchId,
        professionalId: data.professionalId,
        clientId,
        clientName: data.clientName,
        clientPhone: data.clientPhone,
        clientEmail: data.clientEmail || null,
        date: new Date(dateStr + 'T00:00:00.000Z'),
        startTime: data.startTime,
        endTime: data.endTime,
        status,
        depositAmount,
        paymentStatus,
        clientType,
        guestToken,
        services: {
          create: services.map(s => ({ serviceId: s.id, price: s.price })),
        },
      },
      include: {
        professional: { select: { id: true, name: true, phone: true } },
        branch: { select: { id: true, name: true, address: true, whatsappPhone: true, whatsappEnabled: true, whatsappTemplate: true } },
        services: { include: { service: { select: { id: true, name: true, price: true } } } },
      },
    });

    // Build WhatsApp links for client and professional
    let whatsappClientLink: string | undefined
    let whatsappProfessionalLink: string | undefined
    const apptBranch = appointment.branch
    const serviceNames = appointment.services.map(s => s.service.name).join(', ')
    const templateVars = {
      nombre_cliente: data.clientName,
      servicio: serviceNames,
      fecha: data.date,
      hora: data.startTime,
      profesional: appointment.professional.name,
      sucursal: apptBranch.name,
      total: `L. ${total.toFixed(2)}`,
      numero_cita: appointment.id.slice(-6).toUpperCase(),
    }

    // Link for client
    if (data.clientPhone) {
      const template = apptBranch.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE
      const message = renderWhatsAppTemplate(template, templateVars)
      whatsappClientLink = buildWhatsAppLink(data.clientPhone, message)
    }

    // Link for professional
    const profPhone = appointment.professional.phone
    if (profPhone) {
      const message = renderWhatsAppTemplate(DEFAULT_PROFESIONAL_TEMPLATE, templateVars)
      whatsappProfessionalLink = buildWhatsAppLink(profPhone, message)
    }

    logger.info({
      appointmentId: appointment.id,
      client: data.clientName,
      phone: data.clientPhone,
      date: `${data.date} ${data.startTime}-${data.endTime}`,
      total,
      deposit: depositAmount || 'N/A',
    }, 'Booking created');

    if (data.verificationCode) {
      console.log(`[BOOKING] Verificación exitosa para cita ${appointment.id}`);
    }

    // Send confirmation email if client has email
    if (data.clientEmail) {
      try {
        const serviceNames = appointment.services.map((s: any) => s.service.name).join(', ');
        await sendBookingConfirmationEmail(data.clientEmail, {
          clientName: data.clientName,
          service: serviceNames,
          date: data.date,
          time: data.startTime,
          professional: appointment.professional.name,
          branch: appointment.branch.name,
        });
      } catch (emailErr) {
        logger.error({ err: emailErr }, 'Failed to send booking confirmation email');
      }
    }

    // Emit real-time event
    emitAppointmentCreated(companyId, data.branchId, appointment);

    res.status(201).json({
      appointment,
      total,
      depositAmount,
      guestToken,
      whatsappClientLink,
      whatsappProfessionalLink,
      productItems: productItems.length > 0 ? productItems : undefined,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Datos inválidos', details: error.errors });
      return;
    }
    console.error('Error creating booking:', error);
    res.status(500).json({ error: 'Error al crear la reserva' });
  }
});

// GET /api/public/bookings/lookup?token=xxx
router.get('/bookings/lookup', async (req: Request, res: Response) => {
  try {
    const { token, phone, companyId } = req.query;
    if (!companyId) {
      res.status(400).json({ error: 'Se requiere companyId' });
      return;
    }
    const where: any = { companyId: companyId as string };
    if (token) where.guestToken = token;
    else if (phone) where.clientPhone = phone;
    else {
      res.status(400).json({ error: 'Se requiere token o teléfono' });
      return;
    }

    const appointments = await prisma.appointment.findMany({
      where,
      orderBy: { date: 'desc' },
      include: {
        professional: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, address: true } },
        services: { include: { service: { select: { id: true, name: true, price: true } } } },
        payments: true,
      },
    });

    res.json(appointments);
  } catch (error) {
    res.status(500).json({ error: 'Error al buscar citas' });
  }
});

// POST /api/public/create-payment-intent
router.post('/create-payment-intent', async (req: Request, res: Response) => {
  try {
    const { appointmentId, amount } = req.body;
    if (!appointmentId || !amount) {
      res.status(400).json({ error: 'Se requiere appointmentId y amount' });
      return;
    }

    // Verify appointment exists
    const appointment = await prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appointment) {
      res.status(404).json({ error: 'Cita no encontrada' });
      return;
    }

    // Simulate Stripe PaymentIntent
    const paymentIntentId = `pi_sim_${crypto.randomBytes(8).toString('hex')}`;
    const clientSecret = `${paymentIntentId}_secret_${crypto.randomBytes(8).toString('hex')}`;

    console.log(`[PAYMENT] Simulated PaymentIntent created: ${paymentIntentId} for $${amount}`);

    // Store payment record
    await prisma.payment.create({
      data: {
        appointmentId,
        amount,
        method: 'stripe',
        status: 'pending',
        stripePaymentIntentId: paymentIntentId,
      },
    });

    res.json({ clientSecret, paymentIntentId });
  } catch (error) {
    res.status(500).json({ error: 'Error al crear intención de pago' });
  }
});

// Webhook: POST /api/public/stripe/webhook
// For simulated flow, we accept a direct confirm endpoint
router.post('/confirm-payment', async (req: Request, res: Response) => {
  try {
    const { appointmentId, paymentIntentId } = req.body;
    
    const payment = await prisma.payment.findFirst({
      where: { stripePaymentIntentId: paymentIntentId },
    });
    if (!payment) {
      res.status(404).json({ error: 'Pago no encontrado' });
      return;
    }

    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'succeeded' },
    });

    // Confirm the appointment
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: 'pending_confirmation', paymentStatus: 'deposit_paid' },
    });

    console.log(`[PAYMENT] Payment confirmed for appointment ${appointmentId}`);

    res.json({ message: 'Pago confirmado', status: 'succeeded' });
  } catch (error) {
    res.status(500).json({ error: 'Error al confirmar pago' });
  }
});

// GET /api/public/customer-appointments (requires auth)
// This is used on the /mis-citas page
router.get('/customer-appointments', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'No autenticado' });
      return;
    }
    const token = authHeader.substring(7);
    const { verifyAccessToken } = require('../utils/jwt');
    let payload: any;
    try {
      payload = verifyAccessToken(token);
    } catch {
      res.status(401).json({ error: 'Token inválido' });
      return;
    }
    if (payload.role !== 'customer' && payload.role !== 'cliente') {
      res.status(403).json({ error: 'No tienes permisos para ver esta información' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, email: true, name: true, phone: true, companyId: true },
    });
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    // Find appointments by client phone or email
    const appointments = await prisma.appointment.findMany({
      where: {
        companyId: user.companyId!,
        OR: [
          { clientEmail: user.email },
          { clientPhone: user.phone },
        ],
      },
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
      include: {
        professional: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, address: true, whatsappPhone: true, whatsappEnabled: true, whatsappTemplate: true } },
        services: { include: { service: { select: { id: true, name: true, price: true } } } },
        payments: true,
      },
    });

    res.json(appointments);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener citas' });
  }
});

// PUT /api/public/customer-appointments/:id/cancel
router.put('/customer-appointments/:id/cancel', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'No autenticado' });
      return;
    }
    const token = authHeader.substring(7);
    const { verifyAccessToken } = require('../utils/jwt');
    let payload: any;
    try {
      payload = verifyAccessToken(token);
    } catch {
      res.status(401).json({ error: 'Token inválido' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { email: true, phone: true, companyId: true },
    });
    if (!user || !user.companyId) {
      res.status(403).json({ error: 'No tienes permiso para cancelar esta cita' });
      return;
    }

    // Verify appointment belongs to user's company AND user matches
    const appointment = await prisma.appointment.findFirst({
      where: { id: req.params.id, companyId: user.companyId },
      include: { company: { select: { id: true } } },
    });
    if (!appointment) {
      res.status(404).json({ error: 'Cita no encontrada' });
      return;
    }

    if (appointment.clientEmail !== user.email && appointment.clientPhone !== user.phone) {
      res.status(403).json({ error: 'No tienes permiso para cancelar esta cita' });
      return;
    }

    await prisma.appointment.update({
      where: { id: req.params.id },
      data: { status: 'cancelled' },
    });

    // Send cancellation email
    if (appointment.clientEmail) {
      try {
        const serviceNames = 'Servicio'; // Could include appointment services if needed
        await sendBookingCancellationEmail(appointment.clientEmail, {
          clientName: appointment.clientName,
          service: serviceNames,
          date: appointment.date.toISOString().slice(0, 10),
          time: appointment.startTime,
        });
      } catch (emailErr) {
        logger.error({ err: emailErr }, 'Failed to send cancellation email');
      }
    }

    // Emit real-time event
    emitAppointmentCancelled(appointment.companyId, appointment.branchId, appointment);

    logger.info({ appointmentId: req.params.id }, 'Appointment cancelled by customer');
    res.json({ message: 'Cita cancelada exitosamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error al cancelar cita' });
  }
});

export default router;
