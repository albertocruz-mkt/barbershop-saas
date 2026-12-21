import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../utils/prisma'
import { validate } from '../middleware/validate'
import { auth, requiresRole } from '../middleware/auth'
import QRCode from 'qrcode'
import PDFDocument from 'pdfkit'
import ExcelJS from 'exceljs'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'

const router = Router()

const OUTPUT_DIR = path.join(process.cwd(), 'invoices')
if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true })

function formatInvoiceNumber(correlative: number): string {
  return `001-001-01-${String(correlative).padStart(8, '0')}`
}

function getClientIp(req: Request): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'unknown'
}

function generateCorrelativeToken(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase()
}

// ─── Company Settings ───

const settingsSchema = z.object({
  businessName: z.string().min(1),
  rtn: z.string().min(1),
  commercialName: z.string().optional(),
  fiscalAddress: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().email(),
})

router.get('/settings', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const settings = await prisma.companySettings.findUnique({
      where: { companyId: req.companyId! },
    })
    res.json(settings || {})
  } catch {
    res.status(500).json({ error: 'Error al obtener configuración fiscal' })
  }
})

router.put('/settings', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(settingsSchema), async (req: Request, res: Response) => {
  try {
    const settings = await prisma.companySettings.upsert({
      where: { companyId: req.companyId! },
      update: req.body,
      create: { companyId: req.companyId!, ...req.body },
    })
    res.json(settings)
  } catch {
    res.status(500).json({ error: 'Error al guardar configuración fiscal' })
  }
})

// ─── CAI Config ───

const caiSchema = z.object({
  caiCode: z.string().min(1),
  rangeStart: z.number().int().min(1),
  rangeEnd: z.number().int().min(1),
  expirationDate: z.string().min(1),
})

router.get('/cai', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const configs = await prisma.cAIConfig.findMany({
      where: { companyId: req.companyId! },
      orderBy: { createdAt: 'desc' },
    })
    res.json(configs)
  } catch {
    res.status(500).json({ error: 'Error al listar CAIs' })
  }
})

router.post('/cai', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(caiSchema), async (req: Request, res: Response) => {
  try {
    const { isTrialActive } = require('../utils/trial')
    if (await isTrialActive(req.user!.id)) {
      res.status(403).json({ error: 'Los usuarios en modo trial no pueden configurar CAI' })
      return
    }
    const { rangeStart, rangeEnd, expirationDate } = req.body
    if (rangeStart >= rangeEnd) {
      res.status(400).json({ error: 'El rango inicial debe ser menor al final' })
      return
    }
    const overlapping = await prisma.cAIConfig.findFirst({
      where: {
        companyId: req.companyId!,
        OR: [
          { rangeStart: { lte: rangeEnd }, rangeEnd: { gte: rangeStart } },
        ],
      },
    })
    if (overlapping) {
      res.status(400).json({ error: 'El rango se superpone con otro CAI existente' })
      return
    }
    const config = await prisma.cAIConfig.create({
      data: {
        companyId: req.companyId!,
        caiCode: req.body.caiCode,
        rangeStart,
        rangeEnd,
        expirationDate: new Date(expirationDate),
        currentCorrelative: rangeStart - 1,
        isActive: false,
      },
    })
    res.status(201).json(config)
  } catch {
    res.status(500).json({ error: 'Error al crear CAI' })
  }
})

router.put('/cai/:id/activate', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id)
    const cai = await prisma.cAIConfig.findFirst({
      where: { id, companyId: req.companyId! },
    })
    if (!cai) {
      res.status(404).json({ error: 'CAI no encontrado' })
      return
    }
    if (new Date(cai.expirationDate) < new Date()) {
      res.status(400).json({ error: 'El CAI está vencido y no puede activarse' })
      return
    }
    await prisma.$transaction([
      prisma.cAIConfig.updateMany({
        where: { companyId: req.companyId! },
        data: { isActive: false },
      }),
      prisma.cAIConfig.update({
        where: { id },
        data: { isActive: true },
      }),
    ])
    const updated = await prisma.cAIConfig.findUnique({ where: { id } })
    res.json(updated)
  } catch {
    res.status(500).json({ error: 'Error al activar CAI' })
  }
})

