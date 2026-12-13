import { useMemo } from "react";
import { Bubble } from "react-chartjs-2";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Target } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useCurrency } from "@/contexts/CurrencyContext";
import { getChartPalette, tooltipColors, getScaleOptions } from "@/config/chartColors";
import { hslVar } from "@/lib/utils";

interface ModelPrincipalData {
  brand: string;
  model_principal: string;
  count: number;
  avg_price: number;
  min_price: number;
  max_price: number;
}

interface PriceDistributionScatterChartProps {
  modelsData?: ModelPrincipalData[];
  chartKey: number;
}

export function PriceDistributionScatterChart({
  modelsData = [],
  chartKey,
}: PriceDistributionScatterChartProps) {
  const { formatPrice } = useCurrency();

  const brands = useMemo(() => {
    return Array.from(new Set(modelsData.map((d) => d.brand))).sort();
  }, [modelsData]);

  const brandColors = useMemo(() => {
    return getChartPalette(brands.length);
  }, [brands.length]);

  // Deterministic jitter based on model string to prevent overlapping bubbles
  const getStableJitter = (str: string) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return ((Math.abs(hash) % 100) / 100 - 0.5) * 0.7;
  };

  const chartData = useMemo(() => {
    return {
      datasets: brands.map((brand, idx) => ({
        label: brand,
        data: modelsData
          .filter((d) => d.brand === brand)
          .map((d) => ({
            x: d.count + getStableJitter(d.model_principal),
            y: d.avg_price,
            r: Math.max(6, Math.sqrt(d.count) * 5),
            _custom: d,
          })),
        backgroundColor: brandColors[idx % brandColors.length],
        borderColor: brandColors[idx % brandColors.length],
        borderWidth: 1,
      })),
    };
  }, [brands, modelsData, brandColors]);

  const chartOptions = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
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
            title: () => "",
            label: (context: any) => {
              const item = (context.raw as any)?._custom;
              if (!item) return "";
              return [
                `MODELO: ${item.brand} ${item.model_principal}`,
                `Precio Prom: ${formatPrice(item.avg_price)}`,
                `Volumen: ${item.count} versiones`,
                `Rango: ${formatPrice(item.min_price)} - ${formatPrice(item.max_price)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          ...getScaleOptions(),
          type: "linear" as const,
          title: {
            display: true,
            text: "Volumen de Versiones (Cantidad)",
            color: hslVar("--muted-foreground"),
            font: { size: 11 },
          },
          ticks: {
            ...getScaleOptions().ticks,
            stepSize: 1,
            callback: (val: any) => Math.round(Number(val)),
          },
        },
        y: {
          ...getScaleOptions(),
          title: {
            display: true,
            text: "Precio Promedio",
            color: hslVar("--muted-foreground"),
            font: { size: 11 },
          },
          ticks: {
            ...getScaleOptions().ticks,
            callback: (val: any) =>
              formatPrice(Number(val), { notation: "compact" } as any),
          },
          grid: { ...getScaleOptions().grid, color: hslVar("--border") },
        },
      },
    };
  }, [formatPrice]);

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="card-title flex items-center gap-2">
          <Target className="h-5 w-5 text-primary" />
          Matriz de Posicionamiento Precio-Volumen
        </CardTitle>
        <CardDescription className="subtitle">
          ¿Dónde se posicionan los modelos según su nivel de precio y amplitud de oferta (versiones)?
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[320px] overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-rounded scrollbar-thumb-muted">
          <div className="flex flex-col h-full">
            <div className="flex-1 min-h-0">
              <Bubble
                key={`bubble-principal-branded-${chartKey}-v4`}
                data={chartData}
                options={chartOptions}
              />
            </div>
            {/* Custom Legend with Logos */}
            <div className="mt-4 flex flex-wrap justify-center items-center gap-x-4 gap-y-3 px-2 border-t border-border/50 pt-3">
              {brands.map((brand, idx) => (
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
      </CardContent>
    </Card>
  );
}
