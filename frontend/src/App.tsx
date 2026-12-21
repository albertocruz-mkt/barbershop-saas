import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from '@/lib/auth'
import { ThemeProvider } from '@/context/ThemeContext'
import DashboardLayout from '@/components/layout/DashboardLayout'
import Login from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import LandingPage from '@/pages/LandingPage'
import SearchPage from '@/pages/SearchPage'
import FiscalSettingsPage from '@/pages/FiscalSettingsPage'
import InvoiceListPage from '@/pages/InvoiceListPage'
import BookingPage from '@/pages/BookingPage'
import BookingSuccessPage from '@/pages/BookingSuccessPage'
import BranchSelectPage from '@/pages/BranchSelectPage'
import MisCitasPage from '@/pages/MisCitasPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import { Loader2 } from 'lucide-react'

const AppointmentsPage = lazy(() => import('@/pages/AppointmentsPage'))
const NewAppointment = lazy(() => import('@/pages/NewAppointment'))
const ClientsPage = lazy(() => import('@/pages/ClientsPage'))
const ServicesPage = lazy(() => import('@/pages/ServicesPage'))
const ProfessionalsPage = lazy(() => import('@/pages/ProfessionalsPage'))
const BranchesPage = lazy(() => import('@/pages/BranchesPage'))
const ProductsPage = lazy(() => import('@/pages/ProductsPage'))
const ProvidersPage = lazy(() => import('@/pages/ProvidersPage'))
const PurchaseOrdersPage = lazy(() => import('@/pages/PurchaseOrdersPage'))
const POSPage = lazy(() => import('@/pages/POSPage'))
const ReportsPage = lazy(() => import('@/pages/ReportsPage'))
const ExpensesPage = lazy(() => import('@/pages/ExpensesPage'))
const UsersPage = lazy(() => import('@/pages/UsersPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const SuperAdminPage = lazy(() => import('@/pages/SuperAdminPage'))
const TicketList = lazy(() => import('@/pages/support/TicketList'))
const NewTicket = lazy(() => import('@/pages/support/NewTicket'))
const TicketDetail = lazy(() => import('@/pages/support/TicketDetail'))
const SuperAdminSupport = lazy(() => import('@/pages/support/SuperAdminSupport'))
const SuperAdminTicketDetail = lazy(() => import('@/pages/support/SuperAdminTicketDetail'))

function LoadingFallback() {
  return (
    <div className="flex h-full items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  )
}

function ProtectedRoute() {
  const { user, loading, logout } = useAuth()

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (user.role === 'customer') {
    return <Navigate to="/mis-citas" replace />
  }

  if (user.trialEnabled && user.trialEndsAt && new Date() >= new Date(user.trialEndsAt)) {
    logout()
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}

function AdminRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!user || !['super_admin', 'admin', 'profesional'].includes(user.role)) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

function SuperAdminRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!user || user.role !== 'super_admin') {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/buscar" element={<SearchPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/reservar/:companyId" element={<BranchSelectPage />} />
            <Route path="/sucursal/:branchId/reservar" element={<BookingPage />} />
            <Route path="/booking/:branchId" element={<BookingPage />} />
            <Route path="/sucursal/:branchId/reservar/exito" element={<BookingSuccessPage />} />
            <Route path="/booking/:branchId/success" element={<BookingSuccessPage />} />
            <Route path="/mis-citas" element={<MisCitasPage />} />
            <Route path="/barber" element={<LandingPage />} />
            <Route path="/barber/login" element={<Login />} />
            <Route path="/barber/buscar" element={<SearchPage />} />
            <Route path="/barber/search" element={<SearchPage />} />
            <Route path="/barber/reservar/:companyId" element={<BranchSelectPage />} />
            <Route path="/barber/sucursal/:branchId/reservar" element={<BookingPage />} />
            <Route path="/barber/booking/:branchId" element={<BookingPage />} />
            <Route path="/barber/sucursal/:branchId/reservar/exito" element={<BookingSuccessPage />} />
            <Route path="/barber/booking/:branchId/success" element={<BookingSuccessPage />} />
            <Route path="/barber/mis-citas" element={<MisCitasPage />} />
            <Route path="/salon" element={<LandingPage />} />
            <Route path="/salon/login" element={<Login />} />
            <Route path="/salon/buscar" element={<SearchPage />} />
            <Route path="/salon/search" element={<SearchPage />} />
            <Route path="/salon/reservar/:companyId" element={<BranchSelectPage />} />
            <Route path="/salon/sucursal/:branchId/reservar" element={<BookingPage />} />
            <Route path="/salon/booking/:branchId" element={<BookingPage />} />
            <Route path="/salon/sucursal/:branchId/reservar/exito" element={<BookingSuccessPage />} />
            <Route path="/salon/booking/:branchId/success" element={<BookingSuccessPage />} />
            <Route path="/salon/mis-citas" element={<MisCitasPage />} />
            <Route path="/unias" element={<LandingPage />} />
            <Route path="/unias/login" element={<Login />} />
            <Route path="/unias/buscar" element={<SearchPage />} />
            <Route path="/unias/search" element={<SearchPage />} />
            <Route path="/unias/reservar/:companyId" element={<BranchSelectPage />} />
            <Route path="/unias/sucursal/:branchId/reservar" element={<BookingPage />} />
            <Route path="/unias/booking/:branchId" element={<BookingPage />} />
            <Route path="/unias/sucursal/:branchId/reservar/exito" element={<BookingSuccessPage />} />
            <Route path="/unias/booking/:branchId/success" element={<BookingSuccessPage />} />
            <Route path="/unias/mis-citas" element={<MisCitasPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<DashboardLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="appointments" element={<Suspense fallback={<LoadingFallback />}><AppointmentsPage /></Suspense>} />
                <Route path="appointments/new" element={<Suspense fallback={<LoadingFallback />}><NewAppointment /></Suspense>} />
                <Route path="clients" element={<Suspense fallback={<LoadingFallback />}><ClientsPage /></Suspense>} />
                <Route path="services" element={<Suspense fallback={<LoadingFallback />}><ServicesPage /></Suspense>} />
                <Route path="pos" element={<Suspense fallback={<LoadingFallback />}><POSPage /></Suspense>} />
                <Route path="support" element={<Suspense fallback={<LoadingFallback />}><TicketList /></Suspense>} />
                <Route path="support/new" element={<Suspense fallback={<LoadingFallback />}><NewTicket /></Suspense>} />
                <Route path="support/:id" element={<Suspense fallback={<LoadingFallback />}><TicketDetail /></Suspense>} />
              </Route>
              <Route element={<AdminRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route path="professionals" element={<Suspense fallback={<LoadingFallback />}><ProfessionalsPage /></Suspense>} />
                  <Route path="branches" element={<Suspense fallback={<LoadingFallback />}><BranchesPage /></Suspense>} />
                  <Route path="products" element={<Suspense fallback={<LoadingFallback />}><ProductsPage /></Suspense>} />
                  <Route path="providers" element={<Suspense fallback={<LoadingFallback />}><ProvidersPage /></Suspense>} />
                  <Route path="purchase-orders" element={<Suspense fallback={<LoadingFallback />}><PurchaseOrdersPage /></Suspense>} />
                  <Route path="reports" element={<Suspense fallback={<LoadingFallback />}><ReportsPage /></Suspense>} />
                  <Route path="expenses" element={<Suspense fallback={<LoadingFallback />}><ExpensesPage /></Suspense>} />
                  <Route path="users" element={<Suspense fallback={<LoadingFallback />}><UsersPage /></Suspense>} />
                  <Route path="settings" element={<Suspense fallback={<LoadingFallback />}><SettingsPage /></Suspense>} />
                  <Route path="fiscal" element={<FiscalSettingsPage />} />
                  <Route path="invoices" element={<InvoiceListPage />} />
                </Route>
              </Route>
              <Route element={<SuperAdminRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route path="super-admin" element={<Suspense fallback={<LoadingFallback />}><SuperAdminPage /></Suspense>} />
                  <Route path="super-admin/support" element={<Suspense fallback={<LoadingFallback />}><SuperAdminSupport /></Suspense>} />
                  <Route path="super-admin/support/:id" element={<Suspense fallback={<LoadingFallback />}><SuperAdminTicketDetail /></Suspense>} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/buscar" replace />} />
          </Routes>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3000,
              style: {
                background: 'hsl(var(--background))',
                color: 'hsl(var(--foreground))',
                border: '1px solid hsl(var(--border))',
              },
            }}
          />
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