// ─── Invoice Generation ───

const invoiceSchema = z.object({
  saleId: z.string().min(1),
  customerName: z.string().min(1),
  customerRtn: z.string().optional(),
})

router.post('/invoices', auth, requiresRole('super_admin', 'admin', 'profesional'), validate(invoiceSchema), async (req: Request, res: Response) => {
  try {
    const { isTrialActive } = require('../utils/trial')
    if (await isTrialActive(req.user!.id)) {
      res.status(403).json({ error: 'Los usuarios en modo trial no pueden crear facturas con CAI' })
      return
    }
    const { saleId, customerName, customerRtn } = req.body

    const existingInvoice = await prisma.invoice.findFirst({
      where: { saleId, companyId: req.companyId! },
    })
    if (existingInvoice) {
      res.status(400).json({ error: 'Esta venta ya tiene una factura asociada' })
      return
    }

    const sale = await prisma.sale.findFirst({
      where: { id: saleId, companyId: req.companyId! },
      include: {
        itemsDetail: {
          include: {
            product: { select: { id: true, name: true, salePrice: true } },
            service: { select: { id: true, name: true, price: true } },
          },
        },
        client: true,
      },
    })
    if (!sale) {
      res.status(404).json({ error: 'Venta no encontrada' })
      return
    }

    const activeCAI = await prisma.cAIConfig.findFirst({
      where: { companyId: req.companyId!, isActive: true },
    })
    if (!activeCAI) {
      res.status(400).json({ error: 'No hay un CAI activo. Configure uno en Configuración Fiscal' })
      return
    }
    if (new Date(activeCAI.expirationDate) < new Date()) {
      res.status(400).json({ error: 'El CAI activo está vencido' })
      return
    }

    if (activeCAI.currentCorrelative >= activeCAI.rangeEnd) {
      res.status(400).json({ error: 'El CAI activo ha agotado su rango de facturación' })
      return
    }

    if (!customerRtn && sale.total > 100) {
      // Warning but allow per SAR: se muestra advertencia, se permite emitir
    }

    const settings = await prisma.companySettings.findUnique({
      where: { companyId: req.companyId! },
    })

    const result = await prisma.$transaction(async (tx) => {
      const cai = await tx.cAIConfig.findUnique({
        where: { id: activeCAI.id },
      })
      if (!cai || cai.currentCorrelative >= cai.rangeEnd) {
        throw new Error('CAI sin correlativos disponibles')
      }

      const nextCorrelative = cai.currentCorrelative + 1

      await tx.cAIConfig.update({
        where: { id: cai.id },
        data: { currentCorrelative: nextCorrelative },
      })

      const invoiceNumber = formatInvoiceNumber(nextCorrelative)

      let subtotalExempt = 0
      let subtotalTaxable15 = 0
      let subtotalTaxable18 = 0

      for (const item of sale.itemsDetail) {
        const isService = !!item.serviceId
        if (isService) {
          subtotalTaxable15 += item.total
        } else {
          subtotalTaxable18 += item.total
        }
      }

      const isv15 = parseFloat((subtotalTaxable15 * 0.15).toFixed(2))
      const isv18 = parseFloat((subtotalTaxable18 * 0.18).toFixed(2))
      const total = parseFloat((sale.total).toFixed(2))

      const invoice = await tx.invoice.create({
        data: {
          companyId: req.companyId!,
          saleId,
          invoiceNumber,
          correlative: nextCorrelative,
          caiCode: cai.caiCode,
          customerName,
          customerRtn: customerRtn || null,
          subtotalExempt,
          subtotalTaxable15,
          subtotalTaxable18,
          isv15,
          isv18,
          total,
            items: {
              create: sale.itemsDetail.map((item) => {
                const desc = item.product?.name || item.service?.name || 'Producto/Servicio'
                const isService = !!item.serviceId
                const taxRate = isService ? 15 : 18
                const lineTotal = item.unitPrice * item.quantity
                const taxAmount = parseFloat((lineTotal * taxRate / 100).toFixed(2))
                return {
                  description: desc,
                  quantity: Math.floor(item.quantity),
                  unitPrice: item.unitPrice,
                  taxRate,
                  subtotal: lineTotal,
                  taxAmount,
                  total: lineTotal + taxAmount,
                }
              }),
            },
        },
        include: { items: true },
      })

      await tx.invoiceAuditLog.create({
        data: {
          companyId: req.companyId!,
          invoiceId: invoice.id,
          action: 'created',
          userId: req.user!.id,
          userName: req.user!.email,
          ipAddress: getClientIp(req),
          details: `Factura ${invoiceNumber} creada para venta ${saleId}`,
        },
      })

      return invoice
    })

    try {
      const pdfPath = await generateInvoicePDF(result.id)
      await prisma.invoice.update({
        where: { id: result.id },
        data: { pdfPath },
      })
      result.pdfPath = pdfPath
    } catch (pdfErr) {
      console.error('PDF generation error:', pdfErr)
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id: result.id },
      include: { items: true },
    })

    res.status(201).json(invoice)
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error al crear factura' })
  }
})

