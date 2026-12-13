# 04 — Observaciones Técnicas y Hoja de Ruta para Futuros Desarrollos

Este documento presenta un diagnóstico técnico integral y una hoja de ruta evolutiva para **PricingEngine**, diseñada para orientar al equipo de ingeniería y producto en las siguientes etapas de escalamiento, gobierno de datos, seguridad, rendimiento analítico y evolución funcional.

---

## 1. Resumen Ejecutivo

La versión actual de **PricingEngine** entrega una base funcional sólida y optimizada:
- **Frontend moderno y ligero:** Arquitectura SPA en React 18 + TypeScript + Vite con *Code Splitting* por rutas (`React.lazy`), logrando un bundle inicial liviano (~200 kB) y carga diferida de librerías pesadas de exportación.
- **Visualización modular:** Dashboard desacoplado en componentes independientes memoizados (`useMemo`) con soporte multimoneda y modo claro/oscuro.
- **Esquema PostgreSQL con Row Level Security (RLS):** Base de datos estructurada en Supabase con políticas de control de acceso por rol (`admin` / `user`) y estado de suscripción.
- **Motor dual de reportería:** Generación serverless en Python de archivos Excel (`.xlsx`) y PowerPoint (`.pptx`) con gráficos nativos, respaldada por un *fallback* automático en navegador (`xlsx-populate`).

Para acompañar el crecimiento histórico de datos (cientos de miles o millones de registros de precios), la automatización de fuentes de *scraping* y la operación multiusuario en producción, se identifican **7 pilares de mejora** detallados a continuación.

---

## 2. Arquitectura Actual vs. Arquitectura Objetivo

```mermaid
flowchart TB
    subgraph Actual["Arquitectura Actual (MVP / Volumen Moderado)"]
        A1["Carga Manual CSV/JSON<br/>(/upload)"] --> A2["Edge Function upload-json<br/>(Procesamiento síncrono en llamada HTTP)"]
        A2 --> A3[("PostgreSQL<br/>products + price_data")]
        A3 --> A4["Edge Functions get-analytics / insights<br/>(Descarga paginada + cálculo en memoria Deno)"]
        A4 --> A5["Frontend React SPA"]
    end

    subgraph Objetivo["Arquitectura Objetivo (Alta Escala y Automatizada)"]
        B1["Scrapers Automatizados / API<br/>+ Carga Interactiva con Dry-Run"] --> B2["Cola Asíncrona (pgmq) +<br/>Motor de Normalización y Alias"]
        B2 --> B3[("PostgreSQL<br/>Esquema Normalizado + Índices Únicos")]
        B3 --> B4[("Vistas Materializadas + RPCs SQL<br/>(mv_latest_prices, mv_monthly_stats)")]
        B4 --> B5["Edge Functions con Caché y JWT RLS<br/>(Respuesta < 50 ms)"]
        B5 --> B6["Frontend React + Filtros en URL +<br/>Alertas Automáticas por Email"]
    end
```

---

## 3. Pilar 1: Seguridad y Endurecimiento de Backend (Edge Functions)

### 3.1 Validación explícita de identidad y rol `admin` en funciones con `SERVICE_ROLE_KEY`
- **Situación actual:** La función [`supabase/functions/upload-json/index.ts`](../supabase/functions/upload-json/index.ts) instancia el cliente de Supabase utilizando `SUPABASE_SERVICE_ROLE_KEY` (necesaria para escritura masiva), la cual omite las políticas RLS. Aunque la pantalla `/upload` está restringida a administradores en el frontend (`ProtectedRoute`), el endpoint HTTP no valida por código que el token `Authorization` pertenezca efectivamente a un administrador activo.
- **Riesgo:** Un usuario autenticado sin rol `admin` que conozca la URL de la Edge Function podría invocarla directamente mediante `curl` o Postman.
- **Recomendación:** Agregar un middleware reutilizable en `supabase/functions/_shared/auth.ts` que extraiga el JWT del encabezado `Authorization`, verifique la sesión mediante `supabase.auth.getUser(jwt)` y compruebe el rol en `public.user_profiles` antes de procesar cualquier lote:
  ```typescript
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('Unauthorized', { status: 401 });

  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error } = await userClient.auth.getUser();
  const { data: isAdmin } = await userClient.rpc('is_admin');
  if (error || !user || !isAdmin) {
    return new Response(JSON.stringify({ error: 'Forbidden: Admin role required' }), { status: 403 });
  }
  ```

