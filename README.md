# PricingEngine — Plataforma de Inteligencia de Precios Automotrices

PricingEngine es una aplicación web para analizar, comparar y monitorear la evolución histórica de precios del mercado automotriz. Incluye dashboards interactivos, comparador lado a lado, evolución temporal, panel de administración, carga masiva CSV/JSON y exportación nativa de reportes en **Excel (`.xlsx`)** y **PowerPoint (`.pptx`)**.

---

## Arquitectura y Stack Tecnológico

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Chart.js (`react-chartjs-2`), TanStack Query, shadcn/ui.
- **Backend / Base de Datos / Auth / Storage:** [Supabase](https://supabase.com/) (PostgreSQL con RLS, Supabase Auth, Storage y Edge Functions en Deno).
- **Exportación de Reportes (Excel y PowerPoint):** Funciones Python Serverless en la carpeta [`api/`](api/) (`openpyxl` y `python-pptx`), compatibles de forma nativa con **Vercel**. Además, las descargas de Excel cuentan con un *fallback* automático en el navegador (`xlsx-populate`) cuando se ejecuta en entorno local (`npm run dev`).
- **APIs públicas (sin cuenta ni API key):**
  - `open.er-api.com` — tasas de cambio en tiempo real para conversión de moneda (CLP, USD, GBP, JPY, CNY).
  - CDNs públicos para fallback de logos de marcas automotrices.

---

## Estructura del Repositorio

```text
PricingEngine/
├── api/                          # Funciones Python Serverless (Excel / PPT con gráficos nativos)
│   ├── generate-excel.py
│   ├── generate-ppt.py
│   ├── generate-ppt-compare.py
│   ├── generate-ppt-evolution.py
│   ├── ppt_assets.py
│   ├── ppt_shared.py
│   └── requirements.txt
├── docs/                         # Guías de configuración, despliegue y operación
│   ├── 01-CONFIGURACION-SUPABASE.md
│   ├── 02-DESPLIEGUE-PRODUCCION.md
│   ├── 03-MANUAL-OPERACION-Y-DATOS.md
│   ├── 04-OBSERVACIONES-Y-HOJA-DE-RUTA.md
│   └── plantilla_ejemplo_carga.csv
├── public/                       # Activos estáticos (logos y favicons)
├── scripts/
│   └── uploadLogos.js            # Script opcional para precargar logos en Supabase Storage
├── src/
│   ├── components/               # Componentes reutilizables y gráficos modulares del dashboard
│   ├── config/                   # Configuración de colores de gráficos y logos
│   ├── contexts/                 # AuthContext, CurrencyContext, LastUpdateContext
│   ├── hooks/                    # Hooks de filtros interconectados, logos y distribución
│   ├── integrations/supabase/    # Cliente Supabase (lee variables VITE_SUPABASE_*)
│   ├── lib/                      # Utilidades y clientes de exportación (Excel/PPT)
│   └── pages/                    # Dashboard, PriceEvolution, Compare, Destacados, Upload, Admin, Login
├── supabase/
│   ├── config.toml               # Configuración base del CLI de Supabase
│   ├── schema_completo.sql       # Script consolidado listo para ejecutar desde cero
│   ├── migrations/               # Migraciones SQL incrementales
│   └── functions/                # Edge Functions (get-analytics, upload-json, insights, logos)
├── .env.example                  # Plantilla de variables de entorno
└── vercel.json                   # Regla de enrutamiento SPA (preservando /api/*)
```

---

## Requisitos Previos

- **Node.js** 18 o superior (y `npm`).
- Una cuenta y proyecto propio en **[Supabase](https://supabase.com/)**.
- Una cuenta en **[Vercel](https://vercel.com/)** (recomendado para alojar frontend + funciones Python `/api/*` en un mismo lugar).
- **Opcional:** Supabase CLI (`npx supabase`) para desplegar Edge Functions desde terminal.

---

## Inicio Rápido (Desarrollo Local)

1. **Instalar dependencias:**
   ```bash
   npm install
   ```

2. **Configurar variables de entorno:**
   Copia la plantilla `.env.example` a `.env` y completa las credenciales de tu proyecto Supabase:
   ```bash
   cp .env.example .env
   ```
   ```env
   VITE_SUPABASE_URL=https://TU_PROJECT_ID.supabase.co
   VITE_SUPABASE_ANON_KEY=tu_anon_public_key_aqui
   VITE_EXPORT_API_URL=
   ```

3. **Inicializar Supabase (BD + Edge Functions):**
   Sigue la guía paso a paso en [`docs/01-CONFIGURACION-SUPABASE.md`](docs/01-CONFIGURACION-SUPABASE.md).

4. **Iniciar el servidor de desarrollo:**
   ```bash
   npm run dev
   ```
   La aplicación estará disponible en `http://localhost:8080`.

5. **Compilar para producción:**
   ```bash
   npm run build
   ```

---

## Documentación Completa

1. **[01 — Configuración de Supabase](docs/01-CONFIGURACION-SUPABASE.md):** Creación del proyecto, base de datos desde cero (`schema_completo.sql`), primer usuario administrador y despliegue de Edge Functions.
2. **[02 — Despliegue en Producción](docs/02-DESPLIEGUE-PRODUCCION.md):** Publicación en Vercel, variables de entorno y cómo operan las funciones Python de exportación Excel/PPT (y alternativas fuera de Vercel).
3. **[03 — Manual de Operación y Carga de Datos](docs/03-MANUAL-OPERACION-Y-DATOS.md):** Diccionario de columnas CSV/JSON, uso del panel `/admin`, carga inicial de logos y archivo de ejemplo [`docs/plantilla_ejemplo_carga.csv`](docs/plantilla_ejemplo_carga.csv).
4. **[04 — Observaciones Técnicas y Hoja de Ruta](docs/04-OBSERVACIONES-Y-HOJA-DE-RUTA.md):** Diagnóstico arquitectónico detallado y recomendaciones priorizadas para futuros desarrollos (seguridad, escalabilidad SQL, gobernanza de datos, automatización de ingesta y nuevas funcionalidades).

---

## Licencia

Uso exclusivo según el acuerdo comercial de entrega del repositorio.