async function generateInvoicePDF(invoiceId: number): Promise<string> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      items: true,
      company: {
        include: {
          fiscalSettings: true,
          caiConfigs: { where: { isActive: true }, take: 1 },
        },
      },
      sale: { include: { branch: true } },
    },
  })
  if (!invoice || !invoice.company.fiscalSettings) throw new Error('Datos fiscales incompletos')

  const settings = invoice.company.fiscalSettings
  const cai = invoice.company.caiConfigs[0]
  const fileName = `factura-${invoice.invoiceNumber.replace(/-/g, '')}.pdf`
  const filePath = path.join(OUTPUT_DIR, fileName)

  const qrData = [
    `RTN:${settings.rtn}`,
    `Factura:${invoice.invoiceNumber}`,
    `CAI:${invoice.caiCode}`,
    `Total:${invoice.total}`,
    `Fecha:${invoice.issueDate.toISOString().split('T')[0]}`,
  ].join('|')

  const qrBuffer = await QRCode.toBuffer(qrData, { width: 120, margin: 2 })

  const doc = new PDFDocument({ size: 'LETTER', margin: 40 })
  const stream = fs.createWriteStream(filePath)
  doc.pipe(stream)

  const pageWidth = doc.page.width - 80

  doc.fontSize(16).font('Helvetica-Bold').text('FACTURA', { align: 'center' })
  doc.moveDown(0.3)

  doc.fontSize(10).font('Helvetica-Bold').text(invoice.company.fiscalSettings?.businessName || invoice.company.name, { align: 'center' })
  doc.fontSize(8).font('Helvetica')
  doc.text(`RTN: ${settings.rtn}`, { align: 'center' })
  if (settings.commercialName) doc.text(`Nombre Comercial: ${settings.commercialName}`, { align: 'center' })
  doc.text(settings.fiscalAddress, { align: 'center' })
  doc.text(`Tel: ${settings.phone} | Email: ${settings.email}`, { align: 'center' })
  doc.moveDown(0.5)

  doc.fontSize(7).font('Helvetica')
  doc.text(`CAI: ${invoice.caiCode}`, { align: 'center' })
  doc.text(`Rango Autorizado: ${String(cai?.rangeStart || '').padStart(8, '0')} al ${String(cai?.rangeEnd || '').padStart(8, '0')}`, { align: 'center' })
  doc.text(`Fecha Límite Emisión: ${cai?.expirationDate ? new Date(cai.expirationDate).toLocaleDateString('es-HN') : ''}`, { align: 'center' })
  doc.moveDown(0.5)

  doc.moveTo(40, doc.y).lineTo(pageWidth + 40, doc.y).stroke()
  doc.moveDown(0.3)

  doc.fontSize(9).font('Helvetica-Bold').text(`No. Factura: ${invoice.invoiceNumber}`, { continued: true })
  doc.text(`  Fecha: ${invoice.issueDate.toLocaleDateString('es-HN')}`, { align: 'right' })
  doc.moveDown(0.3)

  doc.fontSize(9).font('Helvetica')
  doc.text(`Cliente: ${invoice.customerName}`)
  doc.text(`RTN: ${invoice.customerRtn || 'N/A'}`)

  if (invoice.sale.branch) {
    doc.text(`Sucursal: ${invoice.sale.branch.name}`)
  }
  doc.moveDown(0.3)

  doc.moveTo(40, doc.y).lineTo(pageWidth + 40, doc.y).stroke()
  doc.moveDown(0.2)

  const tableTop = doc.y
  const col1 = 40
  const col2 = 200
  const col3 = 300
  const col4 = 360
  const col5 = 440
  const col6 = pageWidth + 40

  doc.fontSize(8).font('Helvetica-Bold')
  doc.text('Cant.', col1, tableTop, { width: 50 })
  doc.text('Descripción', col2, tableTop, { width: 100 })
  doc.text('P. Unit.', col3, tableTop, { width: 60, align: 'right' })
  doc.text('ISV %', col4, tableTop, { width: 40, align: 'right' })
  doc.text('Subtotal', col5, tableTop, { width: 70, align: 'right' })

  doc.moveDown(0.3)
  doc.moveTo(40, doc.y).lineTo(pageWidth + 40, doc.y).stroke()
  doc.moveDown(0.2)

  doc.fontSize(8).font('Helvetica')
  for (const item of invoice.items || []) {
    if (doc.y > 680) {
      doc.addPage()
    }
    const y = doc.y
    doc.text(String(item.quantity), col1, y, { width: 50 })
    doc.text(item.description.substring(0, 40), col2, y, { width: 100 })
    doc.text(`L ${item.unitPrice.toFixed(2)}`, col3, y, { width: 60, align: 'right' })
    doc.text(`${item.taxRate}%`, col4, y, { width: 40, align: 'right' })
    doc.text(`L ${item.subtotal.toFixed(2)}`, col5, y, { width: 70, align: 'right' })
    doc.moveDown(0.4)
  }

  doc.moveDown(0.5)
  doc.moveTo(40, doc.y).lineTo(pageWidth + 40, doc.y).stroke()
  doc.moveDown(0.3)

  doc.fontSize(9).font('Helvetica')
  const summaryX = 300
  const summaryW = pageWidth - 260
  const lines = [
    { label: 'Subtotal Exento (0%):', value: `L ${invoice.subtotalExempt.toFixed(2)}` },
    { label: 'Subtotal Gravado (15%):', value: `L ${invoice.subtotalTaxable15.toFixed(2)}` },
    { label: 'Subtotal Gravado (18%):', value: `L ${invoice.subtotalTaxable18.toFixed(2)}` },
    { label: 'ISV 15%:', value: `L ${invoice.isv15.toFixed(2)}` },
    { label: 'ISV 18%:', value: `L ${invoice.isv18.toFixed(2)}` },
  ]
  for (const line of lines) {
    doc.text(line.label, summaryX, doc.y, { continued: true, width: 120 })
    doc.text(line.value, { align: 'right', width: summaryW })
    doc.moveDown(0.2)
  }

  doc.moveTo(summaryX, doc.y).lineTo(pageWidth + 40, doc.y).stroke()
  doc.moveDown(0.2)
  doc.fontSize(11).font('Helvetica-Bold')
  doc.text('TOTAL:', summaryX, doc.y, { continued: true, width: 120 })
  doc.text(`L ${invoice.total.toFixed(2)}`, { align: 'right', width: summaryW })

  doc.moveDown(2)
  const qrY = doc.y
  doc.image(qrBuffer, pageWidth - 80, qrY - 50, { width: 70, height: 70 })

  doc.fontSize(6).font('Helvetica').text('Este documento es una factura electrónica válida ante el SAR de Honduras', 40, doc.page.height - 40, { align: 'center' })

  doc.end()

  return new Promise((resolve, reject) => {
    stream.on('finish', () => resolve(`/invoices/${fileName}`))
    stream.on('error', reject)
  })
}