### 3.2 Propagación del JWT de usuario y validación de suscripción en funciones analíticas
- **Situación actual:** [`get-analytics`](../supabase/functions/get-analytics/index.ts), [`get-destacados`](../supabase/functions/get-destacados/index.ts) y [`get-insights`](../supabase/functions/get-insights/index.ts) inicializan el cliente de Supabase solo con `SUPABASE_ANON_KEY`, sin reenviar el encabezado `Authorization` del usuario autenticado.
- **Impacto:**
  1. Con políticas RLS estrictas (`TO authenticated`), si no se propaga el JWT del usuario, las consultas dentro de la Edge Function se ejecutan como rol `anon` y pueden devolver arreglos vacíos si no se ajustan los encabezados.
  2. La verificación de suscripción activa (`hasActiveSubscription`) ocurre hoy en la interfaz React, pero no se exige en las Edge Functions de lectura.
- **Recomendación:** Propagar siempre `global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }` al crear el cliente en todas las Edge Functions y validar `rpc('has_active_subscription')` en el servidor.

### 3.3 Restricción de CORS por dominio (`ALLOWED_ORIGINS`)
- **Situación actual:** Las Edge Functions responden con `'Access-Control-Allow-Origin': '*'`.
- **Recomendación:** Parametrizar los orígenes permitidos mediante un secreto de entorno (`ALLOWED_ORIGINS=https://app.cliente.com,http://localhost:8080`) en `supabase/functions/_shared/cors.ts`.

### 3.4 Límites de tamaño de Payload y Rate Limiting
- **Recomendación:** Establecer límites explícitos de tamaño de cuerpo HTTP (por ejemplo, máximo 10 MB o 25.000 filas por lote en `upload-json`, y máximo 5 MB en `/api/generate-excel` y `/api/generate-ppt`) y protección de tasa de peticiones (*rate limiting*) mediante Vercel Firewall o Upstash Redis si la plataforma se expone públicamente.

---

## 4. Pilar 2: Gobernanza, Calidad y Normalización de Datos

### 4.1 Desacoplamiento semántico de columnas en la ingesta (`brand` vs `category`, `model` vs `submodel`)
- **Situación actual:** Por compatibilidad con el formato histórico de extracción, `upload-json` mapea la columna `Categoría` simultáneamente a `products.brand` y `products.category`, y asigna la columna `Modelo` tanto a `products.name` como a `products.submodel` (incluso cuando existe un campo `Submodelo` en la interfaz TypeScript, este no se persiste por separado en el objeto `productData`). Como consecuencia:
  - `products.category` almacena el nombre de la marca en lugar de la categoría del vehículo.
  - Cuando la fuente no separa modelo y versión, `submodel` queda con exactamente el mismo texto que `model`.
- **Recomendación:**
  1. Actualizar el mapeador de `upload-json` para aceptar encabezados canónicos claros (`brand`/`Marca`, `model`/`Modelo Principal`, `submodel`/`Versión`, `tipo_vehiculo`/`Segmento`), manteniendo alias retrocompatibles con los CSV actuales.
  2. Permitir `submodel = 'Versión Base'` o `NULL` controlado cuando un vehículo tenga versión única, evitando duplicar el nombre del modelo.
  3. Unificar `category` y `tipo_vehiculo` en un único concepto de segmento normalizado.

### 4.2 Diccionario Maestro de Marcas, Modelos y Detección de Anomalías
- **Situación observada en datos reales de mercado:** Los portales automotrices suelen introducir variaciones textuales para un mismo producto:
  - Prefijos comerciales temporales: `"CS15"` vs `"NUEVO CS15"`, `"T90"` vs `"All new T90"`, `"Poer"` vs `"Nueva Poer"`, `"D1"` vs `"NEW D1"`.
  - Diferencias de formato: `"4x4"` vs `"4×4"` (símbolo multiplicación Unicode), puntos finales (`"Diesel."`), mayúsculas/minúsculas (`"Hunter"` vs `"HUNTER"`).
  - Errores humanos en planillas Excel: el arrastre accidental de celdas (*auto-fill*) puede transformar versiones reales como `"PREMIUM SPORT 3.3"` o `"4×4"` en decenas de versiones inexistentes (`3.4`, `3.5`... `3.30` o `4×5`... `4×17`).
