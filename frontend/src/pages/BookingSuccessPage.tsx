import { useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { CheckCircle, MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useTheme } from '@/context/ThemeContext'

export default function BookingSuccessPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { theme } = useTheme()
  const token = searchParams.get('token')
  const whatsappClientLink = searchParams.get('whatsappClient')
  const whatsappProfLink = searchParams.get('whatsappProf')

  const themePrefix = location.pathname.startsWith('/barber') ? '/barber'
    : location.pathname.startsWith('/salon') ? '/salon'
    : location.pathname.startsWith('/unias') ? '/unias'
    : ''

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/5 to-background flex items-center justify-center px-4">
      <Card className="max-w-md w-full text-center">
        <CardHeader>
          <div className="flex justify-center mb-4">
            <CheckCircle className="h-16 w-16 text-green-500" />
          </div>
          <CardTitle className="text-2xl">¡Reserva Confirmada!</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">
            Tu cita ha sido registrada exitosamente.
          </p>
          {(whatsappClientLink || whatsappProfLink) && (
            <div className="flex flex-col gap-2">
              {whatsappClientLink && (
                <a
                  href={whatsappClientLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Button className="w-full gap-2 bg-green-600 hover:bg-green-700">
                    <MessageCircle className="h-5 w-5" />
                    Enviar confirmación al cliente
                  </Button>
                </a>
              )}
              {whatsappProfLink && (
                <a
                  href={whatsappProfLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block"
                >
                  <Button className="w-full gap-2 bg-green-600 hover:bg-green-700">
                    <MessageCircle className="h-5 w-5" />
                    Notificar al {theme.labels.professional}
                  </Button>
                </a>
              )}
            </div>
          )}
          {token && (
            <div className="bg-muted p-3 rounded-lg">
              <p className="text-xs text-muted-foreground mb-1">Tu código de reserva:</p>
              <p className="font-mono text-sm font-semibold">{token}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Guarda este código para consultar o modificar tu cita
              </p>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => navigate(`${themePrefix}/buscar`)}>
              Nueva Búsqueda
            </Button>
            <Button className="flex-1" onClick={() => navigate(`${themePrefix}/`)}>
              Ir al Inicio
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
