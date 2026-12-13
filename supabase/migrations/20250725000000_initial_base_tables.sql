-- ============================================================================
-- Migración inicial base: Tablas principales de PricingEngine
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabla de productos (catálogo maestro de vehículos / versiones)
CREATE TABLE IF NOT EXISTS public.products (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  brand text NOT NULL,
  category text NOT NULL,
  model text NOT NULL,
  name text NOT NULL,
  submodel text,
  id_base text UNIQUE,
  tipo_vehiculo text,
  estado text DEFAULT 'vigente',
  image_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 2. Tabla de histórico de precios
CREATE TABLE IF NOT EXISTS public.price_data (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  product_id text NOT NULL,
  price bigint NOT NULL,
  date date NOT NULL,
  store text NOT NULL DEFAULT 'web',
  uid text,
  ctx_precio text,
  precio_num bigint,
  precio_lista_num bigint,
  bono_num bigint,
  precio_texto text,
  fuente_texto_raw text,
  modelo_url text,
  archivo_origen text,
  url text,
  timestamp_data timestamptz,
  created_at timestamptz DEFAULT now()
);

-- 3. Tabla de trabajos de carga / procesamiento
CREATE TABLE IF NOT EXISTS public.scraping_jobs (
  id text PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'running', 'completed', 'error', 'failed')),
  total_products integer DEFAULT 0,
  completed_products integer DEFAULT 0,
  results jsonb,
  error_message text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  completed_at timestamptz
);

-- 4. Tabla de perfiles de usuario
CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id text PRIMARY KEY,
  email text NOT NULL,
  name text NOT NULL,
  role text DEFAULT 'user',
  is_active boolean DEFAULT true,
  subscription_plan text,
  subscription_status text DEFAULT 'cancelled',
  subscription_expires_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 5. Tabla de búsquedas / filtros guardados por usuario
CREATE TABLE IF NOT EXISTS public.saved_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  name text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  context text NOT NULL DEFAULT 'general',
  created_at timestamptz DEFAULT now()
);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scraping_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_queries ENABLE ROW LEVEL SECURITY;

-- Políticas básicas iniciales (refinadas en migraciones posteriores)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'products' AND policyname = 'Authenticated users can read products') THEN
    CREATE POLICY "Authenticated users can read products" ON public.products FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'price_data' AND policyname = 'Authenticated users can read price data') THEN
    CREATE POLICY "Authenticated users can read price data" ON public.price_data FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'scraping_jobs' AND policyname = 'Authenticated users can read scraping_jobs') THEN
    CREATE POLICY "Authenticated users can read scraping_jobs" ON public.scraping_jobs FOR SELECT TO authenticated USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'saved_queries' AND policyname = 'Users manage own saved queries') THEN
    CREATE POLICY "Users manage own saved queries" ON public.saved_queries FOR ALL TO authenticated
      USING (auth.uid()::text = user_id)
      WITH CHECK (auth.uid()::text = user_id);
  END IF;
END $$;
