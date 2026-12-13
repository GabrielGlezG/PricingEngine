import { useState, useEffect, useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { supabase } from "@/integrations/supabase/client"
import { useCurrency, CURRENCY_SYMBOLS } from "@/contexts/CurrencyContext"
import { useTheme } from "next-themes"
import { hslVar, cn } from "@/lib/utils"
import { getScaleOptions } from "@/config/chartColors"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Scale, DollarSign, Download, FileSpreadsheet, Presentation } from "lucide-react"
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider"
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip as ChartTooltip,
  Legend as ChartLegend,
} from 'chart.js'
import { BrandLogo } from "@/components/BrandLogo"
import { BrandHeader } from "@/components/BrandHeader"
import { DashboardFilters } from "@/components/DashboardFilters"
import { useInterconnectedFilters } from "@/hooks/useInterconnectedFilters"
import { InstitutionalHeader } from "@/components/InstitutionalHeader"
import { CleanEmptyState } from "@/components/CleanEmptyState"
import { LoadingSpinner } from "@/components/LoadingSpinner"
import { exportCompareData, exportCompareDataPPT } from "@/lib/exportPages"


ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  ChartTooltip,
  ChartLegend
)

ChartJS.defaults.color = "hsl(var(--foreground))";

interface Product {
  id: string
  brand: string
  category: string
  model: string
  submodel: string
  name: string
  tipo_vehiculo?: string
  latest_price?: number
  min_price?: number
  max_price?: number
  avg_price?: number
  price_history?: Array<{date: string, price: number}>
}

interface ComparisonData {
  product: Product
  priceData: Array<{date: string, [key: string]: string | number}>
}

