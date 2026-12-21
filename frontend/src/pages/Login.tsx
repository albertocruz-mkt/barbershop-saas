import { useState, type FormEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/lib/auth'
import { useTheme } from '@/context/ThemeContext'
import { barberTheme, salonTheme, uniasTheme } from '@/themes'

export default function Login() {
  const { theme, themeName, setThemeName } = useTheme()
  const LogoIcon = theme.icons.Logo
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate('/dashboard')
    } catch (err: any) {
      setError(err?.message || 'Error al iniciar sesión')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-primary/5 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <LogoIcon className="h-7 w-7 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold">{theme.labels.appName}</CardTitle>
          <CardDescription>Ingresa tus credenciales</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Correo Electrónico</Label>
              <Input
                id="email"
                type="email"
                placeholder="correo@ejemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="text-right">
                <Link to="/reset-password" className="text-xs text-muted-foreground hover:text-primary">
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {loading ? 'Ingresando...' : 'Iniciar Sesión'}
            </Button>
          </form>
          <div className="mt-6 border-t pt-4">
            <p className="mb-3 text-center text-xs text-muted-foreground">Selecciona la interfaz</p>
            <div className="grid grid-cols-3 gap-3">
              <Button
                type="button"
                variant={themeName === 'barber' ? 'default' : 'outline'}
                className="flex items-center justify-center gap-2"
                onClick={() => setThemeName('barber')}
              >
                <barberTheme.icons.Logo className="h-5 w-5" />
                <span className="text-sm">Barbería</span>
              </Button>
              <Button
                type="button"
                variant={themeName === 'salon' ? 'default' : 'outline'}
                className="flex items-center justify-center gap-2"
                onClick={() => setThemeName('salon')}
              >
                <salonTheme.icons.Logo className="h-5 w-5" />
                <span className="text-sm">Salón</span>
              </Button>
              <Button
                type="button"
                variant={themeName === 'unias' ? 'default' : 'outline'}
                className="flex items-center justify-center gap-2"
                onClick={() => setThemeName('unias')}
              >
                <uniasTheme.icons.Logo className="h-5 w-5" />
                <span className="text-sm">Uñas</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