// ─── List Invoices ───

router.get('/invoices', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, search, status } = req.query
    const where: Record<string, unknown> = { companyId: req.companyId! }

    if (startDate && endDate) {
      where.issueDate = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      }
    }
    if (status) where.status = status as string
    if (search) {
      const s = search as string
      where.OR = [
        { invoiceNumber: { contains: s } },
        { customerName: { contains: s } },
        { customerRtn: { contains: s } },
      ]
    }

    const invoices = await prisma.invoice.findMany({
      where: where as any,
      orderBy: { issueDate: 'desc' },
      take: 200,
      include: {
        items: true,
        sale: { select: { id: true, total: true, paymentMethod: true, createdAt: true } },
      },
    })
    res.json(invoices)
  } catch {
    res.status(500).json({ error: 'Error al listar facturas' })
  }
})

router.get('/invoices/:id', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id)
    const invoice = await prisma.invoice.findFirst({
      where: { id, companyId: req.companyId! },
      include: {
        items: true,
        sale: {
          include: {
            branch: true,
            client: true,
            user: true,
            itemsDetail: {
              include: { product: true, service: true },
            },
          },
        },
        creditNote: { include: { items: true } },
      },
    })
    if (!invoice) {
      res.status(404).json({ error: 'Factura no encontrada' })
      return
    }
    res.json(invoice)
  } catch {
    res.status(500).json({ error: 'Error al obtener factura' })
  }
})