- **Recomendación:**
  1. Crear tablas de catálogo y alias (`canonical_brands`, `canonical_models`, `model_aliases`) para mapear automáticamente variantes comerciales hacia una única familia de modelo.
  2. Incorporar un **validador heurístico pre-carga** que alerte cuando:
     - Aparezcan más de 5 versiones nuevas de un mismo modelo con numeración secuencial correlativa (detección automática de *Excel auto-fill*).
     - Un modelo nuevo difiera de uno existente únicamente por las palabras `NEW`, `NUEVO`, `NUEVA` o `ALL NEW`.
     - Un registro venga con `tipo_vehiculo` vacío (`NULL`), impidiendo que quede invisible al filtrar por segmento.

### 4.3 Idempotencia en `price_data` (Prevención de precios duplicados por fecha)
- **Situación actual:** La tabla `products` realiza `UPSERT` usando `onConflict: 'id_base'`, pero `price_data` ejecuta un `INSERT` simple en cada carga. Si un operador carga dos veces el mismo archivo de una fecha determinada, los registros de precios se duplican, distorsionando conteos y promedios.
- **Recomendación:**
  1. Definir una clave única de negocio en `price_data`:
     ```sql
     CREATE UNIQUE INDEX IF NOT EXISTS uq_price_data_product_date_ctx
       ON public.price_data (product_id, (date::date), COALESCE(ctx_precio, 'default'));
     ```
  2. Cambiar `.insert(chunk)` por `.upsert(chunk, { onConflict: 'product_id,date,ctx_precio' })` en `upload-json`.
  3. Añadir restricciones de integridad numérica: `CHECK (price > 0)` y `CHECK (bono_num IS NULL OR bono_num >= 0)`.

### 4.4 Estandarización del tipo de fecha (`date` vs `timestamptz`)
- **Situación actual:** `upload-json` envía `new Date(fecha).toISOString()` al campo `price_data.date`, mientras que distintas consultas comparan cadenas `YYYY-MM-DD`. Mantener `price_data.date` estrictamente como tipo `DATE` (`YYYY-MM-DD` sin zona horaria) evita desfases de un día (UTC vs UTC-3/UTC-4) al agrupar por mes o semana.

---

## 5. Pilar 3: Escalabilidad y Rendimiento Analítico

### 5.1 Mover agregaciones desde memoria (Deno / Browser) hacia PostgreSQL (Vistas Materializadas y RPCs)
- **Situación actual (Cuello de botella principal a futuro):**
  - `get-analytics`, `get-destacados` y `get-insights` utilizan un bucle `fetchAll` que descarga en lotes de 1.000 filas **toda la tabla `price_data`** hacia la memoria de la Edge Function para calcular promedios, medianas, cuartiles, variaciones por marca y series de volatilidad en TypeScript.
  - De forma similar, [`PriceEvolutionChart.tsx`](../src/components/PriceEvolutionChart.tsx) y [`Compare.tsx`](../src/pages/Compare.tsx) consultan `price_data` directamente desde el cliente React y agrupan en el navegador.
- **Límite de escala:** Con 5.000–20.000 filas el tiempo de respuesta es aceptable (0,5–2 s). Sin embargo, con monitoreo diario de ~500 versiones durante 2 años (~365.000 filas), transferir y procesar cientos de miles de objetos JSON por petición provocará:
  - Exceso del límite de memoria de Supabase Edge Functions (150 MB) y *cold-start timeouts*.
  - Alto consumo de ancho de banda (*Database Egress*) en el plan de Supabase.
