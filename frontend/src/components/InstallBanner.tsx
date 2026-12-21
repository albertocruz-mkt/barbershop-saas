import { useState, useEffect } from 'react'
import { X, Download } from 'lucide-react'

export default function InstallBanner() {
  const [show, setShow] = useState(false)
  const [platform, setPlatform] = useState<'ios' | 'android' | null>(null)

  useEffect(() => {
    const dismissed = localStorage.getItem('install-banner-dismissed')
    if (dismissed) return

    const ua = navigator.userAgent.toLowerCase()
    const isIOS = /iphone|ipad|ipod/.test(ua)
    const isAndroid = /android/.test(ua)
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true

    if (isStandalone) return

    if (isIOS) setPlatform('ios')
    else if (isAndroid) setPlatform('android')
  }, [])

  useEffect(() => {
    if (platform) {
      const timer = setTimeout(() => setShow(true), 2000)
      return () => clearTimeout(timer)
    }
  }, [platform])

  if (!show || !platform) return null

  const dismiss = () => {
    setShow(false)
    localStorage.setItem('install-banner-dismissed', 'true')
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-primary text-primary-foreground p-4 shadow-lg animate-in slide-in-from-bottom">
      <button onClick={dismiss} className="absolute top-2 right-2 p-1 rounded-full hover:bg-primary-foreground/20">
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-6">
        <Download className="h-5 w-5 mt-0.5 shrink-0" />
        <div className="text-sm">
          <p className="font-semibold mb-1">Guarda esta pagina en tu celular</p>
          {platform === 'ios' ? (
            <p className="opacity-90">
              Toca el boton <strong>Compartir</strong> (cuadro con flecha arriba) en Safari y selecciona <strong>"Agregar a pantalla de inicio"</strong>.
            </p>
          ) : (
            <p className="opacity-90">
              Toca los <strong>3 puntos</strong> en la esquina superior derecha de Chrome y selecciona <strong>"Agregar a pantalla de inicio"</strong>.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
