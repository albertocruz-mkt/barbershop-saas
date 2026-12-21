# BarberPro — SaaS de gestión para barberías y salones

Plataforma **multi-sucursal y multi-tenant** para administrar barberías, salones de belleza y negocios similares: agenda de citas, profesionales, servicios, clientes, punto de venta, inventario, proveedores, compras, gastos, comisiones, facturación fiscal y reportes.

Proyecto de portafolio de **Alberto Cruz / Marichal Growth Agency**.

## Módulos

- **Agenda y citas** — disponibilidad por sucursal y profesional, bloqueos de horario, estados de cita y reservas desde el portal público.
- **Clientes y profesionales** — expediente de clientes, asignación de profesionales a sucursales, comisiones por porcentaje o monto fijo.
- **Servicios y productos** — catálogo por sucursal, precios, duración y comisiones.
- **POS y ventas** — venta de servicios y productos, pagos, movimientos de inventario y registro de comisiones.
- **Inventario y compras** — stock, stock mínimo, proveedores y órdenes de compra.
- **Gastos y reportes** — control de gastos y reportes de operación.
- **Facturación fiscal** — configuración de CAI, invoices, ítems y auditoría (facturación Honduras).
- **Autenticación** — JWT con refresh tokens, sesiones, recuperación de contraseña por enlace mágico y registro de accesos.
- **Super-admin y soporte** — gestión de empresas y módulos, tickets de soporte con respuestas.
- **Temas** — variantes visuales para barbería, salón y uñas.

## Stack

| Capa | Tecnología |
|---|---|
| Backend | Node.js + Express + TypeScript + Prisma 5 |
| Base de datos | PostgreSQL 16 (Docker) / SQLite en desarrollo |
| Frontend | React + Vite + TypeScript + Tailwind CSS + Radix UI |
| Auth | JWT (access + refresh) + bcrypt |
| Extras | Nodemailer (SMTP), Sentry (opcional), ExcelJS/PDFKit/QR para reportes y comprobantes |
| Deploy | Docker Compose (db + backend + frontend) |

## Estructura

```
backend/
  prisma/            # schema.prisma, migraciones y seed
  src/
    routes/          # appointments, auth, branches, clients, companies, expenses,
                     # fiscal, inventory, password-reset, products, professionals,
                     # providers, public, purchase-orders, reports, sales, services,
                     # super-admin, support, upload
    middleware/      # auth, rate limiter, trial guard, validación
frontend/
  src/
    pages/           # agenda, POS, clientes, servicios, reportes, super-admin, soporte...
    components/      # UI (Radix), layout, facturación, upload de imágenes
    themes/          # temas barber / salon / unias
docker-compose.yml        # stack completo con PostgreSQL
docker-compose.prod.yml   # configuración de producción
```

## Desarrollo local

Requisitos: Node.js 20+, npm y PostgreSQL 16+ (o Docker).

```bash
npm run install:all          # instala dependencias raíz, backend y frontend

cp .env.example .env         # variables para Docker Compose / seed
cp backend/.env.example backend/.env
# Edita backend/.env con tu DATABASE_URL y secretos JWT
```

Base de datos y primer usuario:

```bash
npm run db:migrate           # aplica migraciones de Prisma

# El seed crea una empresa demo ("Barbería Ejemplo") y su usuario administrador
# a partir de estas variables (no hay credenciales por defecto):
SEED_ADMIN_EMAIL="admin@tudominio.com" SEED_ADMIN_PASSWORD="una-clave-segura" npm run db:setup
```

Arrancar en desarrollo (backend en `:3001` y frontend en `:5173`):

```bash
npm run dev
```

## Producción con Docker

```bash
cp .env.example .env         # define POSTGRES_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET, FRONTEND_URL...
# edita backend/.env y, si aplica, .env.production con tus valores reales
npm run docker:build
```

Servicios del `docker-compose.yml`: `db` (PostgreSQL 16), `backend` y `frontend` (nginx).

## Variables de entorno

- **Raíz (`.env`)**: `POSTGRES_PASSWORD`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`, `CORS_ORIGINS`, `SMTP_*`, `APP_NAME`, `BACKUP_RETENTION_DAYS`.
- **Backend (`backend/.env`)**: `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGINS`, `SMTP_*` y opcionales (`STRIPE_SECRET_KEY`, `WHATSAPP_API_TOKEN`, `SENTRY_DSN`).
- **Seed**: `SEED_ADMIN_EMAIL` (por defecto `admin@barberiaejemplo.com`) y `SEED_ADMIN_PASSWORD` (obligatoria).

Los archivos `.env` reales no se versionan; solo se incluyen los `.env.example` con placeholders.

## Notas del repositorio

- `scripts/` (dumps de base de datos, scripts de despliegue y utilidades locales), `frontend/dist/`, la base SQLite de desarrollo y los `.env` reales quedan **fuera del repositorio**.
- Antes de desplegar, genera secretos nuevos y rota cualquier credencial que hayas usado en pruebas.
