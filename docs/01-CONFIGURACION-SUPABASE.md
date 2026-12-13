# 01 — Configuración de Supabase

Esta guía explica cómo conectar **PricingEngine** a tu propio proyecto de Supabase desde cero.

---

## Paso 1: Crear un Proyecto en Supabase

1. Ingresa a [https://supabase.com/dashboard](https://supabase.com/dashboard) y crea un **New Project**.
2. Guarda en un lugar seguro la contraseña de la base de datos PostgreSQL.
3. Una vez creado el proyecto, ve a **Project Settings → API** y copia:
   - **Project URL** (`https://TU_PROJECT_ID.supabase.co`) → úsala como `VITE_SUPABASE_URL`.
   - **anon / public key** → úsala como `VITE_SUPABASE_ANON_KEY`.
   - **Project Reference ID** (los caracteres antes de `.supabase.co`) → úsalo al vincular el CLI y en `supabase/config.toml`.
   - **service_role key** *(secreta, nunca la expongas en el frontend)* → solo necesaria si deseas ejecutar `scripts/uploadLogos.js` localmente.

---

## Paso 2: Inicializar la Base de Datos

Puedes elegir una de las dos opciones:

### Opción A (Recomendada — Sin instalar herramientas): SQL Editor
1. En el dashboard de Supabase, abre **SQL Editor → New Query**.
2. Abre el archivo [`supabase/schema_completo.sql`](../supabase/schema_completo.sql) de este repositorio, copia todo su contenido y pégalo en el editor.
3. Pulsa **Run**.

Esto creará de forma idempotente:
- Tablas de negocio: `products`, `price_data`, `scraping_jobs`, `brand_logos`.
- Tablas de acceso y suscripciones: `user_roles`, `user_profiles`, `saved_queries`, `subscription_plans`, `user_subscriptions`, `payment_history`.
- Índices de rendimiento, triggers `updated_at` y trigger `on_auth_user_created`.
- Políticas **Row Level Security (RLS)** seguras.
- Bucket público de Storage `brand-logos`.
- Funciones RPC (`is_admin`, `has_active_subscription`, `generate_automatic_insights`, `make_user_admin`).

### Opción B: Supabase CLI (Migraciones)
Si prefieres gestionar el esquema por CLI:
```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_ID
npx supabase db push
```
También actualiza `project_id` en [`supabase/config.toml`](../supabase/config.toml).

---

## Paso 3: Configurar Autenticación y Crear el Primer Administrador

1. En Supabase Dashboard ve a **Authentication → Providers → Email** y verifica que **Email** esté habilitado.
   - *(Opcional para pruebas rápidas)*: puedes desactivar temporalmente *Confirm email* si deseas ingresar inmediatamente tras registrarte.
2. En **Authentication → Users → Add user → Create new user**, crea el usuario administrador con tu correo y contraseña (o regístrate desde `/login` en la app).
3. Abre **SQL Editor** y ejecuta (reemplazando por tu correo real):
   ```sql
   SELECT public.make_user_admin('tu-correo@empresa.com');
   ```
   Esto asignará `role = 'admin'`, `is_active = true` y `subscription_status = 'active'` al usuario.

> **Seguridad:** La función `make_user_admin` solo puede ejecutarse desde el SQL Editor o con `service_role`; ningún usuario público ni autenticado puede invocarla desde el frontend.

---

## Paso 4: Desplegar las Edge Functions

Las funciones del servidor están en [`supabase/functions/`](../supabase/functions/):

| Función | Propósito | Obligatoria |
|---|---|---|
| `get-analytics` | Calcula KPIs, composición por segmento, ranking de marcas, variaciones y volatilidad del Dashboard. | Sí |
| `get-destacados` | Alimenta la sección de Oportunidades & Alertas (`/insights`). | Sí |
| `get-insights` | Genera métricas e insights automáticos de mercado. | Sí |
| `upload-json` | Procesa e inserta cargas masivas de CSV/JSON desde `/upload`. | Sí |
| `fetch-brand-logo` | Descarga y persiste logos de marcas en Storage (`brand-logos`). | Opcional |
| `stripe-webhook` | Procesa webhooks de Stripe si decides automatizar cobros. | Opcional |

Para desplegar las funciones principales:

```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_ID

npx supabase functions deploy get-analytics
npx supabase functions deploy get-destacados
npx supabase functions deploy get-insights
npx supabase functions deploy upload-json
npx supabase functions deploy fetch-brand-logo
```

> Supabase inyecta automáticamente `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno de ejecución de cada Edge Function, por lo que no necesitas configurarlas manualmente para las funciones principales.

### Configuración opcional de Stripe (`stripe-webhook`)

Actualmente la gestión de roles y suscripciones funciona de forma autónoma desde el panel `/admin` sin necesidad de Stripe. Si en el futuro deseas integrar cobros automáticos con Stripe:
1. Configura los secretos en Supabase:
   ```bash
   npx supabase secrets set STRIPE_SECRET_KEY=sk_live_...
   npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
   ```
2. Despliega la función:
   ```bash
   npx supabase functions deploy stripe-webhook --no-verify-jwt
   ```
3. Apunta el webhook en tu panel de Stripe a:
   `https://TU_PROJECT_ID.supabase.co/functions/v1/stripe-webhook`
4. Completa las columnas `stripe_price_id_monthly` y `stripe_price_id_yearly` en la tabla `subscription_plans`.
