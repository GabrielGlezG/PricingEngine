import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency, CURRENCY_SYMBOLS } from "@/contexts/CurrencyContext";
import { fetchModelsData } from "@/lib/fetchModelsData";
import { useLastUpdate } from "@/contexts/LastUpdateContext";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InstitutionalHeader } from "@/components/InstitutionalHeader";
import { DataCard } from "@/components/DataCard";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DollarSign,
  Package,
  TrendingUp,
  BarChart3,
  Award,
  TrendingDown,
  Download,
  FileSpreadsheet,
  Presentation,
} from "lucide-react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip as ChartTooltip,
  Legend as ChartLegend,
  Filler,
} from "chart.js";
import { useState, useEffect, useMemo } from "react";
import { setDbLogos } from "@/lib/chartPlugins";
import { hslVar } from "@/lib/utils";
import { ModelsTable } from "@/components/ModelsTable";
import { useTheme } from "next-themes";
import { useBrandLogos } from "@/hooks/useBrandLogos";
import { BrandHeader } from "@/components/BrandHeader";
import { DashboardFilters } from "@/components/DashboardFilters";
import { exportDashboardToExcel, exportDashboardToPPT } from "@/lib/exportUtils";

import { MarketCompositionChart } from "@/components/dashboard/MarketCompositionChart";
import { PriceDistributionBySegmentChart } from "@/components/dashboard/PriceDistributionBySegmentChart";
import { PriceDistributionScatterChart } from "@/components/dashboard/PriceDistributionScatterChart";
import { PriceQuartilesChart } from "@/components/dashboard/PriceQuartilesChart";
import { BrandPriceRankingChart } from "@/components/dashboard/BrandPriceRankingChart";
import { BrandVariationsChart } from "@/components/dashboard/BrandVariationsChart";
import { VolatilityTimeSeriesChart } from "@/components/dashboard/VolatilityTimeSeriesChart";

// Register ChartJS components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  ChartTooltip,
  ChartLegend,
  Filler
);

// Set default chart colors based on theme
ChartJS.defaults.color = "hsl(var(--foreground))";

interface AnalyticsData {
  metrics: {
    total_models: number;
    total_model_families: number;
    total_brands: number;
    total_categories: number;
    avg_price: number;
    median_price: number;
    min_price: number;
    max_price: number;
    price_std_dev: number;
    price_range: number;
    variation_coefficient: number;
    lower_quartile: number;
    upper_quartile: number;
    current_scraping_date?: string;
    total_scraping_sessions?: number;
    avg_discount_pct?: number;
  };
  chart_data: {
    prices_by_brand: Array<{
      brand: string;
      avg_price: number;
      min_price: number;
      max_price: number;
      count: number;
      value_score: number;
      price_trend?: number;
    }>;
    prices_by_category: Array<{
      category: string;
      avg_price: number;
      min_price: number;
      max_price: number;
      count: number;
    }>;
    prices_by_segment_breakdown?: Record<string, Array<{ brand: string; avg_price: number; count: number }>>;
    models_by_category: Array<{ category: string; count: number }>;
    models_by_principal: Array<{
      brand: string;
      model_principal: string;
      count: number;
      avg_price: number;
      min_price: number;
      max_price: number;
    }>;
    price_distribution: Array<{ range: string; count: number }>;
    best_value_models: Array<{
      brand: string;
      name: string;
      category: string;
      price: number;
      value_rating: string;
    }>;
    top_5_expensive: Array<{ name: string; brand: string; price: number }>;
    bottom_5_cheap: Array<{ name: string; brand: string; price: number }>;
    brand_variations: Array<{
      brand: string;
      first_avg_price: number;
      last_avg_price: number;
      variation_percent: number;
      scraping_sessions: number;
      startDate?: string;
      endDate?: string;
    }>;
    monthly_volatility: {
      most_volatile: Array<{
        brand: string;
        model: string;
        name: string;
        avg_monthly_variation: number;
        data_points: number;
      }>;
    };
    volatility_timeseries: Array<{
      entity: string;
      score: number;
      data: Array<{ date: string; variation: number; avg_price: number }>;
    }>;
  };
  historical_data?: Array<{ date: string; price: number }>;
  applied_filters: {
    brand?: string;
    category?: string;
    model?: string;
    submodel?: string;
    date_from?: string;
    date_to?: string;
    ctx_precio?: string;
    priceRange?: string;
  };
  available_dates?: string[];
  generated_at: string;
}

