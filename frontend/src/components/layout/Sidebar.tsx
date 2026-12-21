import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarCheck,
  Users,
  Scissors,
  Briefcase,
  Store,
  Package,
  Truck,
  ClipboardList,
  ShoppingCart,
  BarChart3,
  Wallet,
  UserCog,
  Settings,
  X,
  FileText,
  Shield,
  LifeBuoy,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/context/ThemeContext'

interface SidebarProps {
  open: boolean
  onClose: () => void
}

interface NavItem {
  label: string
  to: string
  icon: React.ElementType
  roles?: string[]
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const location = useLocation()
  const { user } = useAuth()
  const { theme } = useTheme()
  const LogoIcon = theme.icons.Logo

  const navItems: NavItem[] = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['super_admin', 'admin', 'profesional', 'receptionist'] },
    { label: 'Panel Super Admin', to: '/super-admin', icon: Shield, roles: ['super_admin'] },
    { label: 'Soporte (Admin)', to: '/super-admin/support', icon: LifeBuoy, roles: ['super_admin'] },
    { label: 'Citas', to: '/appointments', icon: CalendarCheck, roles: ['admin', 'profesional', 'receptionist'] },
    { label: 'Clientes', to: '/clients', icon: Users, roles: ['admin', 'profesional', 'receptionist'] },
    { label: 'Servicios', to: '/services', icon: Scissors, roles: ['admin', 'profesional', 'receptionist'] },
    { label: theme.labels.professionalPlural, to: '/professionals', icon: Briefcase, roles: ['admin', 'profesional'] },
    { label: 'Sucursales', to: '/branches', icon: Store, roles: ['admin', 'profesional'] },
    { label: 'Productos', to: '/products', icon: Package, roles: ['admin', 'profesional'] },
    { label: 'Proveedores', to: '/providers', icon: Truck, roles: ['admin', 'profesional'] },
    { label: 'Órdenes de Compra', to: '/purchase-orders', icon: ClipboardList, roles: ['admin', 'profesional'] },
    { label: 'Punto de Venta', to: '/pos', icon: ShoppingCart, roles: ['admin', 'profesional', 'receptionist'] },
    { label: 'Reportes', to: '/reports', icon: BarChart3, roles: ['admin', 'profesional'] },
    { label: 'Gastos', to: '/expenses', icon: Wallet, roles: ['admin', 'profesional'] },
    { label: 'Usuarios', to: '/users', icon: UserCog, roles: ['super_admin', 'admin', 'profesional'] },
    { label: 'Facturación', to: '/invoices', icon: FileText, roles: ['admin', 'profesional'] },
    { label: 'Config. Fiscal (SAR)', to: '/fiscal', icon: Shield, roles: ['admin', 'profesional'] },
    { label: 'Soporte', to: '/support', icon: LifeBuoy, roles: ['admin', 'profesional'] },
    { label: 'Configuración', to: '/settings', icon: Settings, roles: ['admin'] },
  ]

  const filteredItems = navItems.filter((item) => {
    if (!item.roles) return true
    return user && item.roles.includes(user.role)
  })

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-card border-r transition-transform duration-300 lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between px-6 border-b">
          <Link to="/dashboard" className="flex items-center gap-2 font-bold text-lg" onClick={onClose}>
            <LogoIcon className="h-6 w-6 text-primary" />
            <span>{theme.labels.appName}</span>
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {filteredItems.map((item) => {
            const Icon = item.icon
            const active = location.pathname === item.to || location.pathname.startsWith(item.to + '/')
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </aside>
    </>
  )
}
