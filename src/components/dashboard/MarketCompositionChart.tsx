import { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Package } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getChartPalette, tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar } from "@/lib/utils";

interface MarketCompositionChartProps {
  breakdown?: Record<string, Array<{ brand: string; count: number; avg_price: number }>>;
  chartKey: number;
}

export function MarketCompositionChart({ breakdown = {}, chartKey }: MarketCompositionChartProps) {
  const segments = useMemo(() => Object.keys(breakdown).sort(), [breakdown]);

  const allBrands = useMemo(() => {
    return Array.from(
      new Set(Object.values(breakdown).flatMap((stats) => stats.map((s) => s.brand)))
    ).sort();
  }, [breakdown]);

  const brandColors = useMemo(() => {
    return getChartPalette(allBrands.length, 0.8);
  }, [allBrands.length]);

  const chartData = useMemo(() => {
    return {
      labels: segments,
      datasets: allBrands.map((brand, idx) => ({
        label: brand,
        data: segments.map((seg) => {
          const brandStat = breakdown[seg]?.find((s) => s.brand === brand);
          return brandStat ? brandStat.count : 0;
        }),
        backgroundColor: brandColors[idx % brandColors.length],
        borderRadius: 2,
        barThickness: "flex" as const,
        maxBarThickness: 45,
        stack: "stack1",
      })),
    };
  }, [segments, allBrands, breakdown, brandColors]);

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
          padding: tooltipColors.padding,
          cornerRadius: tooltipColors.cornerRadius,
          callbacks: {
            label: (ctx: any) => {
              if (ctx.parsed.y === 0) return "";
              return `${ctx.dataset.label}: ${ctx.parsed.y} versión(es)`;
            },
          },
        },
      },
      scales: {
        x: {
          ...getScaleOptions(),
          stacked: true,
          grid: { display: false },
          ticks: {
            ...getScaleOptions().ticks,
            color: hslVar("--muted-foreground"),
          },
        },
        y: {
          ...getScaleOptions(),
          stacked: true,
          ticks: {
            ...getScaleOptions().ticks,
            color: hslVar("--muted-foreground"),
          },
          grid: {
            ...getScaleOptions().grid,
            color: hslVar("--border"),
          },
        },
      },
    };
  }, []);

  const minWidth = Math.max(100, segments.length * 80) + "px";

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="card-title flex items-center gap-2">
          <Package className="h-5 w-5 text-primary" />
          Composición de Versiones por Segmento
        </CardTitle>
        <CardDescription className="subtitle">
          ¿Cómo se distribuye la oferta de modelos y marcas en cada categoría de vehículo?
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[220px] sm:h-[260px] overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-rounded scrollbar-thumb-muted">
          <div style={{ width: segments.length > 8 ? minWidth : "100%", height: "100%" }}>
            <div className="flex flex-col h-full">
              <div className="flex-1 min-h-0">
                <Bar
                  key={`bar-category-stacked-${chartKey}`}
                  data={chartData}
                  options={chartOptions}
                />
              </div>
              {/* Custom Legend for Stacked Bar */}
              <div className="mt-2 flex flex-wrap justify-center items-center gap-x-4 gap-y-2 px-2 border-t border-border/50 pt-2">
                {allBrands.map((brand, idx) => (
                  <div key={brand} className="flex items-center gap-1.5" title={brand}>
                    <div
                      className="h-2 w-2 rounded-full shadow-sm flex-shrink-0"
                      style={{ backgroundColor: brandColors[idx % brandColors.length] }}
                    />
                    <BrandLogo brand={brand} variant="default" size="sm" showName={false} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