- **Recomendación arquitectónica:**
  1. Crear **Vistas Materializadas** en PostgreSQL para las consultas más frecuentes:
     - `mv_latest_prices`: último precio vigente, precio lista y bono por `product_id` (usando `DISTINCT ON (product_id) ... ORDER BY product_id, date DESC`).
     - `mv_monthly_brand_metrics`: precio promedio, mínimo, máximo, conteo de versiones y descuento promedio agrupado por `(mes, brand, tipo_vehiculo)`.
     - `mv_product_price_series`: serie pre-agregada por semana y mes para `PriceEvolutionChart`.
  2. Refrescar las vistas materializadas automáticamente al terminar `upload-json`:
     ```sql
     REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_latest_prices;
     REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_monthly_brand_metrics;
     ```
  3. Reemplazar el barrido en memoria de `get-analytics` por llamadas RPC SQL (`PERCENTILE_CONT(0.5)`, `STDDEV`, `AVG`), reduciendo la latencia del Dashboard a **menos de 50 ms** incluso con millones de registros históricos.

### 5.2 Unificación de caché de filtros en el Frontend
- **Situación actual:** `Compare.tsx` y `PriceEvolution.tsx` utilizan el hook [`useInterconnectedFilters.ts`](../src/hooks/useInterconnectedFilters.ts) con prefijos de `queryKey` distintos (`"compare"`, `"evolution"`), mientras que [`Dashboard.tsx`](../src/pages/Dashboard.tsx) declara sus propias consultas `useQuery` para `tiposVehiculo`, `brands`, `models` y `submodels`.
- **Recomendación:** Unificar las tres páginas bajo `useInterconnectedFilters` compartiendo la caché base del catálogo de productos en React Query (`staleTime: 10 * 60 * 1000`), eliminando consultas repetidas a `products` al cambiar de pestaña.

### 5.3 Caché en servidor y resiliencia del servicio de Tasas de Cambio
- **Situación actual:** [`CurrencyContext.tsx`](../src/contexts/CurrencyContext.tsx) consulta `https://open.er-api.com/v6/latest/CLP` al montar la aplicación, y mientras `loadingRates` es `true`, `formatPrice` retorna `'...'` incluso cuando la moneda seleccionada por defecto es `CLP` (`CLP = 1`).
- **Recomendación:**
  1. Si `currency === 'CLP'`, formatear el precio de inmediato sin esperar la respuesta HTTP externa.
  2. Almacenar las tasas de cambio diarias en una tabla `public.exchange_rates` en Supabase (incluyendo soporte nativo para **UF — Unidad de Fomento**, muy relevante en el mercado automotriz y de flotas en Chile), actualizada una vez al día mediante `pg_cron`.

---

## 6. Pilar 4: Pipeline de Ingesta y Automatización

### 6.1 Modo de Previsualización (*Dry-Run*) y Soporte Directo de Excel (`.xlsx`) en `/upload`
- **Situación actual:** `/upload` exige convertir previamente archivos Excel a CSV y envía los datos directamente a procesamiento en base de datos.
- **Recomendación:**
  1. Incorporar lectura directa de `.xlsx` y validación previa en pantalla antes de confirmar la carga.
  2. Mostrar un reporte *Dry-Run* al administrador: *"Se actualizarán 215 versiones existentes, se crearán 4 versiones nuevas, 2 filas presentan alertas de variación > 35% y 0 filas tienen campos obligatorios vacíos"*.

### 6.2 Procesamiento Asíncrono Basado en Colas para Lotes Grandes
- **Situación actual:** `upload-json` ejecuta `await processBackground(...)` de manera síncrona antes de responder al navegador para evitar que el worker serverless se detenga a mitad de proceso. Si un archivo supera las ~30.000 filas, la petición HTTP puede cortar por *Gateway Timeout*.
- **Recomendación:** Subir el archivo bruto a un bucket privado `raw-uploads` en Supabase Storage y procesarlo en segundo plano mediante `EdgeRuntime.waitUntil(...)` o **Supabase Queues (`pgmq`)**, mientras la interfaz `/upload` monitorea el progreso real de `scraping_jobs` mediante **Supabase Realtime** en lugar de *polling*.