export default function Compare() {
  const { formatPrice, currency, convertPrice } = useCurrency()
  const { theme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [chartKey, setChartKey] = useState(0)
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  const [isExporting, setIsExporting] = useState(false)

  // Chart Filtering State
  const [period, setPeriod] = useState<'total' | 'month'>('total');
  const [startMonthId, setStartMonthId] = useState<string>("");
  const [endMonthId, setEndMonthId] = useState<string>("");
  
  const [filters, setFilters] = useState({
    tipoVehiculo: [] as string[],
    brand: [] as string[],
    model: [] as string[],
    submodel: [] as string[],
    priceRange: [0, 100000000] as [number, number]
  })

  useEffect(() => {
    ChartJS.defaults.color = hslVar('--foreground');
    setMounted(false);
    setChartKey((prev) => prev + 1);
    const isMobile = window.innerWidth < 768;
    const delay = isMobile ? 100 : 50;

    const timer = setTimeout(() => setMounted(true), delay);
    return () => clearTimeout(timer);
  }, [theme, currency]);

  useEffect(() => {
    setMounted(true);
  }, []);




  // Fetch filter options using interconnected hook
  const { 
    tiposVehiculo, 
    brands, 
    models, 
    submodels 
  } = useInterconnectedFilters(filters, setFilters, "compare");

  // Fetch products for comparison — re-fetches whenever segment/brand/model filters change
  const { data: products } = useQuery({
    queryKey: ['products-for-comparison', filters.tipoVehiculo, filters.brand, filters.model],
    queryFn: async () => {
      let query = supabase
        .from('products')
        .select(`*, price_data (price, date)`)
        .order('brand')

      // Apply server-side filters so we fetch only what matches the current selection
      if (filters.tipoVehiculo.length > 0) {
        query = query.in('tipo_vehiculo', filters.tipoVehiculo)
      }
      if (filters.brand.length > 0) {
        query = query.in('brand', filters.brand)
      }
      if (filters.model.length > 0) {
        query = query.in('model', filters.model)
      }

      const { data, error } = await query
      if (error) throw error

      // Sort history chronologically — no hard date cutoff so segments with
      // older data (e.g. Camión last updated in mid-2025) are not hidden.
      // We keep the most recent 24 points for chart readability.
      return data?.map(product => {
        const sortedHistory = (product.price_data || [])
          .filter(p => p.price > 0) // exclude zero-price entries
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

        // Keep last 24 data points (≈ 2 years monthly) to avoid chart overcrowding
        const trimmedHistory = sortedHistory.slice(-24)
        const prices = trimmedHistory.map(p => p.price)

        return {
          ...product,
          latest_price: prices.length > 0 ? prices[prices.length - 1] : 0,
          min_price: prices.length > 0 ? Math.min(...prices) : 0,
          max_price: prices.length > 0 ? Math.max(...prices) : 0,
          avg_price: prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0,
          price_history: trimmedHistory
        }
      }) || []
    }
  })

  // Calculate available months from all products
  const months = useMemo(() => {
    if (!products) return [];
    
    // Collect all unique dates
    const allDates = new Set<string>();
    products.forEach(p => {
        p.price_history?.forEach(ph => allDates.add(ph.date));
    });
    
    const dates = Array.from(allDates).sort();
    const monthGroups: Record<string, string[]> = {};

    dates.forEach(d => {
       const monthKey = d.substring(0, 7); // YYYY-MM
       if (!monthGroups[monthKey]) monthGroups[monthKey] = [];
       monthGroups[monthKey].push(d);
    });

    return Object.entries(monthGroups)
       .map(([key, dates]) => {
          const dateObj = new Date(dates[0]);
          const label = dateObj.toLocaleDateString('es-CL', { timeZone: 'UTC', month: 'long', year: 'numeric' });
          const finalLabel = label.charAt(0).toUpperCase() + label.slice(1);
          return {
             id: key,
             label: finalLabel,
             dates: dates
          };
       })
       .sort((a, b) => b.id.localeCompare(a.id)); // Newest first
  }, [products]);

  // Set default month range when switching matching modes
  useEffect(() => {
     if (period === 'month') {
        if (months.length > 0) {
            if (!startMonthId) setStartMonthId(months[0].id);
            if (!endMonthId) setEndMonthId(months[0].id);
        }
     }
  }, [period, months]);

  // Calculate min and max prices
  const prices = products?.map(p => p.latest_price || 0).filter(p => p > 0) || []
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 100000000

  useEffect(() => {
    if (products && products.length > 0 && filters.priceRange[1] === 100000000 && minPrice > 0 && maxPrice > 0) {
      setFilters(f => ({ ...f, priceRange: [minPrice, maxPrice] }))
    }
  }, [products, minPrice, maxPrice])

  const hasActiveFilters = filters.tipoVehiculo.length > 0 || filters.brand.length > 0 || filters.model.length > 0 || filters.submodel.length > 0

  // Filter products based on current filters.
  // The query already filters server-side by tipoVehiculo/brand/model.
  // Here we only apply the client-side price slider on top.
  const filteredProducts = hasActiveFilters ? (products?.filter(product => {
    if (filters.submodel.length > 0 && !filters.submodel.includes(product.submodel || '')) return false
    const price = product.latest_price || 0
    // Only apply price filter if the slider has been adjusted from defaults
    if (minPrice > 0 && (price < filters.priceRange[0] || price > filters.priceRange[1])) return false
    return true
  }) || []) : []

  // Auto-select all filtered products
  useEffect(() => {
    if (hasActiveFilters && filteredProducts.length > 0) {
      setSelectedProducts(filteredProducts.map(p => p.id))
    } else {
      setSelectedProducts([])
    }
  }, [hasActiveFilters, JSON.stringify(filteredProducts.map(p => p.id))])

  // Get comparison data for selected products
  const getComparisonData = (productIds: string[]): ComparisonData[] => {
    const selectedData = products?.filter(p => productIds.includes(p.id)) || []
    
    // Collect all dates first
    let allDatesArray: string[] = [];
    selectedData.forEach(product => {
      product.price_history?.forEach(ph => allDatesArray.push(ph.date));
    });
    
    // Filter dates based on Period
    let validDates = Array.from(new Set(allDatesArray)).sort();

    if (period === 'month' && startMonthId && endMonthId) {
        // Simple YYYY-MM comparison
        validDates = validDates.filter(d => {
            const dMonth = d.substring(0, 7);
            return dMonth >= startMonthId && dMonth <= endMonthId;
        });
    }

    const priceData = validDates.map(date => {
      // Use local/UTC aware formatting for display?
      // Keeping it simple with existing locale string, ensuring consistency.
      const dataPoint: any = { 
        date: (() => {
           if (!date) return '';
           const datePart = date.includes('T') ? date.split('T')[0] : date;
           const [y, m, d] = datePart.split('-').map(Number);
           if (!y || !m || !d) return date; // Fallback to original string if parse fails
           
           const localDate = new Date(y, m - 1, d);
           return localDate.toLocaleDateString('es-MX', { month: 'short', year: 'numeric' });
        })()
      }
      
      selectedData.forEach(product => {
        const priceEntry = product.price_history?.find(ph => ph.date === date)
        const label = `${product.brand} ${product.model} ${product.submodel || ''}`.trim()
        dataPoint[label] = priceEntry?.price || null
      })
      
      return dataPoint
    })
    
    return selectedData.map(product => ({
      product,
      priceData
    }))
  }

  const comparisonData = getComparisonData(selectedProducts)

  const getProductColor = (index: number) => {
    const idx = (index % 8) + 1
    return hslVar(`--chart-${idx}`)
  }

  const clearFilters = () => {
    setSelectedProducts([])
    setFilters({
      tipoVehiculo: [],
      brand: [],
      model: [],
      submodel: [],
      priceRange: [minPrice, maxPrice]
    })
  }

  return (
    <div className="space-y-6">
      <InstitutionalHeader 
        title="Comparador de Vehículos" 
        description="Selecciona y compara las características y precios de diferentes modelos lado a lado."
      />

      {/* Brand Header when brands are selected */}
      {filters.brand.length > 0 && (
        <BrandHeader 
          brands={filters.brand}
          tipoVehiculo={filters.tipoVehiculo}
          models={filters.model}
        />
      )}

      {/* Filters Section - Floating Style */}
      <div className="sticky top-4 z-40">
        <DashboardFilters
          filters={filters}
          setFilters={setFilters}
          tiposVehiculo={tiposVehiculo}
          brands={brands}
          models={models}
          submodels={submodels}
        />
      </div>

      {/* Price Range Slider - Only show when we have products */}
      {products && products.length > 0 && (
         <Card className="bg-gradient-to-r from-background/95 via-primary/5 to-background/95 backdrop-blur-xl border border-primary/20 shadow-lg shadow-primary/5 hover:shadow-primary/10 hover:border-primary/30 transition-all duration-300">
            <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-6">
              <div className="flex items-center gap-2 min-w-[150px]">
                 <div className="p-2 bg-primary/10 rounded-full">
                    <DollarSign className="w-4 h-4 text-primary" />
                 </div>
                 <span className="font-medium text-sm">Rango de Precio</span>
              </div>
              
              <div className="flex-1 space-y-3">
                  <Slider
                    value={filters.priceRange}
                    onValueChange={(value) => setFilters(f => ({ ...f, priceRange: value as [number, number] }))}
                    min={minPrice}
                    max={maxPrice}
                    step={10000}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{formatPrice(filters.priceRange[0])}</span>
                    <span>{formatPrice(filters.priceRange[1])}</span>
                  </div>
              </div>
            </div>
         </Card>
      )}

      {/* Active Selection Summary */}
      {hasActiveFilters && selectedProducts.length > 0 && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
          <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          <span>Mostrando <strong>{selectedProducts.length}</strong> modelos que coinciden con tu búsqueda</span>
        </div>
      )}

       {!hasActiveFilters && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <Scale className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-bold font-heading mb-2">Comienza tu comparación de vehículos</h3>
            <p className="text-muted-foreground max-w-md mx-auto text-xs sm:text-sm mb-6">
              Selecciona marcas o segmentos en la barra de filtros superior, o prueba una de estas comparaciones sugeridas:
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFilters(f => ({ ...f, tipoVehiculo: ['Pickup'] }))}
                className="text-xs rounded-full border-primary/20 hover:bg-primary/10 hover:text-primary transition-all"
              >
                🛻 Todas las Pickups
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFilters(f => ({ ...f, tipoVehiculo: ['SUV'] }))}
                className="text-xs rounded-full border-primary/20 hover:bg-primary/10 hover:text-primary transition-all"
              >
                🚙 Comparar SUVs
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFilters(f => ({ ...f, tipoVehiculo: ['Hatchback'] }))}
                className="text-xs rounded-full border-primary/20 hover:bg-primary/10 hover:text-primary transition-all"
              >
                🚗 Comparar Hatchbacks
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFilters(f => ({ ...f, brand: ['Toyota', 'Ford', 'Chevrolet'] }))}
                className="text-xs rounded-full border-primary/20 hover:bg-primary/10 hover:text-primary transition-all"
              >
                ⚔️ Toyota vs Ford vs Chevrolet
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFilters(f => ({ ...f, tipoVehiculo: ['Camión'] }))}
                className="text-xs rounded-full border-primary/20 hover:bg-primary/10 hover:text-primary transition-all"
              >
                🚛 Camiones
              </Button>
            </div>



          </CardContent>
        </Card>
       )}

      {/* Comparación Detallada */}
      {comparisonData.length > 0 && (
        <>
          {/* Tabla de Comparación */}
          <Card>
            <div className="p-6">
              <h2 className="card-title mb-2">Comparación Detallada</h2>
              <p className="caption mb-6">Análisis lado a lado de los modelos seleccionados</p>
              
              <div className="overflow-x-auto rounded-lg border border-border/40">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/30">
                      <th className="text-left p-4 font-semibold text-muted-foreground uppercase text-xs tracking-wider sticky left-0 bg-muted/95 backdrop-blur-sm z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] min-w-[150px]">Característica</th>
                      {comparisonData.map((item, index) => (
                        <th key={index} className="text-center p-4 min-w-[200px] border-l border-border/30 bg-background/50 backdrop-blur-sm">
                          <div className="flex flex-col items-center gap-2">
                            <BrandLogo brand={item.product.brand} size="lg" showName={false} />
                            <p className="font-medium text-foreground">{item.product.brand} {item.product.model}</p>
                            {item.product.submodel && (
                              <p className="text-xs text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-full">{item.product.submodel}</p>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border">
                      <td className="p-3 label-text sticky left-0 bg-background/95 backdrop-blur-sm z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] font-semibold">Precio Actual</td>
                      {comparisonData.map((item, index) => (
                        <td key={index} className="p-3 text-center">
                          <span className="stat-number text-primary">
                            {formatPrice(item.product.latest_price || 0)}
                          </span>
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-border">
                      <td className="p-3 label-text sticky left-0 bg-background/95 backdrop-blur-sm z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] font-semibold">Segmento</td>
                      {comparisonData.map((item, index) => (
                        <td key={index} className="p-3 text-center">
                          <Badge variant="default">{item.product.tipo_vehiculo || "Sin Categoría"}</Badge>
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-border">
                      <td className="p-3 label-text sticky left-0 bg-background/95 backdrop-blur-sm z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] font-semibold">Precio Promedio Histórico</td>
                      {comparisonData.map((item, index) => (
                        <td key={index} className="p-3 text-center caption">
                          {formatPrice(item.product.avg_price || 0)}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-border">
                      <td className="p-3 label-text sticky left-0 bg-background/95 backdrop-blur-sm z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] font-semibold">Rango de Precios</td>
                      {comparisonData.map((item, index) => (
                        <td key={index} className="p-3 text-center caption">
                          {formatPrice(item.product.min_price || 0)} - {formatPrice(item.product.max_price || 0)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          {/* Gráfico de Evolución de Precios */}
          <Card>
            <div className="p-6">
              {/* Header with Filters on the Right */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-6">
                 {/* Title and Description */}
                 <div className="space-y-1">
                    <h2 className="card-title">Evolución de Precios</h2>
                    <p className="caption">Comparación de precios históricos</p>
                    <div className="text-[11px] text-muted-foreground mt-1">
                         {(() => {
                            if (period === 'total') return "Periodo: Completo";
                            if (startMonthId && endMonthId) {
                                const getRange = (id: string, isEnd: boolean) => {
                                   const [y, m] = id.split('-');
                                   if (isEnd) {
                                      const lastDay = new Date(parseInt(y), parseInt(m), 0).getDate();
                                      return `${lastDay}/${m}/${y}`;
                                   }
                                   return `01/${m}/${y}`;
                                };
                                return `Periodo: ${getRange(startMonthId, false)} a ${getRange(endMonthId, true)}`;
                            }
                            return "Seleccione rango";
                         })()}
                    </div>
                 </div>

                 {/* Controls Section */}
                 <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                     
                     {/* Filter Group */}
                     <div className="flex flex-wrap items-center gap-2 bg-muted/30 p-1.5 rounded-lg border border-border/50">
                         {/* Toggle Buttons */}
                         <div className="flex bg-background rounded-md shadow-sm border border-border">
                             {(['total', 'month'] as const).map((mode) => (
                                 <button
                                   key={mode}
                                   onClick={() => setPeriod(mode)}
                                   className={cn(
                                     "px-3 py-1.5 text-[11px] font-medium transition-colors first:rounded-l-md last:rounded-r-md",
                                     period === mode 
                                        ? "bg-primary text-primary-foreground" 
                                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                   )}
                                  >
                                   {mode === 'total' ? 'Histórico' : 'Rango'}
                                 </button>
                             ))}
                         </div>
                         
                         {/* Selectors */}
                         {period === 'month' && (
                           <>
                             <div className="h-4 w-[1px] bg-border mx-1" /> {/* Divider */}
                             <div className="flex items-center gap-2">
                                 <Select value={startMonthId} onValueChange={setStartMonthId} disabled={months.length === 0}>
                                    <SelectTrigger className="h-8 text-xs w-[110px] bg-background border-input shadow-none focus:ring-0">
                                      <SelectValue placeholder="Inicio" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {months.map(m => (
                                         <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                 </Select>
                                 <span className="text-muted-foreground text-xs">-</span>
                                 <Select value={endMonthId} onValueChange={setEndMonthId} disabled={months.length === 0}>
                                    <SelectTrigger className="h-8 text-xs w-[110px] bg-background border-input shadow-none focus:ring-0">
                                      <SelectValue placeholder="Fin" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {months.map(m => (
                                         <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                                      ))}
                                    </SelectContent>
                                 </Select>
                             </div>
                           </>
                         )}
                     </div>

                     {/* Export Button */}
                     <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button 
                            disabled={isExporting}
                            variant="outline" 
                            size="sm"
                            className="h-9 gap-2 shadow-sm"
                        >
                            {isExporting ? <LoadingSpinner size="sm" /> : <Download className="h-4 w-4" />}
                            Exportar
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={async () => { /* Export logic */ setIsExporting(true); try { await exportCompareData(comparisonData, filters, CURRENCY_SYMBOLS[currency], convertPrice); } finally { setIsExporting(false); } }}>
                          <FileSpreadsheet className="mr-2 h-4 w-4" />
                          <span>Exportar Excel (.xlsx)</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={async () => { /* Export logic */ setIsExporting(true); try { await exportCompareDataPPT(comparisonData, filters, CURRENCY_SYMBOLS[currency], convertPrice); } finally { setIsExporting(false); } }}>
                          <Presentation className="mr-2 h-4 w-4" />
                          <span>Exportar PowerPoint (.pptx)</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                 </div>
              </div>
              
              {/* Chart - Increased Height, Bottom Legend */}
              <div className="h-[500px] w-full">
                {mounted && <Line
                  key={`compare-price-evolution-${chartKey}`}
                  data={{
                    labels: comparisonData[0]?.priceData.map(d => d.date) || [],
                    datasets: comparisonData.map((item, index) => {
                      const label = `${item.product.brand} ${item.product.model} ${item.product.submodel || ''}`.trim()
                      return {
                        label,
                        data: comparisonData[0]?.priceData.map(d => d[label]) || [],
                        borderColor: getProductColor(index),
                        backgroundColor: getProductColor(index),
                        borderWidth: 2,
                        pointRadius: 4,
                        pointHoverRadius: 6,
                        tension: 0.4,
                        spanGaps: true,
                      }
                    })
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      // Legend at bottom to save vertical space and handle many items better
                      legend: {
                        display: false, // Hidden as per user request to clean up UI
                      },
                      tooltip: {
                        backgroundColor: hslVar('--card'),
                        borderColor: hslVar('--border'),
                        borderWidth: 1,
                        titleColor: hslVar('--foreground'),
                        bodyColor: hslVar('--foreground'),
                        padding: 12,
                        cornerRadius: 8,
                        callbacks: {
                          label: (context) => {
                            const value = context.parsed.y
                            return value ? `${context.dataset.label}: ${formatPrice(value)}` : ''
                          }
                        }
                      }
                    },
                    scales: {
                      x: {
                        ...getScaleOptions(),
                        ticks: {
                          ...getScaleOptions().ticks,
                          // OPTIMIZATION: Prevent label overcrowding
                          autoSkip: true,
                          maxTicksLimit: 12,
                          maxRotation: 45,
                          minRotation: 0,
                        }
                      },
                      y: {
                        ...getScaleOptions(),
                        ticks: {
                          ...getScaleOptions().ticks,
                          callback: (value: any) => formatPrice(value)
                        }
                      }
                    },
                    interaction: {
                      mode: 'index' as const,
                      intersect: false,
                    }
                  }}
                />}
              </div>
            </div>
          </Card>
        </>
      )}

      {comparisonData.length === 0 && hasActiveFilters && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <Scale className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No hay modelos que coincidan</h3>

              Intenta ajustar los filtros para encontrar vehículos.

          </CardContent>
        </Card>
      )}
    </div>
  )
}
