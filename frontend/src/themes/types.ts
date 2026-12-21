import type { LucideIcon } from 'lucide-react'

export interface ThemeLabels {
  appName: string
  businessType: string
  businessTypePlural: string
  professional: string
  professionalPlural: string
  service: string
  servicePlural: string
  heroTitle: string
  heroSubtitle: string
  feature1Title: string
  feature1Desc: string
  feature2Title: string
  feature2Desc: string
  feature3Title: string
  feature3Desc: string
  whyTitle: string
  findNearby: string
  bookOnline: string
  paySecure: string
  searchPlaceholder: string
  noResults: string
  professionals: string
  bookHere: string
}

export interface ThemeColors {
  primary: string
  'primary-foreground': string
  secondary: string
  'secondary-foreground': string
  accent: string
  'accent-foreground': string
  muted: string
  'muted-foreground': string
  background: string
  foreground: string
  card: string
  'card-foreground': string
  popover: string
  'popover-foreground': string
  border: string
  input: string
  ring: string
  destructive: string
  'destructive-foreground': string
  radius: string
}

export interface ThemeIcons {
  Logo: LucideIcon
  Business: LucideIcon
  Professional: LucideIcon
  Service: LucideIcon
  Feature1: LucideIcon
  Feature2: LucideIcon
  Feature3: LucideIcon
}

export interface ThemeConfig {
  name: 'barber' | 'salon' | 'unias'
  colors: Partial<ThemeColors>
  labels: ThemeLabels
  icons: ThemeIcons
  cssVars: Record<string, string>
}