### 6.3 API de Ingesta Automatizada para Scrapers
- **Recomendación:** Habilitar una Edge Function `ingest-webhook` autenticada por HMAC o API Key rotativa para conectar directamente los bots de *web scraping* (Playwright / Python) en ejecución programada (diaria o semanal), eliminando la carga manual de CSVs.

---

## 7. Pilar 5: Evolución del Motor de Exportación (Excel y PowerPoint)

### 7.1 Aprovechamiento de plantillas PPT especializadas
- **Situación actual:** En [`api/`](../api/) existen los módulos especializados [`generate-ppt-compare.py`](../api/generate-ppt-compare.py) y [`generate-ppt-evolution.py`](../api/generate-ppt-evolution.py), pero [`src/lib/exportPages.ts`](../src/lib/exportPages.ts) envía todas las solicitudes al endpoint general `/api/generate-ppt`.
- **Recomendación:** Enrutar `exportCompareDataPPT` hacia `/api/generate-ppt-compare` y `exportPriceEvolutionDataPPT` hacia `/api/generate-ppt-evolution` tras validar sus contratos de payload, y agregar también un botón de exportación ejecutiva en la vista **Oportunidades & Alertas (`/insights`)**.

### 7.2 Compatibilidad tipográfica multiplataforma y Branding configurable
- **Situación actual:** Los generadores Python asignan la fuente `"Avenir Medium"`, disponible por defecto en macOS pero ausente en la mayoría de instalaciones estándar de Windows/Office (donde Office sustituye la fuente al abrir el documento). Además, el logo y fondo de portada están codificados en Base64 dentro de `api/ppt_assets.py`.
- **Recomendación:**
  1. Utilizar una fuente universalmente instalada en Windows y macOS (ej. `Calibri`, `Segoe UI` o `Arial`) o embeber la fuente corporativa en una plantilla maestra `.pptx` base.
  2. Permitir que el administrador suba el logo corporativo y defina los colores primarios de los reportes desde `/admin` (guardándolos en Supabase Storage / tabla `app_settings`).

---

## 8. Pilar 6: Nuevas Funcionalidades de Producto y UX

1. **Filtro explícito por Contexto de Precio (`ctx_precio`):**
   - En el sector automotriz conviven distintos precios para una misma versión en el mismo día (*Precio de Lista*, *Precio con Bono Todo Medio de Pago*, *Precio con Bono Financiamiento Marca*). Exponer `ctx_precio` como selector principal en `DashboardFilters` permitirá comparar condiciones comerciales homogéneas y evitará promediar precios con y sin financiamiento inteligente.
2. **Estado de Filtros en la URL (*Deep Linking*):**
   - Sincronizar los filtros activos con `URLSearchParams` (ej. `/compare?brand=Toyota,Ford&tipo=Pickup`) para que los analistas puedan copiar y compartir enlaces exactos por correo, Slack o Teams.
3. **Motor de Alertas Proactivas de Competencia:**
   - Permitir que cada usuario configure reglas de monitoreo sobre marcas o segmentos (ej. *"Notificar por email cuando un competidor reduzca su precio > 3% o lance una versión `nuevo` en el segmento SUV"*) evaluadas automáticamente tras cada ingesta.
4. **Conexión real de Suscripciones y Gestión de Usuarios en `/admin`:**
   - Actualmente [`Subscription.tsx`](../src/pages/Subscription.tsx) y [`Admin.tsx`](../src/pages/Admin.tsx) leen planes desde constantes locales (`MOCK_PLANS` expresados en `MXN`) en vez de consultar la tabla `public.subscription_plans`. Se recomienda:
     - Conectar ambas vistas a `public.subscription_plans` y homologar la moneda comercial (CLP o USD).
     - Incorporar en `/admin` creación/invitación directa de usuarios (`supabase.auth.admin.inviteUserByEmail` vía Edge Function) y una bitácora de auditoría (`audit_logs`).
5. **Ficha Detallada por Vehículo (*Drill-Down Modal/Page*):**
   - Al hacer clic sobre cualquier fila de `ModelsTable` o burbuja del gráfico de posicionamiento, abrir una ficha lateral con su curva histórica individual de precio lista vs. precio con bono, historial de estados (`nuevo` → `vigente` → `inactivo`) y enlace directo a la fuente (`modelo_url`).

