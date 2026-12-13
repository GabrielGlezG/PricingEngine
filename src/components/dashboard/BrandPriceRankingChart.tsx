import { useMemo } from "react";
import { Line } from "react-chartjs-2";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Building2 } from "lucide-react";
import { useCurrency } from "@/contexts/CurrencyContext";
import { brandAxisLogoPlugin } from "@/lib/chartPlugins";
import { tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar } from "@/lib/utils";

interface BrandPriceData {
  brand: string;
  avg_price: number;
}

interface BrandPriceRankingChartProps {
  brandData?: BrandPriceData[];
  chartKey: number;
  axisColor: string;
}

export function BrandPriceRankingChart({
  brandData = [],
  chartKey,
  axisColor,
}: BrandPriceRankingChartProps) {
  const { formatPrice } = useCurrency();

  const chartData = useMemo(() => {
    return {
      labels: brandData.map((d) => d.brand),
      datasets: [
        {
          label: "Precio Promedio",
          data: brandData.map((d) => d.avg_price),
          borderColor: hslVar("--chart-2"),
          backgroundColor: hslVar("--chart-2", 0.1),
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: hslVar("--chart-2"),
          pointBorderColor: hslVar("--card"),
          pointBorderWidth: 2,
          tension: 0.3,
          fill: false,
        },
      ],
    };
  }, [brandData]);

  const chartOptions = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { bottom: 40, left: 30, right: 30 },
      },
      scales: {
        x: {
          ...getScaleOptions(),
          ticks: {
            ...getScaleOptions().ticks,
            color: "transparent",
            font: { size: 14 },
          },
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
            label: (context: any) => formatPrice(context.parsed.y),
          },
        },
      },
    };
  }, [axisColor, formatPrice]);

  const minWidth = Math.max(100, brandData.length * 60) + "px";

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="card-title flex items-center gap-2">
          <Building2 className="h-5 w-5 text-primary" />
          Benchmarking de Precios por Fabricante
        </CardTitle>
        <CardDescription className="subtitle">
          ¿Cómo se posicionan las marcas de menor a mayor precio promedio en el mercado?
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[280px] overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-rounded scrollbar-thumb-muted">
          <div style={{ width: brandData.length > 10 ? minWidth : "100%", height: "100%" }}>
            <Line
              key={`line-brand-${chartKey}`}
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
