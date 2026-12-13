import { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Activity } from "lucide-react";
import { MultiSelectSearch } from "@/components/ui/multi-select-search";
import { BrandLogo } from "@/components/BrandLogo";
import { getChartPalette, tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar, cn } from "@/lib/utils";

interface VolatilityTimeSeriesItem {
  entity: string;
  score?: number;
  data: Array<{ date: string; variation: number; avg_price?: number }>;
}

interface MonthOption {
  id: string;
  label: string;
  dates: string[];
}

interface VolatilityTimeSeriesChartProps {
  timeseriesData?: VolatilityTimeSeriesItem[];
  volatilityPeriod: "total" | "month";
  setVolatilityPeriod: (mode: "total" | "month") => void;
  volatilityStartMonthId: string;
  setVolatilityStartMonthId: (id: string) => void;
  volatilityEndMonthId: string;
  setVolatilityEndMonthId: (id: string) => void;
  volatilityStartDate: string;
  volatilityEndDate: string;
  months: MonthOption[];
  availableDates?: string[];
  brandOptions: string[];
  selectedBrands: string[];
  onBrandsChange: (brands: string[]) => void;
  chartKey: number;
  axisColor: string;
}

export function VolatilityTimeSeriesChart({
  timeseriesData = [],
  volatilityPeriod,
  setVolatilityPeriod,
  volatilityStartMonthId,
  setVolatilityStartMonthId,
  volatilityEndMonthId,
  setVolatilityEndMonthId,
  volatilityStartDate,
  volatilityEndDate,
  months,
  availableDates = [],
  brandOptions,
  selectedBrands,
  onBrandsChange,
  chartKey,
  axisColor,
}: VolatilityTimeSeriesChartProps) {
  const isModelMode = selectedBrands?.length === 1;

  const colors = useMemo(() => getChartPalette(12), []);
  const colorsBg = useMemo(() => getChartPalette(12, 0.8), []);

  const uniqueDates = useMemo(() => {
    return Array.from(
      new Set(timeseriesData.flatMap((s) => s.data.map((d) => d.date)))
    ).sort();
  }, [timeseriesData]);

  const chartData = useMemo(() => {
    return {
      labels: uniqueDates,
      datasets: timeseriesData.map((series, idx) => ({
        label: series.entity,
        backgroundColor: colorsBg[idx % colorsBg.length],
        borderColor: colors[idx % colors.length],
        borderWidth: 1,
        borderRadius: 4,
        parsing: {
          xAxisKey: "date",
          yAxisKey: "variation",
        },
        data: series.data,
      })),
    };
  }, [uniqueDates, timeseriesData, colors, colorsBg]);

  const chartOptions = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index" as const,
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipColors.backgroundColor(),
          borderColor: tooltipColors.borderColor(),
          borderWidth: tooltipColors.borderWidth,
          titleColor: tooltipColors.titleColor(),
          bodyColor: tooltipColors.bodyColor(),
          callbacks: {
            label: (ctx: any) => `${ctx.dataset.label}: ${ctx.parsed.y.toFixed(2)}%`,
          },
        },
      },
      scales: {
        x: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: axisColor,
            maxRotation: 45,
            minRotation: 45,
          },
        },
        y: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: axisColor,
            callback: (val: any) => `${Number(val).toFixed(1)}%`,
          },
          title: {
            display: true,
            text: "Variación %",
            color: axisColor,
            font: { size: 10 },
          },
        },
      },
    };
  }, [axisColor]);

  const periodDescription = useMemo(() => {
    const fmt = (d: string) =>
      new Date(d).toLocaleDateString("es-CL", {
        timeZone: "UTC",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

    if (volatilityPeriod === "total") {
      if (!availableDates || availableDates.length === 0) return "Cargando fechas...";
      const maxDate = new Date(availableDates[availableDates.length - 1]);
      const minDate = new Date(maxDate);
      minDate.setFullYear(minDate.getFullYear() - 1);

      const min = fmt(minDate.toISOString());
      const max = fmt(maxDate.toISOString());
      return `Periodo: ${min} - ${max}`;
    }
    if (
      volatilityStartDate !== "all" &&
      volatilityEndDate !== "all" &&
      volatilityStartDate &&
      volatilityEndDate
    ) {
      return `Analizando: ${fmt(volatilityStartDate)} al ${fmt(volatilityEndDate)}`;
    }
    return "Seleccione rango";
  }, [volatilityPeriod, availableDates, volatilityStartDate, volatilityEndDate]);

  const minWidth = Math.max(100, uniqueDates.length * 50) + "px";

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow col-span-1 md:col-span-2 lg:col-span-1">
      <CardHeader className="space-y-1 pb-4">
        <div className="flex items-center justify-between gap-4">
          <CardTitle className="card-title flex items-center gap-2 whitespace-nowrap">
            <Activity className="h-5 w-5 text-primary" />
            Volatilidad de Mercado: {isModelMode ? "Modelos" : "Marcas"}
          </CardTitle>

          <div className="w-full max-w-[200px]">
            <MultiSelectSearch
              options={brandOptions}
              selected={selectedBrands}
              onChange={onBrandsChange}
              placeholder="Filtrar Marcas"
              searchPlaceholder="Buscar marca..."
              className="h-7 text-xs bg-background/50"
            />
          </div>
        </div>

        <CardDescription className="subtitle">
          <div className="flex flex-col gap-3 pt-2">
            <p>¿Qué tan frecuentes y drásticos son los cambios de precio mes a mes?</p>

            {/* Period Buttons */}
            <div className="flex gap-2">
              {(["total", "month"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setVolatilityPeriod(mode)}
                  className={cn(
                    "px-3 py-1 text-[11px] rounded-md transition-all border font-medium",
                    volatilityPeriod === mode
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-background text-muted-foreground border-border hover:border-primary/50 hover:text-primary"
                  )}
                >
                  {mode === "total" ? "Histórico" : "Rango Mensual"}
                </button>
              ))}
            </div>

            {/* Conditional Select */}
            {volatilityPeriod === "month" && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">Desde:</span>
                  <Select
                    value={volatilityStartMonthId}
                    onValueChange={setVolatilityStartMonthId}
                    disabled={months.length === 0}
                  >
                    <SelectTrigger className="h-7 text-xs w-[140px] bg-background">
                      <SelectValue placeholder={months.length > 0 ? "Mes Inicio" : "Sin datos"} />
                    </SelectTrigger>
                    <SelectContent className="max-h-[200px]">
                      {months.length > 0 ? (
                        months.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.label}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="nodata" disabled>
                          No hay meses
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">Hasta:</span>
                  <Select
                    value={volatilityEndMonthId}
                    onValueChange={setVolatilityEndMonthId}
                    disabled={months.length === 0}
                  >
                    <SelectTrigger className="h-7 text-xs w-[140px] bg-background">
                      <SelectValue placeholder={months.length > 0 ? "Mes Fin" : "Sin datos"} />
                    </SelectTrigger>
                    <SelectContent className="max-h-[200px]">
                      {months.length > 0 ? (
                        months.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.label}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="nodata" disabled>
                          No hay meses
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Dynamic Description */}
            <p className="text-[11px] text-muted-foreground">{periodDescription}</p>
          </div>
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[280px] overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-rounded scrollbar-thumb-muted">
          <div style={{ width: uniqueDates.length > 10 ? minWidth : "100%", height: "100%" }}>
            <Bar
              key={`bar-volatility-${chartKey}-${volatilityPeriod}-${selectedBrands?.join(",")}`}
              data={chartData}
              options={chartOptions}
            />
          </div>
        </div>

        {/* Custom Legend with Logos (or Text for Models) */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-4 px-2">
          {timeseriesData.map((series, idx) => (
            <div key={series.entity} className="flex items-center gap-2" title={series.entity}>
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                style={{ backgroundColor: colors[idx % colors.length] }}
              />
              {isModelMode ? (
                <span className="text-xs text-muted-foreground font-medium">{series.entity}</span>
              ) : (
                <BrandLogo brand={series.entity} variant="default" size="sm" showName={false} />
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