// ─── Cancel Invoice (within 5 business days) ───

router.post('/invoices/:id/cancel', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id)
    const { reason } = req.body

    const invoice = await prisma.invoice.findFirst({
      where: { id, companyId: req.companyId! },
    })
    if (!invoice) {
      res.status(404).json({ error: 'Factura no encontrada' })
      return
    }
    if (invoice.status !== 'active') {
      res.status(400).json({ error: 'La factura ya fue anulada o tiene nota de crédito' })
      return
    }

    const daysDiff = Math.floor((Date.now() - invoice.issueDate.getTime()) / (1000 * 60 * 60 * 24))
    if (daysDiff > 5) {
      res.status(400).json({ error: 'Solo se pueden anular facturas dentro de los primeros 5 días hábiles' })
      return
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id },
        data: {
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelReason: reason || 'Anulación voluntaria',
        },
      })

      await tx.invoiceAuditLog.create({
        data: {
          companyId: req.companyId!,
          invoiceId: id,
          action: 'cancelled',
          userId: req.user!.id,
          userName: req.user!.email,
          ipAddress: getClientIp(req),
          details: `Factura ${invoice.invoiceNumber} anulada: ${reason || 'Anulación voluntaria'}`,
        },
      })

      return { success: true }
    })

    res.json(result)
  } catch {
    res.status(500).json({ error: 'Error al anular factura' })
  }
})

// ─── Libro de Ventas (Excel Export) ───

