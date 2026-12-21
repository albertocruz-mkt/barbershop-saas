export interface User {
  id: string
  companyId: string
  email: string
  name: string
  phone?: string
  photo?: string
  role: 'super_admin' | 'admin' | 'profesional' | 'receptionist' | 'customer'
  isActive: boolean
  trialEnabled?: boolean
  trialEndsAt?: string
  branchAssignments?: UserBranch[]
}

export interface UserBranch {
  id: string
  userId: string
  branchId: string
}

export interface Company {
  id: string
  name: string
  slug: string
  email?: string
  phone?: string
  address?: string
  logo?: string
  isActive: boolean
  modules?: CompanyModule[]
}

export interface CompanyModule {
  id: string
  companyId: string
  moduleKey: string
  enabled: boolean
}

export interface Branch {
  id: string
  companyId: string
  name: string
  address?: string
  phone?: string
  email?: string
  schedule?: string
  latitude?: number
  longitude?: number
  distance?: number
  whatsappPhone?: string
  whatsappEnabled?: boolean
  whatsappTemplate?: string
  isActive: boolean
}

export interface Professional {
  id: string
  branchId: string
  userId?: string
  name: string
  email?: string
  phone?: string
  photo?: string
  commissionType: string
  commissionValue: number
  isActive: boolean
  schedule?: string
  blocks?: ProfessionalBlock[]
}

export interface ProfessionalBlock {
  id: string
  professionalId: string
  dayOfWeek: number
  startTime: string
  endTime: string
}

export interface Service {
  id: string
  companyId: string
  name: string
  description?: string
  duration: number
  price: number
  commissionType: string
  commissionValue: number
  isActive: boolean
}

export interface Payment {
  id: string
  appointmentId: string
  amount: number
  method: string
  status: string
  stripePaymentIntentId?: string
  createdAt: string
}

export interface Client {
  id: string
  companyId: string
  name: string
  email?: string
  phone?: string
  address?: string
  notes?: string
  birthDate?: string
  createdAt: string
}

export interface Appointment {
  id: string
  companyId: string
  branchId: string
  professionalId: string
  clientId?: string
  clientName: string
  clientPhone?: string
  clientEmail?: string
  date: string
  startTime: string
  endTime: string
  status: 'pending_payment' | 'pending' | 'pending_confirmation' | 'reserved_no_payment' | 'confirmed' | 'paid' | 'cancelled' | 'completed' | 'no_show'
  notes?: string
  depositAmount?: number
  paymentStatus?: string
  clientType?: string
  guestToken?: string
  payments?: Payment[]
  services?: AppointmentService[]
  professional?: Professional
  branch?: Branch
}

export interface AppointmentService {
  id: string
  appointmentId: string
  serviceId: string
  price: number
  service?: Service
}

export interface Product {
  id: string
  companyId: string
  name: string
  description?: string
  sku?: string
  salePrice: number
  costPrice?: number
  stock: number
  stockMin: number
  unit: string
  commissionType: string
  commissionValue: number
  isActive: boolean
  visibleOnline?: boolean
}

export interface Provider {
  id: string
  companyId: string
  name: string
  email?: string
  phone?: string
  address?: string
  isActive: boolean
}

export interface PurchaseOrder {
  id: string
  companyId: string
  providerId: string
  branchId?: string
  status: string
  total: number
  notes?: string
  createdAt: string
  items?: PurchaseOrderItem[]
  provider?: Provider
}

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId: string
  productId: string
  quantity: number
  unitPrice: number
  total: number
  product?: Product
}

export interface Sale {
  id: string
  companyId: string
  branchId?: string
  clientId?: string
  userId?: string
  total: number
  paymentMethod: string
  status: string
  createdAt: string
  itemsDetail?: SaleItem[]
  client?: Client
}

export interface SaleItem {
  id: string
  saleId: string
  productId?: string
  serviceId?: string
  quantity: number
  unitPrice: number
  total: number
  product?: Product
  service?: Service
}

export interface InventoryMovement {
  id: string
  companyId: string
  branchId?: string
  productId: string
  type: string
  quantity: number
  reason?: string
  reference?: string
  createdAt: string
}

export interface Expense {
  id: string
  companyId: string
  branchId?: string
  description: string
  amount: number
  category: string
  date: string
}

export interface CompanySettings {
  id: number
  companyId: string
  businessName: string
  rtn: string
  commercialName?: string
  fiscalAddress: string
  phone: string
  email: string
}

export interface CAIConfig {
  id: number
  companyId: string
  caiCode: string
  rangeStart: number
  rangeEnd: number
  expirationDate: string
  isActive: boolean
  currentCorrelative: number
  createdAt: string
}

export interface InvoiceItem {
  id: number
  invoiceId: number
  description: string
  quantity: number
  unitPrice: number
  taxRate: number
  subtotal: number
  taxAmount: number
  total: number
}

export interface Invoice {
  id: number
  companyId: string
  saleId: string
  invoiceNumber: string
  correlative: number
  caiCode: string
  issueDate: string
  customerName: string
  customerRtn?: string
  subtotalExempt: number
  subtotalTaxable15: number
  subtotalTaxable18: number
  isv15: number
  isv18: number
  total: number
  status: string
  cancelledAt?: string
  cancelReason?: string
  pdfPath?: string
  items: InvoiceItem[]
  sale?: Sale
}

export interface InvoiceAuditLog {
  id: number
  companyId: string
  invoiceId?: number
  action: string
  userId: string
  userName: string
  ipAddress?: string
  details?: string
  createdAt: string
}

export interface CorrelativeInfo {
  hasActiveCAI: boolean
  currentCorrelative?: number
  rangeStart?: number
  rangeEnd?: number
  available?: number
  expirationDate?: string
  caiCode?: string
}

export interface SupportTicket {
  id: string
  companyId: string
  userId?: string
  subject: string
  description: string
  category: 'general' | 'billing' | 'appointment' | 'technical'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  createdAt: string
  updatedAt: string
  user?: { id: string; name: string; email: string }
  replies?: SupportReply[]
}

export interface SupportReply {
  id: string
  ticketId: string
  userId: string
  message: string
  isInternal: boolean
  createdAt: string
  user?: { id: string; name: string; email: string; role?: string }
}
