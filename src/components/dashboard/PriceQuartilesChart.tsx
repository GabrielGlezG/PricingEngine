import { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BarChart3 } from "lucide-react";
import { useCurrency } from "@/contexts/CurrencyContext";
import { brandAxisLogoPlugin } from "@/lib/chartPlugins";
import { tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar } from "@/lib/utils";

interface CategoryPriceData {
  category: string;
  min_price: number;
  avg_price: number;
  max_price: number;
}

interface PriceQuartilesChartProps {
  pricesByCategory?: CategoryPriceData[];
  chartKey: number;
  legendColor: string;
  axisColor: string;
}

export function PriceQuartilesChart({
  pricesByCategory = [],
  chartKey,
  legendColor,
  axisColor,
}: PriceQuartilesChartProps) {
  const { formatPrice } = useCurrency();

  const chartData = useMemo(() => {
    return {
      labels: pricesByCategory.map((d) => d.category),
      datasets: [
        {
          label: "Mínimo",
          data: pricesByCategory.map((d) => d.min_price),
          backgroundColor: hslVar("--chart-4", 0.7),
          borderColor: hslVar("--chart-4"),
          borderWidth: 1,
        },
        {
          label: "Promedio",
          data: pricesByCategory.map((d) => d.avg_price),
          backgroundColor: hslVar("--chart-1", 0.7),
          borderColor: hslVar("--chart-1"),
          borderWidth: 1,
        },
        {
          label: "Máximo",
          data: pricesByCategory.map((d) => d.max_price),
          backgroundColor: hslVar("--chart-5", 0.7),
          borderColor: hslVar("--chart-5"),
          borderWidth: 1,
        },
      ],
    };
  }, [pricesByCategory]);

  const chartOptions = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { bottom: 30 },
      },
      plugins: {
        legend: {
          position: "top" as const,
          labels: {
            color: legendColor,
            padding: 8,
            font: { size: 10 },
          },
        },
        tooltip: {
          backgroundColor: tooltipColors.backgroundColor(),
          borderColor: tooltipColors.borderColor(),
          borderWidth: tooltipColors.borderWidth,
          titleColor: tooltipColors.titleColor(),
          bodyColor: tooltipColors.bodyColor(),
          padding: tooltipColors.padding,
          cornerRadius: tooltipColors.cornerRadius,
          callbacks: {
            label: (context: any) => {
              return `${context.dataset.label}: ${formatPrice(context.parsed.y)}`;
            },
          },
        },
      },
      scales: {
        x: {
          ...getScaleOptions(),
        },
        y: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: axisColor,
            callback: (value: any) => formatPrice(value as number),
          },
        },
      },
    };
  }, [axisColor, legendColor, formatPrice]);

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="card-title flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-primary" />
          Precios por Segmento
        </CardTitle>
        <CardDescription className="subtitle">
          ¿Qué rango y dispersión de precios (mínimo, promedio y máximo) existe en cada segmento?
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[280px]">
          <Bar
            key={`boxplot-price-category-${chartKey}`}
            plugins={[brandAxisLogoPlugin]}
            data={chartData}
            options={chartOptions}
          />
        </div>
      </CardContent>
    </Card>
  );
}