router.get('/sales-book', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query
    const where: Record<string, unknown> = { companyId: req.companyId!, status: 'active' }

    if (startDate && endDate) {
      where.issueDate = {
        gte: new Date(startDate as string),
        lte: new Date(endDate as string),
      }
    }

    const invoices = await prisma.invoice.findMany({
      where: where as any,
      orderBy: { issueDate: 'asc' },
      include: { items: true },
    })

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Libro de Ventas')

    sheet.columns = [
      { header: 'No. Factura', key: 'invoiceNumber', width: 20 },
      { header: 'Fecha', key: 'issueDate', width: 14 },
      { header: 'RTN Cliente', key: 'customerRtn', width: 18 },
      { header: 'Cliente', key: 'customerName', width: 30 },
      { header: 'CAI', key: 'caiCode', width: 30 },
      { header: 'Correlativo', key: 'correlative', width: 12 },
      { header: 'Exento (L)', key: 'subtotalExempt', width: 14 },
      { header: 'Gravado 15% (L)', key: 'subtotalTaxable15', width: 16 },
      { header: 'Gravado 18% (L)', key: 'subtotalTaxable18', width: 16 },
      { header: 'ISV 15% (L)', key: 'isv15', width: 14 },
      { header: 'ISV 18% (L)', key: 'isv18', width: 14 },
      { header: 'Total (L)', key: 'total', width: 14 },
      { header: 'Estado', key: 'status', width: 12 },
    ]

    for (const inv of invoices) {
      sheet.addRow({
        invoiceNumber: inv.invoiceNumber,
        issueDate: inv.issueDate.toLocaleDateString('es-HN'),
        customerRtn: inv.customerRtn || 'N/A',
        customerName: inv.customerName,
        caiCode: inv.caiCode,
        correlative: inv.correlative,
        subtotalExempt: inv.subtotalExempt.toFixed(2),
        subtotalTaxable15: inv.subtotalTaxable15.toFixed(2),
        subtotalTaxable18: inv.subtotalTaxable18.toFixed(2),
        isv15: inv.isv15.toFixed(2),
        isv18: inv.isv18.toFixed(2),
        total: inv.total.toFixed(2),
        status: inv.status === 'active' ? 'Vigente' : 'Anulada',
      })
    }

    const headerRow = sheet.getRow(1)
    headerRow.font = { bold: true }
    headerRow.alignment = { horizontal: 'center' }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename=libro-ventas-${startDate || 'todo'}-${endDate || 'todo'}.xlsx`)

    await workbook.xlsx.write(res)
    res.end()
  } catch {
    res.status(500).json({ error: 'Error al generar libro de ventas' })
  }
})

// ─── Audit Log ───

router.get('/audit-log', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const logs = await prisma.invoiceAuditLog.findMany({
      where: { companyId: req.companyId! },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    res.json(logs)
  } catch {
    res.status(500).json({ error: 'Error al obtener log de auditoría' })
  }
})

// ─── Check if sale has invoice ───

router.get('/sale-invoice/:saleId', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const invoice = await prisma.invoice.findFirst({
      where: { saleId: req.params.saleId, companyId: req.companyId! },
    })
    res.json({ hasInvoice: !!invoice, invoice })
  } catch {
    res.status(500).json({ error: 'Error al verificar factura' })
  }
})

// ─── Available correlatives info ───

router.get('/correlative-info', auth, requiresRole('super_admin', 'admin', 'profesional'), async (req: Request, res: Response) => {
  try {
    const activeCAI = await prisma.cAIConfig.findFirst({
      where: { companyId: req.companyId!, isActive: true },
    })
    if (!activeCAI) {
      res.json({ hasActiveCAI: false })
      return
    }
    res.json({
      hasActiveCAI: true,
      currentCorrelative: activeCAI.currentCorrelative,
      rangeStart: activeCAI.rangeStart,
      rangeEnd: activeCAI.rangeEnd,
      available: activeCAI.rangeEnd - activeCAI.currentCorrelative,
      expirationDate: activeCAI.expirationDate,
      caiCode: activeCAI.caiCode,
    })
  } catch {
    res.status(500).json({ error: 'Error al obtener información de correlativos' })
  }
})

export default router
