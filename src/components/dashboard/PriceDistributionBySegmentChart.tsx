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
import { DollarSign } from "lucide-react";
import { useCurrency } from "@/contexts/CurrencyContext";
import { brandAxisLogoPlugin } from "@/lib/chartPlugins";
import { getChartPalette, tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar } from "@/lib/utils";

interface PriceDistributionBySegmentChartProps {
  pricesByCategory?: Array<{
    category: string;
    avg_price: number;
    min_price: number;
    max_price: number;
    count: number;
  }>;
  pricesBySegmentBreakdown?: Record<
    string,
    Array<{ brand: string; avg_price: number; count: number }>
  >;
  selectedPriceSegment: string;
  onSelectPriceSegment: (segment: string) => void;
  chartKey: number;
  axisColor: string;
}

export function PriceDistributionBySegmentChart({
  pricesByCategory = [],
  pricesBySegmentBreakdown = {},
  selectedPriceSegment,
  onSelectPriceSegment,
  chartKey,
  axisColor,
}: PriceDistributionBySegmentChartProps) {
  const { formatPrice } = useCurrency();

  const isAll = selectedPriceSegment === "all";

  const currentData = useMemo(() => {
    if (isAll) {
      return pricesByCategory.map((d) => ({
        label: d.category,
        price: d.avg_price,
      }));
    }
    const segmentList = pricesBySegmentBreakdown[selectedPriceSegment] || [];
    return segmentList.map((d) => ({
      label: d.brand,
      price: d.avg_price,
    }));
  }, [isAll, pricesByCategory, pricesBySegmentBreakdown, selectedPriceSegment]);

  const palette = useMemo(() => {
    return getChartPalette(currentData.length, 0.8);
  }, [currentData.length]);

  const hoverPalette = useMemo(() => {
    return getChartPalette(currentData.length, 1);
  }, [currentData.length]);

  const chartData = useMemo(() => {
    return {
      labels: currentData.map((d) => d.label),
      datasets: [
        {
          label: "Precio Promedio",
          data: currentData.map((d) => d.price),
          backgroundColor: palette,
          hoverBackgroundColor: hoverPalette,
          borderRadius: 4,
          barThickness: "flex" as const,
          maxBarThickness: 40,
        },
      ],
    };
  }, [currentData, palette, hoverPalette]);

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
          callbacks: {
            label: (context: any) => formatPrice(context.parsed.y),
          },
          backgroundColor: tooltipColors.backgroundColor(),
          borderColor: tooltipColors.borderColor(),
          borderWidth: tooltipColors.borderWidth,
          titleColor: tooltipColors.titleColor(),
          bodyColor: tooltipColors.bodyColor(),
          padding: tooltipColors.padding,
          cornerRadius: tooltipColors.cornerRadius,
        },
      },
      scales: {
        x: {
          ...getScaleOptions(),
          grid: { display: false },
          ticks: {
            ...getScaleOptions().ticks,
            color: axisColor,
            maxRotation: 45,
            minRotation: 0,
            autoSkip: false,
            // Hide text labels when brand logos are rendered by the plugin
            display: isAll,
          },
        },
        y: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: axisColor,
            callback: (value: any) => formatPrice(value as number),
          },
          grid: {
            ...getScaleOptions().grid,
            color: hslVar("--border"),
          },
        },
      },
    };
  }, [axisColor, formatPrice, isAll]);

  const minWidth = Math.max(100, currentData.length * 60) + "px";

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-1 pb-4 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="card-title flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            Estructura de Precios por Segmento
          </CardTitle>
          <CardDescription className="subtitle">
            {isAll
              ? "¿Cuál es el precio promedio entre diferentes tipos de vehículos?"
              : `Comparativa de precios de marcas en el segmento ${selectedPriceSegment}`}
          </CardDescription>
        </div>
        <div className="w-[180px] sm:w-[200px]">
          <Select value={selectedPriceSegment} onValueChange={onSelectPriceSegment}>
            <SelectTrigger className="w-full h-8 text-xs bg-background/50 border-input/40 backdrop-blur-sm">
              <SelectValue placeholder="Seleccionar vista" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ver General (Tipos)</SelectItem>
              {pricesByCategory.map((cat) => (
                <SelectItem key={cat.category} value={cat.category}>
                  Ver marcas de {cat.category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[220px] sm:h-[260px] overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-rounded scrollbar-thumb-muted">
          <div style={{ width: currentData.length > 8 ? minWidth : "100%", height: "100%" }}>
            <Bar
              key={`price-analysis-${chartKey}-${selectedPriceSegment}`}
              plugins={isAll ? [] : [brandAxisLogoPlugin]}
              data={chartData}
              options={chartOptions}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
