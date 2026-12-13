# 02 — Despliegue en Producción y Servicios de Exportación

Esta guía explica cómo publicar **PricingEngine** en producción y cómo funcionan los servicios que generan los reportes **Excel (`.xlsx`)** y **PowerPoint (`.pptx`)**.

---

## Opción Recomendada: Vercel (Frontend + Exportación Python en un solo despliegue)

El repositorio está preparado para que **Vercel** despliegue automáticamente tanto la aplicación React/Vite como las funciones Serverless en Python de [`api/`](../api/).

### Pasos de despliegue

1. Sube este repositorio a tu propia cuenta de **GitHub**, **GitLab** o **Bitbucket**.
2. Ingresa a [https://vercel.com/](https://vercel.com/), pulsa **Add New → Project** e importa tu repositorio.
3. Verifica la configuración detectada:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. En **Settings → Environment Variables**, agrega las variables de tu proyecto Supabase:
   | Variable | Valor | Requerida |
   |---|---|---|
   | `VITE_SUPABASE_URL` | `https://TU_PROJECT_ID.supabase.co` | Sí |
   | `VITE_SUPABASE_ANON_KEY` | Tu clave pública `anon` de Supabase | Sí |
   | `VITE_EXPORT_API_URL` | *(dejar vacía en Vercel)* | No |
5. Pulsa **Deploy**.

### ¿Cómo funcionan las descargas de Excel y PowerPoint?

- Las rutas `/api/generate-excel` y `/api/generate-ppt` se construyen automáticamente desde [`api/generate-excel.py`](../api/generate-excel.py), [`api/generate-ppt.py`](../api/generate-ppt.py) y [`api/requirements.txt`](../api/requirements.txt) (`openpyxl` y `python-pptx`).
- El archivo [`vercel.json`](../vercel.json) ya excluye `/api/*` de la regla SPA (`"source": "/((?!api/).*)"`) para que React Router no intercepte las peticiones de exportación.
- **No dependen de ningún servidor externo ni de credenciales adicionales.**

---

## Desarrollo Local (`npm run dev`)

Cuando ejecutas `npm run dev`:
- Las funciones Python de `/api/*` no se ejecutan mediante Vite (solo existen en Vercel CLI o en producción).
- **Excel (`.xlsx`):** Tanto el Dashboard/Tabla de Modelos (`src/lib/exportUtils.ts`) como Comparar/Evolución (`src/lib/exportPages.ts`) incluyen un **fallback automático en el navegador** usando `xlsx-populate`, por lo que las descargas de Excel funcionan localmente sin levantar Python (en modo fallback se exportan tablas formateadas, sin gráficos nativos de Excel).
- **PowerPoint (`.pptx`):** Requiere el runtime de Python. Para probarlo localmente puedes usar Vercel CLI:
  ```bash
  npx vercel dev
  ```

---

## Alternativa: Despliegue Fuera de Vercel (AWS, Render, Docker, Netlify, etc.)

Si decides alojar el frontend en otro proveedor distinto a Vercel:
1. Publica la carpeta `dist/` (resultado de `npm run build`) en tu hosting estático.
2. Si deseas conservar los reportes **PowerPoint (`.pptx`)** y **Excel con gráficos nativos**, despliega la carpeta [`api/`](../api/) en un servidor Python (usando `api/requirements.txt`) que exponga `POST /api/generate-excel` y `POST /api/generate-ppt` con CORS habilitado.
3. Configura en el frontend la variable de entorno:
   ```env
   VITE_EXPORT_API_URL=https://tu-servicio-exportaciones.com
   ```
   Si no configuras esa variable, las descargas de **Excel** seguirán funcionando automáticamente mediante el fallback en navegador.

---

## Personalización de Branding en Reportes PPT (Opcional)

Las presentaciones PowerPoint generadas por Python utilizan los colores y recursos gráficos en base64 definidos en:
- [`api/ppt_shared.py`](../api/ppt_shared.py) — paleta institucional y tipografía.
- [`api/ppt_assets.py`](../api/ppt_assets.py) — logo y fondo embebidos en las diapositivas.

Y los logos/favicons web se reemplazan directamente en la carpeta [`public/`](../public/).
