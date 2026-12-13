import { useMemo } from "react";
import { Line } from "react-chartjs-2";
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
import { TrendingUp } from "lucide-react";
import { brandAxisLogoPlugin } from "@/lib/chartPlugins";
import { tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar, cn } from "@/lib/utils";

interface BrandVariationItem {
  brand: string;
  first_avg_price?: number;
  last_avg_price?: number;
  variation_percent: number;
  scraping_sessions?: number;
  startDate?: string;
  endDate?: string;
}

interface MonthOption {
  id: string;
  label: string;
  dates: string[];
}

interface BrandVariationsChartProps {
  variationData?: BrandVariationItem[];
  variationPeriod: "total" | "month";
  setVariationPeriod: (mode: "total" | "month") => void;
  variationStartMonthId: string;
  setVariationStartMonthId: (id: string) => void;
  variationEndMonthId: string;
  setVariationEndMonthId: (id: string) => void;
  variationStartDate: string;
  variationEndDate: string;
  months: MonthOption[];
  availableDates?: string[];
  chartKey: number;
  axisColor: string;
}

export function BrandVariationsChart({
  variationData = [],
  variationPeriod,
  setVariationPeriod,
  variationStartMonthId,
  setVariationStartMonthId,
  variationEndMonthId,
  setVariationEndMonthId,
  variationStartDate,
  variationEndDate,
  months,
  availableDates = [],
  chartKey,
  axisColor,
}: BrandVariationsChartProps) {
  const datasetLabel = useMemo(() => {
    if (variationData.length > 0 && variationData[0].startDate) {
      const dates = variationData
        .flatMap((v) => [v.startDate, v.endDate])
        .filter(Boolean)
        .sort();
      if (dates.length > 0) {
        const minDate = new Date(dates[0]!).toLocaleDateString("es-CL", {
          timeZone: "UTC",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        const maxDate = new Date(dates[dates.length - 1]!).toLocaleDateString("es-CL", {
          timeZone: "UTC",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        return `Variación % (${minDate} - ${maxDate})`;
      }
    }
    return "Variación %";
  }, [variationData]);

  const chartData = useMemo(() => {
    return {
      labels: variationData.map((d) => d.brand),
      datasets: [
        {
          label: datasetLabel,
          data: variationData.map((d) => d.variation_percent),
          borderColor: hslVar("--chart-3"),
          backgroundColor: hslVar("--chart-3", 0.3),
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: hslVar("--chart-3"),
          pointBorderColor: hslVar("--card"),
          pointBorderWidth: 2,
          tension: 0.3,
          fill: true,
        },
      ],
    };
  }, [variationData, datasetLabel]);

  const chartOptions = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { bottom: 40, left: 30, right: 30 },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: tooltipColors.backgroundColor(),
          borderColor: tooltipColors.borderColor(),
          borderWidth: tooltipColors.borderWidth,
          titleColor: tooltipColors.titleColor(),
          bodyColor: tooltipColors.bodyColor(),
          padding: tooltipColors.padding,
          cornerRadius: tooltipColors.cornerRadius,
          callbacks: {
            label: (context: any) => `${context.parsed.y.toFixed(2)}%`,
          },
        },
      },
      scales: {
        x: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: "transparent",
            maxRotation: 45,
            minRotation: 45,
            font: { size: 14 },
          },
        },
        y: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: axisColor,
            callback: (value: any) => `${value}%`,
          },
        },
      },
    };
  }, [axisColor]);

  const minWidth = Math.max(100, variationData.length * 60) + "px";

  const periodDescription = useMemo(() => {
    const fmt = (d: string) =>
      new Date(d).toLocaleDateString("es-CL", {
        timeZone: "UTC",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

    if (variationPeriod === "total") {
      if (!availableDates || availableDates.length === 0) return "Cargando fechas...";
      const maxDate = new Date(availableDates[availableDates.length - 1]);
      const minDate = new Date(maxDate);
      minDate.setFullYear(minDate.getFullYear() - 1);

      const min = fmt(minDate.toISOString());
      const max = fmt(maxDate.toISOString());
      return `Periodo: ${min} - ${max}`;
    }
    if (
      variationStartDate !== "all" &&
      variationEndDate !== "all" &&
      variationStartDate &&
      variationEndDate
    ) {
      return `Comparando: ${fmt(variationStartDate)} al ${fmt(variationEndDate)}`;
    }
    return "Seleccione rango";
  }, [variationPeriod, availableDates, variationStartDate, variationEndDate]);

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="card-title flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          Tendencia de Precios Global
        </CardTitle>
        <CardDescription className="subtitle">
          <div className="flex flex-col gap-3">
            <p>¿Qué marcas han incrementado o reducido sus precios en el período seleccionado?</p>
            {/* Period Buttons */}
            <div className="flex gap-2">
              {(["total", "month"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setVariationPeriod(mode)}
                  className={cn(
                    "px-3 py-1 text-[11px] rounded-md transition-all border font-medium",
                    variationPeriod === mode
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-background text-muted-foreground border-border hover:border-primary/50 hover:text-primary"
                  )}
                >
                  {mode === "total" ? "Histórico" : "Rango Mensual"}
                </button>
              ))}
            </div>

            {/* Conditional Select */}
            {variationPeriod === "month" && (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">Desde:</span>
                  <Select
                    value={variationStartMonthId}
                    onValueChange={setVariationStartMonthId}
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
                    value={variationEndMonthId}
                    onValueChange={setVariationEndMonthId}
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
          <div style={{ width: variationData.length > 10 ? minWidth : "100%", height: "100%" }}>
            <Line
              key={`area-variation-${chartKey}`}
              plugins={[brandAxisLogoPlugin]}
              data={chartData}
              options={chartOptions}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