---

## 9. Pilar 7: Calidad de Código, Testing, CI/CD y Observabilidad

1. **Sincronización automatizada de tipos Supabase y TypeScript estricto:**
   - Añadir un script `"db:types": "supabase gen types typescript --project-id $PROJECT_ID > src/integrations/supabase/types.ts"` para incluir tablas como `brand_logos` y `saved_queries` sin recurrir a conversiones `as any`, y habilitar progresivamente `"strict": true` en [`tsconfig.json`](../tsconfig.json).
2. **Pruebas Automatizadas (Vitest + Playwright):**
   - **Unitarias (Vitest):** Validar `parseFinancialNumber`, cálculos de variación porcentual, descuentos sobre precio lista, agrupación temporal (día/semana/mes) y conversión de divisas.
   - **End-to-End (Playwright):** Flujo crítico de login, aplicación de filtros en cascada, comparador y descarga de Excel.
3. **Integración Continua (GitHub Actions):**
   - Configurar `.github/workflows/ci.yml` en el repositorio del cliente para ejecutar `npm ci`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en cada Pull Request antes de desplegar a producción.
4. **Observabilidad y Telemetría:**
   - Integrar **Sentry** en el frontend React y en las Edge Functions para capturar excepciones en tiempo real, junto con alertas de latencia o fallos en trabajos de `scraping_jobs`.

---

## 10. Matriz Priorizada de Implementación (Roadmap Sugerido)

| Fase | Iniciativa | Pilar | Impacto | Esfuerzo | Prioridad |
|---|---|---|---|---|---|
| **Fase 1 (Mes 1)** | Validar JWT + `is_admin()` / `has_active_subscription()` en todas las Edge Functions y restringir CORS | Seguridad | Alto | Bajo | **Crítica** |
| **Fase 1 (Mes 1)** | Índice único en `price_data` (`UPSERT` idempotente) y tipo `DATE` estricto | Datos | Alto | Bajo | **Crítica** |
| **Fase 1 (Mes 1)** | No bloquear formato `CLP` mientras cargan tasas externas + soporte de **UF** | UX / Finanzas | Medio | Bajo | **Alta** |
| **Fase 1 (Mes 1)** | Pipeline CI en GitHub Actions (`lint` + `tsc` + `build`) y regeneración de `types.ts` | Calidad | Medio | Bajo | **Alta** |
| **Fase 2 (Mes 2)** | Vistas Materializadas (`mv_latest_prices`, `mv_monthly_brand_metrics`) + RPCs SQL para `get-analytics` | Escalabilidad | Muy Alto | Medio | **Alta** |
| **Fase 2 (Mes 2)** | Normalización de contrato `upload-json` (`brand`/`model`/`submodel`) + tabla de alias y detector de *auto-fill* | Datos | Alto | Medio | **Alta** |
| **Fase 2 (Mes 2)** | Selector global de Contexto de Precio (`ctx_precio`: Lista vs. Todo Medio vs. Financiamiento) | Producto | Alto | Medio | **Alta** |
| **Fase 3 (Mes 3)** | Previsualización *Dry-Run* en `/upload`, soporte `.xlsx` directo y procesamiento por colas (`pgmq`) | Ingesta | Alto | Medio | **Media** |
| **Fase 3 (Mes 3)** | Conectar plantillas PPT especializadas (`compare`/`evolution`) y branding configurable desde `/admin` | Reportería | Medio | Medio | **Media** |
| **Fase 3 (Mes 3)** | Sincronización de filtros en URL (*deep linking*) y unificación de `useInterconnectedFilters` | UX | Medio | Bajo | **Media** |
| **Fase 4 (Mes 4+)** | Alertas automáticas por email ante cambios de precios de competencia + ficha *drill-down* por versión | Producto | Alto | Alto | **Evolutiva** |
| **Fase 4 (Mes 4+)** | Conectar `Subscription.tsx` y `Admin.tsx` a `subscription_plans`, invitación de usuarios y `audit_logs` | Administración | Medio | Medio | **Evolutiva** |
