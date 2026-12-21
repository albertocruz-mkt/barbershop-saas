import logger from './logger';

const WHATSAPP_API_TOKEN = process.env.WHATSAPP_API_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
}

function cleanPhone(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

function buildWaMeLink(phone: string, message: string): string {
  const text = encodeURIComponent(message);
  const clean = cleanPhone(phone);
  return `https://wa.me/${clean}?text=${text}`;
}

export async function sendWhatsAppMessage(
  to: string,
  message: string
): Promise<boolean> {
  if (!WHATSAPP_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    logger.debug('WhatsApp API not configured, skipping message');
    return false;
  }

  try {
    const cleanTo = cleanPhone(to);
    const response = await fetch(
      `${WHATSAPP_API_URL}/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${WHATSAPP_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanTo,
          type: 'text',
          text: { body: message },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      logger.error({ status: response.status, error, to: cleanTo }, 'WhatsApp API error');
      return false;
    }

    const data = await response.json() as any;
    logger.info({ to: cleanTo, messageId: data.messages?.[0]?.id }, 'WhatsApp message sent');
    return true;
  } catch (error) {
    logger.error({ err: error, to }, 'Failed to send WhatsApp message');
    return false;
  }
}

export async function sendBookingConfirmationWhatsApp(
  phone: string,
  data: {
    clientName: string;
    service: string;
    date: string;
    time: string;
    professional: string;
    branch: string;
    appointmentId: string;
  },
  template?: string
): Promise<boolean> {
  const defaultTemplate = 'Hola {nombre_cliente}, te confirmamos tu cita de {servicio} el {fecha} a las {hora} con {profesional} en {sucursal}. Tu número de cita es {numero_cita}.';
  const message = renderTemplate(template || defaultTemplate, {
    nombre_cliente: data.clientName,
    servicio: data.service,
    fecha: data.date,
    hora: data.time,
    profesional: data.professional,
    sucursal: data.branch,
    numero_cita: data.appointmentId,
  });

  return sendWhatsAppMessage(phone, message);
}

export async function sendBookingCancellationWhatsApp(
  phone: string,
  data: {
    clientName: string;
    service: string;
    date: string;
    time: string;
  }
): Promise<boolean> {
  const message = `Hola ${data.clientName}, tu cita de ${data.service} el ${data.date} a las ${data.time} ha sido cancelada. Si necesitas reagendar, contáctanos.`;
  return sendWhatsAppMessage(phone, message);
}

export { buildWaMeLink, renderTemplate, cleanPhone };
