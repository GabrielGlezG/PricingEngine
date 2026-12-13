import { useState, useEffect } from "react"
import { PriceEvolutionChart } from "@/components/PriceEvolutionChart"
import { useTheme } from "next-themes"
import { Chart as ChartJS } from "chart.js"
import { hslVar } from "@/lib/utils"
import { BrandHeader } from "@/components/BrandHeader"
import { DashboardFilters } from "@/components/DashboardFilters"
import { useInterconnectedFilters } from "@/hooks/useInterconnectedFilters"
import { InstitutionalHeader } from "@/components/InstitutionalHeader"

export default function PriceEvolution() {
  const { theme } = useTheme()
  const [chartKey, setChartKey] = useState(0)
  const [mounted, setMounted] = useState(false)
  
  const [filters, setFilters] = useState({
    tipoVehiculo: [] as string[],
    brand: [] as string[],
    model: [] as string[],
    submodel: [] as string[]
  })

  // Update ChartJS defaults and force remount when theme changes
  useEffect(() => {
    ChartJS.defaults.color = hslVar("--foreground")
    setMounted(false)
    setChartKey((prev) => prev + 1)
    
    const isMobile = window.innerWidth < 768
    const delay = isMobile ? 100 : 50
    
    const timer = setTimeout(() => setMounted(true), delay)
    return () => clearTimeout(timer)
  }, [theme])

  useEffect(() => {
    setMounted(true)
  }, [])

  // Fetch filter options using interconnected hook
  const { 
    tiposVehiculo, 
    brands, 
    models, 
    submodels 
  } = useInterconnectedFilters(filters, setFilters, "evolution");

  return (
    <div className="space-y-4 sm:space-y-6">
      <InstitutionalHeader 
        title="Evolución de Precios"
        description="Análisis histórico de tendencias y comportamiento del mercado a lo largo del tiempo."
      />

      {/* Brand Header when brands are selected */}
      {filters.brand.length > 0 && (
        <BrandHeader 
          brands={filters.brand}
          tipoVehiculo={filters.tipoVehiculo}
          models={filters.model}
        />
      )}

      {/* Filters - Sticky */}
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

      {mounted && (
        <PriceEvolutionChart
          key={`price-evolution-${chartKey}`}
          selectedBrand={filters.brand.length === 1 ? filters.brand[0] : ''}
          selectedCategory=""
          selectedModel={filters.model.length === 1 ? filters.model[0] : ''}
          selectedSubmodel={filters.submodel.length === 1 ? filters.submodel[0] : ''}
          brandFilters={filters.brand}
          modelFilters={filters.model}
          submodelFilters={filters.submodel}
          tipoVehiculoFilters={filters.tipoVehiculo}
        />
      )}
    </div>
  )
}
