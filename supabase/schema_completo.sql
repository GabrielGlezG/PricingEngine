-- ============================================================================
-- PRICING ENGINE — ESQUEMA CONSOLIDADO COMPLETO (SUPABASE / POSTGRESQL)
-- ============================================================================
-- Ejecuta este archivo completo en el SQL Editor de tu proyecto Supabase
-- para inicializar todas las tablas, índices, triggers, storage, políticas RLS
-- y funciones RPC desde cero. Es idempotente (puede ejecutarse más de una vez).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLAS DE NEGOCIO
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.products (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  brand text NOT NULL,
  category text NOT NULL,
  model text NOT NULL,
  name text NOT NULL,
  submodel text,
  id_base text UNIQUE,
  tipo_vehiculo text,
  estado text DEFAULT 'vigente' CHECK (estado IN ('nuevo', 'vigente', 'inactivo')),
  image_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

COMMENT ON COLUMN public.products.estado IS 'Estado del producto: nuevo, vigente, o inactivo';

CREATE TABLE IF NOT EXISTS public.price_data (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  product_id text NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.scraping_jobs (
  id text PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'running', 'completed', 'completed_with_errors', 'error', 'failed')),
  total_products integer DEFAULT 0,
  completed_products integer DEFAULT 0,
  results jsonb,
  error_message text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.brand_logos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_name text NOT NULL UNIQUE,
  image_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ----------------------------------------------------------------------------
-- 2. TABLAS DE USUARIOS, ROLES, PREFERENCIAS Y SUSCRIPCIONES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_roles (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now()
);

INSERT INTO public.user_roles (id, name, description) VALUES
  ('admin', 'Administrador', 'Acceso completo al sistema y carga de datos'),
  ('user', 'Usuario', 'Acceso al análisis sujeto a suscripción activa')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id text PRIMARY KEY,
  email text NOT NULL,
  name text NOT NULL,
  role text DEFAULT 'user' REFERENCES public.user_roles(id),
  is_active boolean DEFAULT true,
  subscription_plan text,
  subscription_status text DEFAULT 'cancelled',
  subscription_expires_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.saved_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  name text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  context text NOT NULL DEFAULT 'general',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text,
  price_monthly integer NOT NULL DEFAULT 0,
  price_yearly integer NOT NULL DEFAULT 0,
  features jsonb DEFAULT '[]'::jsonb,
  stripe_price_id_monthly text,
  stripe_price_id_yearly text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

INSERT INTO public.subscription_plans (id, name, description, price_monthly, price_yearly, features, is_active) VALUES
  ('free', 'Plan Gratuito', 'Funcionalidades básicas', 0, 0, '["Acceso limitado al dashboard"]'::jsonb, true),
  ('basic', 'Plan Básico', 'Análisis estándar', 99, 990, '["Dashboard básico", "Soporte por email"]'::jsonb, true),
  ('premium', 'Plan Premium', 'Acceso completo a todas las funcionalidades', 199, 1990, '["Dashboard completo", "Comparador", "Evolución de precios", "Exportación Excel y PPT"]'::jsonb, true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  plan_id text REFERENCES public.subscription_plans(id),
  status text NOT NULL DEFAULT 'active',
  billing_cycle text DEFAULT 'monthly',
  current_period_start timestamptz DEFAULT now(),
  current_period_end timestamptz,
  stripe_subscription_id text UNIQUE,
  stripe_customer_id text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  subscription_id uuid REFERENCES public.user_subscriptions(id) ON DELETE SET NULL,
  amount integer NOT NULL,
  currency text DEFAULT 'USD',
  status text NOT NULL,
  stripe_payment_intent_id text UNIQUE,
  stripe_invoice_id text,
  created_at timestamptz DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. ÍNDICES DE RENDIMIENTO
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_id_base ON public.products(id_base);
CREATE INDEX IF NOT EXISTS idx_products_tipo_vehiculo ON public.products(tipo_vehiculo);

CREATE INDEX IF NOT EXISTS idx_price_data_product_id ON public.price_data(product_id);
CREATE INDEX IF NOT EXISTS idx_price_data_date ON public.price_data(date DESC);
CREATE INDEX IF NOT EXISTS idx_price_data_ctx_precio ON public.price_data(ctx_precio);
CREATE INDEX IF NOT EXISTS idx_price_data_uid ON public.price_data(uid);

CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON public.user_profiles(role);
CREATE INDEX IF NOT EXISTS idx_user_profiles_active ON public.user_profiles(is_active);
CREATE INDEX IF NOT EXISTS idx_user_profiles_subscription_status ON public.user_profiles(subscription_status);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_expires ON public.user_subscriptions(current_period_end);

-- ----------------------------------------------------------------------------
-- 4. FUNCIONES AUXILIARES Y TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_products_updated_at ON public.products;
CREATE TRIGGER update_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_scraping_jobs_updated_at ON public.scraping_jobs;
CREATE TRIGGER update_scraping_jobs_updated_at
  BEFORE UPDATE ON public.scraping_jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER update_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_brand_logos_updated_at ON public.brand_logos;
CREATE TRIGGER update_brand_logos_updated_at
  BEFORE UPDATE ON public.brand_logos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Función para verificar rol admin (SECURITY DEFINER evita recursión RLS)
CREATE OR REPLACE FUNCTION public.is_admin(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT (role = 'admin' AND COALESCE(is_active, true) = true)
    INTO v_is_admin
  FROM public.user_profiles
  WHERE user_id = p_user_id::text;

  RETURN COALESCE(v_is_admin, false);
END;
$$;

-- Función para verificar suscripción activa
CREATE OR REPLACE FUNCTION public.has_active_subscription(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active boolean := false;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT (
    role = 'admin'
    OR (
      subscription_status = 'active'
      AND (subscription_expires_at IS NULL OR subscription_expires_at > now())
    )
  )
    INTO v_active
  FROM public.user_profiles
  WHERE user_id = p_user_id::text;

  RETURN COALESCE(v_active, false);
END;
$$;

-- Crear perfil automáticamente cuando se registra un usuario en Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (user_id, email, name, role, is_active, subscription_status)
  VALUES (
    NEW.id::text,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.email, 'Usuario'),
    'user',
    true,
    'cancelled'
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Utilidad para promover el primer usuario administrador desde el SQL Editor
CREATE OR REPLACE FUNCTION public.make_user_admin(p_user_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id text;
BEGIN
  SELECT id::text INTO v_user_id FROM auth.users WHERE email = p_user_email;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Usuario con email % no encontrado en auth.users', p_user_email;
  END IF;

  INSERT INTO public.user_profiles (user_id, email, name, role, is_active, subscription_status)
  VALUES (v_user_id, p_user_email, split_part(p_user_email, '@', 1), 'admin', true, 'active')
  ON CONFLICT (user_id) DO UPDATE
    SET role = 'admin',
        is_active = true,
        subscription_status = 'active',
        updated_at = now();
END;
$$;

-- Solo permitir ejecutar make_user_admin desde SQL Editor / service_role
REVOKE ALL ON FUNCTION public.make_user_admin(text) FROM PUBLIC, anon, authenticated;

-- Función de insights automáticos
CREATE OR REPLACE FUNCTION public.generate_automatic_insights()
RETURNS TABLE (
  insight_type text,
  title text,
  description text,
  data jsonb,
  priority integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH quarterly_changes AS (
    SELECT
      p.brand,
      AVG(CASE WHEN pd.date >= date_trunc('quarter', CURRENT_DATE) THEN pd.price END) AS current_avg,
      AVG(CASE WHEN pd.date >= date_trunc('quarter', CURRENT_DATE) - interval '3 months'
               AND pd.date < date_trunc('quarter', CURRENT_DATE) THEN pd.price END) AS previous_avg
    FROM public.products p
    JOIN public.price_data pd ON p.id = pd.product_id
    WHERE pd.date >= date_trunc('quarter', CURRENT_DATE) - interval '3 months'
    GROUP BY p.brand
    HAVING COUNT(*) > 5
  )
  SELECT
    'price_trend'::text,
    'Cambios de precio por marca este trimestre'::text,
    (qc.brand || ' cambió ' ||
      CASE WHEN qc.current_avg > qc.previous_avg
        THEN '+' || ROUND(((qc.current_avg - qc.previous_avg) / qc.previous_avg * 100)::numeric, 1) || '%'
        ELSE ROUND(((qc.current_avg - qc.previous_avg) / qc.previous_avg * 100)::numeric, 1) || '%'
      END || ' promedio este trimestre')::text,
    jsonb_build_object(
      'brand', qc.brand,
      'change_percent', ROUND(((qc.current_avg - qc.previous_avg) / qc.previous_avg * 100)::numeric, 2),
      'current_avg', ROUND(qc.current_avg::numeric, 0),
      'previous_avg', ROUND(qc.previous_avg::numeric, 0)
    ),
    1::integer
  FROM quarterly_changes qc
  WHERE qc.current_avg IS NOT NULL AND qc.previous_avg IS NOT NULL AND qc.previous_avg > 0
  ORDER BY ABS((qc.current_avg - qc.previous_avg) / qc.previous_avg) DESC
  LIMIT 3;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_subscription(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_automatic_insights() TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) Y POLÍTICAS DE SEGURIDAD
-- ----------------------------------------------------------------------------

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scraping_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_logos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_history ENABLE ROW LEVEL SECURITY;

-- Productos y precios: lectura autenticada (solo admins/service_role escriben)
DROP POLICY IF EXISTS "Authenticated users can read products" ON public.products;
CREATE POLICY "Authenticated users can read products"
  ON public.products FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage products" ON public.products;
CREATE POLICY "Admins manage products"
  ON public.products FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can read price data" ON public.price_data;
CREATE POLICY "Authenticated users can read price data"
  ON public.price_data FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage price data" ON public.price_data;
CREATE POLICY "Admins manage price data"
  ON public.price_data FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Trabajos de carga: solo admins
DROP POLICY IF EXISTS "Admins manage scraping jobs" ON public.scraping_jobs;
CREATE POLICY "Admins manage scraping jobs"
  ON public.scraping_jobs FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Logos de marcas: lectura pública
DROP POLICY IF EXISTS "Allow public read access to brand_logos" ON public.brand_logos;
CREATE POLICY "Allow public read access to brand_logos"
  ON public.brand_logos FOR SELECT USING (true);

-- Roles y planes: lectura autenticada
DROP POLICY IF EXISTS "Read user roles" ON public.user_roles;
CREATE POLICY "Read user roles"
  ON public.user_roles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read subscription plans" ON public.subscription_plans;
CREATE POLICY "Read subscription plans"
  ON public.subscription_plans FOR SELECT TO authenticated USING (true);

-- Perfiles de usuario: cada usuario lee su perfil; admins gestionan todos
DROP POLICY IF EXISTS "Users can read own profile" ON public.user_profiles;
CREATE POLICY "Users can read own profile"
  ON public.user_profiles FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.user_profiles;
CREATE POLICY "Users can insert own profile"
  ON public.user_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id AND role = 'user' AND subscription_status <> 'active');

DROP POLICY IF EXISTS "Users can update own safe profile fields" ON public.user_profiles;
CREATE POLICY "Users can update own safe profile fields"
  ON public.user_profiles FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id)
  WITH CHECK (
    auth.uid()::text = user_id
    AND role = (SELECT up.role FROM public.user_profiles up WHERE up.user_id = auth.uid()::text)
    AND subscription_status IS NOT DISTINCT FROM (SELECT up.subscription_status FROM public.user_profiles up WHERE up.user_id = auth.uid()::text)
    AND subscription_plan IS NOT DISTINCT FROM (SELECT up.subscription_plan FROM public.user_profiles up WHERE up.user_id = auth.uid()::text)
    AND subscription_expires_at IS NOT DISTINCT FROM (SELECT up.subscription_expires_at FROM public.user_profiles up WHERE up.user_id = auth.uid()::text)
  );

DROP POLICY IF EXISTS "Admins can manage all profiles" ON public.user_profiles;
CREATE POLICY "Admins can manage all profiles"
  ON public.user_profiles FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Búsquedas guardadas: cada usuario gestiona las suyas
DROP POLICY IF EXISTS "Users manage own saved queries" ON public.saved_queries;
CREATE POLICY "Users manage own saved queries"
  ON public.saved_queries FOR ALL TO authenticated
  USING (auth.uid()::text = user_id) WITH CHECK (auth.uid()::text = user_id);

-- Suscripciones e historial de pagos
DROP POLICY IF EXISTS "Users read own subscriptions" ON public.user_subscriptions;
CREATE POLICY "Users read own subscriptions"
  ON public.user_subscriptions FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Admins manage all subscriptions" ON public.user_subscriptions;
CREATE POLICY "Admins manage all subscriptions"
  ON public.user_subscriptions FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users read own payments" ON public.payment_history;
CREATE POLICY "Users read own payments"
  ON public.payment_history FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Admins manage all payments" ON public.payment_history;
CREATE POLICY "Admins manage all payments"
  ON public.payment_history FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. STORAGE BUCKET PARA LOGOS DE MARCAS
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public)
VALUES ('brand-logos', 'brand-logos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Allow public read access to brand-logos bucket" ON storage.objects;
CREATE POLICY "Allow public read access to brand-logos bucket"
  ON storage.objects FOR SELECT USING (bucket_id = 'brand-logos');

DROP POLICY IF EXISTS "Allow admins to manage brand-logos bucket" ON storage.objects;
CREATE POLICY "Allow admins to manage brand-logos bucket"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'brand-logos' AND public.is_admin())
  WITH CHECK (bucket_id = 'brand-logos' AND public.is_admin());