export default function Dashboard() {
  const { formatPrice, currency, convertPrice } = useCurrency();
  const { setLastUpdate } = useLastUpdate();
  const { theme } = useTheme();

  const [chartKey, setChartKey] = useState(0);
  const [mounted, setMounted] = useState(false);

  // State for explicit chart text colors
  const [axisColor, setAxisColor] = useState(hslVar("--muted-foreground"));
  const [legendColor, setLegendColor] = useState(hslVar("--foreground"));

  const [activeTab, setActiveTab] = useState("general");
  const [selectedPriceSegment, setSelectedPriceSegment] = useState<string | "all">("all");

  // State for Volatility
  const [volatilityPeriod, setVolatilityPeriod] = useState<"total" | "month">("total");
  const [volatilityStartMonthId, setVolatilityStartMonthId] = useState<string>("");
  const [volatilityEndMonthId, setVolatilityEndMonthId] = useState<string>("");
  const [volatilityStartDate, setVolatilityStartDate] = useState<string>("all");
  const [volatilityEndDate, setVolatilityEndDate] = useState<string>("all");
  const { logos } = useBrandLogos();

  useEffect(() => {
    setDbLogos(logos);
  }, [logos]);

  // State for Price Variations
  const [variationPeriod, setVariationPeriod] = useState<"total" | "month">("total");
  const [variationStartMonthId, setVariationStartMonthId] = useState<string>("");
  const [variationEndMonthId, setVariationEndMonthId] = useState<string>("");
  const [variationStartDate, setVariationStartDate] = useState<string>("all");
  const [variationEndDate, setVariationEndDate] = useState<string>("all");

  const [filters, setFilters] = useState({
    tipoVehiculo: [] as string[],
    brand: [] as string[],
    model: [] as string[],
    submodel: [] as string[],
  });

  // Theme change effect
  useEffect(() => {
    ChartJS.defaults.color = hslVar("--foreground");
    setMounted(false);
    setChartKey((prev) => prev + 1);

    const isMobile = window.innerWidth < 768;
    const delay = isMobile ? 100 : 50;

    const timer = setTimeout(() => {
      setAxisColor(hslVar("--muted-foreground"));
      setLegendColor(hslVar("--foreground"));
      setMounted(true);
    }, delay);
    return () => clearTimeout(timer);
  }, [theme, currency]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const {
    data: analytics,
    isLoading,
    refetch,
    isRefetching,
    error: queryError,
  } = useQuery({
    queryKey: [
      "analytics",
      filters,
      volatilityPeriod,
      variationStartDate,
      variationEndDate,
      volatilityStartDate,
      volatilityEndDate,
      "v2",
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (Array.isArray(value) && value.length > 0) {
          value.forEach((v) => params.append(key, v));
        }
      });

      params.append("granularity", "month");

      if (volatilityStartDate !== "all") params.append("volatilityStartDate", volatilityStartDate);
      if (volatilityEndDate !== "all") params.append("volatilityEndDate", volatilityEndDate);

      if (variationStartDate !== "all") {
        params.append("variationStartDate", variationStartDate);
      }
      if (variationEndDate !== "all") {
        params.append("variationEndDate", variationEndDate);
      }

      const { data, error } = await supabase.functions.invoke("get-analytics", {
        body: { params: params.toString() },
      });

      if (error) {
        console.error("Edge function error:", error);
        throw error;
      }

      return data as AnalyticsData;
    },
    retry: (failureCount, error) => {
      console.error("Analytics query error:", error);
      return failureCount < 2;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
    placeholderData: (previousData) => previousData,
  });

  const getISOWeekNumber = (d: Date) => {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  };

  const getISOWeekDateRange = (year: number, week: number) => {
    const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
    const dow = simple.getUTCDay();
    const ISOweekStart = simple;
    if (dow <= 4) ISOweekStart.setUTCDate(simple.getUTCDate() - simple.getUTCDay() + 1);
    else ISOweekStart.setUTCDate(simple.getUTCDate() + 8 - simple.getUTCDay());
    const ISOweekEnd = new Date(ISOweekStart);
    ISOweekEnd.setUTCDate(ISOweekEnd.getUTCDate() + 6);
    return { start: ISOweekStart, end: ISOweekEnd };
  };

  // Group dates into Months and Weeks
  const { months, weeks } = useMemo(() => {
    if (!analytics?.available_dates) return { months: [], weeks: [] };

    const dates = analytics.available_dates.sort();
    const monthGroups: Record<string, string[]> = {};
    const weekGroups: Record<string, string[]> = {};

    dates.forEach((d) => {
      const dateObj = new Date(d);
      const monthKey = d.substring(0, 7);
      if (!monthGroups[monthKey]) monthGroups[monthKey] = [];
      monthGroups[monthKey].push(d);

      const weekNum = getISOWeekNumber(dateObj);
      const weekKey = `${dateObj.getFullYear()}-W${String(weekNum).padStart(2, "0")}`;

      if (!weekGroups[weekKey]) weekGroups[weekKey] = [];
      weekGroups[weekKey].push(d);
    });

    const validMonths = Object.entries(monthGroups)
      .filter(([_, d]) => d.length >= 1)
      .map(([key, d]) => {
        const dateObj = new Date(d[0]);
        const label = dateObj.toLocaleDateString("es-CL", {
          timeZone: "UTC",
          month: "long",
          year: "numeric",
        });
        const finalLabel = label.charAt(0).toUpperCase() + label.slice(1);
        return {
          id: key,
          label: finalLabel,
          dates: d,
        };
      })
      .sort((a, b) => b.id.localeCompare(a.id));

    const validWeeks = Object.entries(weekGroups)
      .filter(([_, d]) => d.length >= 1)
      .map(([key, d]) => {
        const [yearStr, weekStr] = key.split("-W");
        const range = getISOWeekDateRange(parseInt(yearStr), parseInt(weekStr));
        const min = range?.start
          ? new Date(range.start).toLocaleDateString("es-CL", {
              timeZone: "UTC",
              day: "2-digit",
              month: "2-digit",
            })
          : "";
        const max = range?.end
          ? new Date(range.end).toLocaleDateString("es-CL", {
              timeZone: "UTC",
              day: "2-digit",
              month: "2-digit",
            })
          : "";
        return {
          id: key,
          label: `Semana ${weekStr} (${min} - ${max})`,
          dates: d,
        };
      })
      .sort((a, b) => b.id.localeCompare(a.id));

    return { months: validMonths, weeks: validWeeks };
  }, [analytics?.available_dates ? analytics.available_dates.join(",") : ""]);

  // Variation period effects
  useEffect(() => {
    if (variationPeriod === "month") {
      if (months.length > 0) {
        if (!variationStartMonthId) setVariationStartMonthId(months[0].id);
        if (!variationEndMonthId) setVariationEndMonthId(months[0].id);
      }
    }
  }, [variationPeriod, months, variationStartMonthId, variationEndMonthId]);

  useEffect(() => {
    if (!analytics?.available_dates) return;

    if (variationPeriod === "total") {
      setVariationStartDate("all");
      setVariationEndDate("all");
      setVariationStartMonthId("");
      setVariationEndMonthId("");
    } else if (variationPeriod === "month") {
      const startGroup = months.find((m) => m.id === variationStartMonthId);
      const endGroup = months.find((m) => m.id === variationEndMonthId);

      if (startGroup) {
        setVariationStartDate(`${startGroup.id}-01`);
      }
      if (endGroup) {
        const [year, month] = endGroup.id.split("-");
        const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
        setVariationEndDate(`${endGroup.id}-${lastDay}`);
      }
    }
  }, [variationPeriod, variationStartMonthId, variationEndMonthId, months, analytics?.available_dates]);

  // Volatility period effects
  useEffect(() => {
    if (volatilityPeriod === "month") {
      if (months.length > 0) {
        if (!volatilityStartMonthId) setVolatilityStartMonthId(months[0].id);
        if (!volatilityEndMonthId) setVolatilityEndMonthId(months[0].id);
      }
    }
  }, [volatilityPeriod, months, volatilityStartMonthId, volatilityEndMonthId]);

  useEffect(() => {
    if (!analytics?.available_dates) return;

    if (volatilityPeriod === "total") {
      setVolatilityStartDate("all");
      setVolatilityEndDate("all");
      setVolatilityStartMonthId("");
      setVolatilityEndMonthId("");
    } else if (volatilityPeriod === "month") {
      const startGroup = months.find((m) => m.id === volatilityStartMonthId);
      const endGroup = months.find((m) => m.id === volatilityEndMonthId);

      if (startGroup) {
        setVolatilityStartDate(`${startGroup.id}-01`);
      }
      if (endGroup) {
        const [year, month] = endGroup.id.split("-");
        const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
        setVolatilityEndDate(`${endGroup.id}-${lastDay}`);
      }
    }
  }, [volatilityPeriod, volatilityStartMonthId, volatilityEndMonthId, months, analytics?.available_dates]);

  if (queryError) {
    console.error("Query error:", queryError);
  }

  // Update last update date
  useEffect(() => {
    const fetchLastUploadDate = async () => {
      const { data, error } = await supabase
        .from("price_data")
        .select("created_at")
        .order("created_at", { ascending: false })
        .limit(1);

      if (!error && data && data.length > 0 && data[0].created_at) {
        setLastUpdate(data[0].created_at);
      }
    };

    fetchLastUploadDate();
  }, [setLastUpdate]);

  const { data: tiposVehiculo } = useQuery({
    queryKey: ["tiposVehiculo"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("tipo_vehiculo")
        .not("tipo_vehiculo", "is", null)
        .order("tipo_vehiculo");

      if (error) throw error;
      return [...new Set(data.map((p) => p.tipo_vehiculo).filter(Boolean))] as string[];
    },
  });

  const { data: brands } = useQuery({
    queryKey: ["brands", filters.tipoVehiculo],
    queryFn: async () => {
      let query = supabase.from("products").select("brand").order("brand");

      if (filters.tipoVehiculo.length > 0) {
        query = query.in("tipo_vehiculo", filters.tipoVehiculo);
      }

      const { data, error } = await query;
      if (error) throw error;
      return [...new Set(data.map((item) => item.brand))].sort();
    },
  });

  const { data: models } = useQuery({
    queryKey: ["models", filters.brand, filters.tipoVehiculo],
    queryFn: async () => {
      let query = supabase.from("products").select("model, name, brand").order("model");

      if (filters.brand.length > 0) {
        query = query.in("brand", filters.brand);
      }
      if (filters.tipoVehiculo.length > 0) {
        query = query.in("tipo_vehiculo", filters.tipoVehiculo);
      }

      const { data, error } = await query;
      if (error) throw error;

      return Array.from(
        new Map(
          data.map((p) => [p.model, { model: p.model, name: p.name, brand: p.brand }])
        ).values()
      );
    },
  });

  const { data: submodels } = useQuery({
    queryKey: ["submodels", filters.brand, filters.model, filters.tipoVehiculo],
    queryFn: async () => {
      let query = supabase
        .from("products")
        .select("submodel, brand, model")
        .not("submodel", "is", null)
        .order("submodel");

      if (filters.brand.length > 0) {
        query = query.in("brand", filters.brand);
      }
      if (filters.model.length > 0) {
        query = query.in("model", filters.model);
      }
      if (filters.tipoVehiculo.length > 0) {
        query = query.in("tipo_vehiculo", filters.tipoVehiculo);
      }

      const { data, error } = await query;
      if (error) throw error;
      return [...new Set(data.map((p) => p.submodel).filter(Boolean))];
    },
  });

  // Auto-Cleanup Filters
  useEffect(() => {
    if (brands && filters.brand.length > 0) {
      const validBrands = filters.brand.filter((b) => brands.includes(b));
      if (validBrands.length !== filters.brand.length) {
        setFilters((prev) => ({ ...prev, brand: validBrands }));
      }
    }
  }, [brands, filters.brand]);

  useEffect(() => {
    if (models && filters.model.length > 0) {
      const validModelNames = models.map((m) => m.model);
      const validFilters = filters.model.filter((m) => validModelNames.includes(m));
      if (validFilters.length !== filters.model.length) {
        setFilters((prev) => ({ ...prev, model: validFilters }));
      }
    }
  }, [models, filters.model]);

  useEffect(() => {
    if (submodels && filters.submodel.length > 0) {
      const validFilters = filters.submodel.filter((s) => submodels.includes(s));
      if (validFilters.length !== filters.submodel.length) {
        setFilters((prev) => ({ ...prev, submodel: validFilters }));
      }
    }
  }, [submodels, filters.submodel]);

  if (isLoading) {
    return <LoadingSpinner fullScreen size="lg" text="Cargando datos del dashboard..." />;
  }

  if (!analytics) {
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <p className="text-muted-foreground">No hay datos disponibles para mostrar</p>
            <p className="text-sm text-muted-foreground mt-2">
              Sube archivos JSON desde la página de Cargar Datos para comenzar el análisis.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleExportExcel = async () => {
    if (analytics) {
      const modelsData = await fetchModelsData({ filters, statusFilter: "all" });

      await exportDashboardToExcel(
        analytics,
        {
          filters: filters,
          volatilityPeriod: volatilityPeriod,
        },
        CURRENCY_SYMBOLS[currency],
        convertPrice,
        modelsData
      );
    }
  };

  const handleExportPPT = async () => {
    if (analytics) {
      const modelsData = await fetchModelsData({ filters, statusFilter: "all" });

      await exportDashboardToPPT(
        analytics,
        {
          filters: filters,
          volatilityPeriod: volatilityPeriod,
        },
        CURRENCY_SYMBOLS[currency],
        convertPrice,
        modelsData
      );
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-500">
      <InstitutionalHeader
        title="Información General"
        description="Visión general de métricas clave y situación del mercado automotriz."
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                disabled={!analytics}
                variant="outline"
                className="gap-2 border-primary/20 hover:bg-primary/5 text-primary hover:text-primary"
              >
                <Download className="h-4 w-4" />
                Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleExportExcel}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                <span>Exportar Excel (.xlsx)</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportPPT}>
                <Presentation className="mr-2 h-4 w-4" />
                <span>Exportar PowerPoint (.pptx)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <DashboardFilters
        filters={filters}
        setFilters={setFilters}
        tiposVehiculo={tiposVehiculo || []}
        brands={brands || []}
        models={models || []}
        submodels={submodels || []}
        refetchAnalytics={refetch}
        isRefetchingAnalytics={isRefetching}
      />

      {/* Brand Header when brands are selected */}
      {filters.brand.length > 0 && (
        <BrandHeader
          brands={filters.brand}
          tipoVehiculo={filters.tipoVehiculo}
          models={filters.model}
        />
      )}

      {/* KPI Cards with Self-Explanatory Info Tooltips */}
      <div className="grid gap-4 md:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <DataCard
          title="Mercado Total"
          info="Total de marcas automotrices, familias de modelos principales (ej. Hilux) y versiones comerciales específicas (ej. 2.4 DX) activas en el período seleccionado."
          value={
            <span className="flex items-baseline gap-1.5">
              {String(analytics.metrics.total_brands)}
              <span className="text-sm font-semibold text-muted-foreground tracking-wide uppercase">Marcas</span>
            </span>
          }
          subValue={
            <div className="flex flex-col">
              <span>{analytics.metrics.total_model_families ?? analytics.chart_data.models_by_principal.length} modelos</span>
              <span>{analytics.metrics.total_models} versiones</span>
            </div>
          }
          icon={Package}
        />

        <DataCard
          title="Precio Promedio"
          info="Precio promedio de venta vigente en el mercado entre todas las versiones y marcas que cumplen con los filtros aplicados."
          value={formatPrice(analytics.metrics.avg_price)}
          icon={DollarSign}
        />

        <DataCard
          title="Descuento Promedio"
          info="Porcentaje promedio de descuento promocional (bonos directos y de financiamiento) aplicado sobre el precio de lista oficial."
          value={`${analytics.metrics.avg_discount_pct ? analytics.metrics.avg_discount_pct.toFixed(1) : "0.0"}%`}
          subValue="Sobre Precio Lista"
          icon={Award}
          className="border-green-500/20 bg-green-50/50 dark:bg-green-900/10"
        />

        <DataCard
          title="Precio Mínimo"
          info="El valor de venta más accesible disponible en el segmento o marca seleccionada."
          value={formatPrice(analytics.metrics.min_price)}
          icon={TrendingDown}
        />

        <DataCard
          title="Precio Máximo"
          info="El valor de venta más alto registrado dentro de las versiones o gamas altas seleccionadas."
          value={formatPrice(analytics.metrics.max_price)}
          icon={TrendingUp}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 h-auto bg-card border border-border">
          <TabsTrigger
            value="general"
            className="text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground py-2 sm:py-2.5"
          >
            <BarChart3 className="h-4 w-4 mr-2" />
            Visión General
          </TabsTrigger>
          <TabsTrigger
            value="modelos"
            className="text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground py-2 sm:py-2.5"
          >
            <Package className="h-4 w-4 mr-2" />
            Modelos
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="space-y-6">
          {/* Sección: Distribución y Categorías */}
          <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
            {mounted && (
              <>
                <MarketCompositionChart
                  breakdown={analytics.chart_data?.prices_by_segment_breakdown}
                  chartKey={chartKey}
                />

                <PriceDistributionBySegmentChart
                  pricesByCategory={analytics.chart_data?.prices_by_category}
                  pricesBySegmentBreakdown={analytics.chart_data?.prices_by_segment_breakdown}
                  selectedPriceSegment={selectedPriceSegment}
                  onSelectPriceSegment={setSelectedPriceSegment}
                  chartKey={chartKey}
                  axisColor={axisColor}
                />
              </>
            )}
          </div>

          {/* Sección: Precio vs Modelo Principal (Bubble Chart Grande) */}
          {mounted && (
            <PriceDistributionScatterChart
              modelsData={analytics.chart_data?.models_by_principal}
              chartKey={chartKey}
            />
          )}

          {/* Sección: Análisis de Precios y Análisis por Marca */}
          <div className="grid gap-4 sm:gap-6 md:grid-cols-2">
            {mounted && (
              <>
                <PriceQuartilesChart
                  pricesByCategory={analytics.chart_data?.prices_by_category}
                  chartKey={chartKey}
                  legendColor={legendColor}
                  axisColor={axisColor}
                />

                <BrandPriceRankingChart
                  brandData={analytics.chart_data?.prices_by_brand}
                  chartKey={chartKey}
                  axisColor={axisColor}
                />

                <BrandVariationsChart
                  variationData={analytics.chart_data?.brand_variations}
                  variationPeriod={variationPeriod}
                  setVariationPeriod={setVariationPeriod}
                  variationStartMonthId={variationStartMonthId}
                  setVariationStartMonthId={setVariationStartMonthId}
                  variationEndMonthId={variationEndMonthId}
                  setVariationEndMonthId={setVariationEndMonthId}
                  variationStartDate={variationStartDate}
                  variationEndDate={variationEndDate}
                  months={months}
                  availableDates={analytics.available_dates}
                  chartKey={chartKey}
                  axisColor={axisColor}
                />

                <VolatilityTimeSeriesChart
                  timeseriesData={analytics.chart_data?.volatility_timeseries}
                  volatilityPeriod={volatilityPeriod}
                  setVolatilityPeriod={setVolatilityPeriod}
                  volatilityStartMonthId={volatilityStartMonthId}
                  setVolatilityStartMonthId={setVolatilityStartMonthId}
                  volatilityEndMonthId={volatilityEndMonthId}
                  setVolatilityEndMonthId={setVolatilityEndMonthId}
                  volatilityStartDate={volatilityStartDate}
                  volatilityEndDate={volatilityEndDate}
                  months={months}
                  availableDates={analytics.available_dates}
                  brandOptions={brands || []}
                  selectedBrands={filters.brand}
                  onBrandsChange={(newBrands) =>
                    setFilters((prev) => ({ ...prev, brand: newBrands }))
                  }
                  chartKey={chartKey}
                  axisColor={axisColor}
                />
              </>
            )}
          </div>
        </TabsContent>

        <TabsContent value="modelos" className="space-y-6">
          <ModelsTable filters={filters} statusFilter="active" />

          <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="space-y-1 pb-4">
              <CardTitle className="card-title flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" />
                Modelos Inactivos
              </CardTitle>
              <CardDescription className="subtitle">
                Vehículos descontinuados o fuera de stock en el mercado
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <ModelsTable filters={filters} statusFilter="inactive" />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
