# 03 — Manual de Operación y Carga de Datos

Esta guía describe cómo administrar usuarios, cargar datasets de precios y mantener los logos de marcas en **PricingEngine**.

---

## 1. Roles y Panel de Administración (`/admin`)

El sistema maneja dos roles definidos en `public.user_roles`:
- **`admin`:** Acceso total a todas las vistas, **Cargar Datos (`/upload`)** y **Admin (`/admin`)**. Siempre tiene acceso habilitado sin requerir suscripción.
- **`user`:** Acceso al **Dashboard (`/dashboard`)**, **Evolución de Precios (`/price-evolution`)**, **Comparar (`/compare`)** y **Oportunidades & Alertas (`/insights`)** siempre que tenga `subscription_status = 'active'` y fecha vigente (`subscription_expires_at` futura o nula).

Desde el panel **`/admin`** puedes:
1. Ver todos los usuarios registrados.
2. Cambiar el rol entre `user` y `admin`.
3. Asignar o extender una suscripción (`free`, `basic`, `premium`) indicando la duración en meses.
4. Cancelar el acceso de un usuario en cualquier momento.

---

## 2. Carga Masiva de Datos (`/upload`)

Solo los usuarios con rol **`admin`** pueden acceder a `/upload`.

### Formatos soportados
- **CSV** (delimitado por `,` o `;` — detección automática).
- **JSON** (arreglo de objetos).
- *(Nota: si tienes un archivo Excel `.xlsx`/`.xls`, expórtalo primero como CSV UTF-8).*

### Archivo de ejemplo
En este repositorio se incluye un archivo sintético de prueba con 5 filas ficticias:
- [`docs/plantilla_ejemplo_carga.csv`](plantilla_ejemplo_carga.csv)

Puedes subirlo directamente en `/upload` para validar que tu base de datos y Edge Function `upload-json` están funcionando correctamente.

### Diccionario de campos principales

| Columna CSV / JSON | Obligatoria | Descripción | Ejemplo |
|---|---|---|---|
| `Categoría` | Sí | Marca del fabricante (se almacena en `products.brand`) | `Toyota` |
| `Modelo Principal` | Sí | Familia o modelo principal (`products.model`) | `RAV4` |
| `Modelo` | Sí | Versión comercial específica (`products.submodel` y `products.name`) | `2.0 LE CVT` |
| `ID_Base` | Recomendada | Identificador único estable de la versión (si se omite, se autogenera) | `toyota\|rav4\|2.0-le-cvt` |
| `Tipo_Vehiculo` | Sí | Segmento utilizado en los filtros (`SUV`, `Sedán`, `Hatchback`, `Pickup`, `Camión`, `Eléctrico`, `Híbrido`, etc.) | `SUV` |
| `Fecha` | Sí | Fecha del registro de precio (`YYYY-MM-DD`) | `2026-01-15` |
| `precio_num` | Sí | Precio final de venta (acepta entero `21990000` o formato `21.990.000`) | `21990000` |
| `precio_lista_num` | Recomendada | Precio de lista oficial antes de bonos | `23490000` |
| `bono_num` | Recomendada | Monto de descuento/bono aplicado | `1500000` |
| `ctx_precio` | Recomendada | Contexto comercial del precio (ej. `todo_medio`, `financiamiento`, `lista`) | `financiamiento` |
| `Estado` | Opcional | Estado del modelo: `nuevo`, `vigente` o `inactivo` | `vigente` |
| `Modelo_URL` | Opcional | Enlace al sitio oficial del modelo | `https://ejemplo.cl/rav4` |
| `Archivo_Origen` | Opcional | Nombre de la fuente o lote de origen | `carga_enero.csv` |

> **Tip:** La Edge Function `upload-json` procesa los registros por lotes y registra el estado en la tabla `scraping_jobs`, visible en el historial de la propia pantalla `/upload`.

---

## 3. Monedas y Conversión en Vivo

El selector de moneda en la barra superior (`CLP`, `USD`, `GBP`, `JPY`, `CNY`) convierte los precios automáticamente usando las tasas públicas de `https://open.er-api.com/v6/latest/CLP`. Los precios base almacenados en la base de datos se expresan en CLP.

---

## 4. Precarga Opcional de Logos de Marcas

La aplicación ya muestra logos automáticamente desde CDNs públicos y, cuando despliegas la Edge Function `fetch-brand-logo`, los va cacheando en el bucket `brand-logos` de Supabase Storage.

Si deseas precargar masivamente los logos de todas las marcas presentes en tu tabla `products`:

1. Asegúrate de tener `VITE_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en tu archivo `.env` local.
2. Ejecuta:
   ```bash
   node scripts/uploadLogos.js
   ```
El script buscará el logo de cada marca, lo subirá al bucket `brand-logos` y registrará la URL pública en la tabla `brand_logos`.
