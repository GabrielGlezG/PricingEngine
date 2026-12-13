import { useQuery } from "@tanstack/react-query";
import { fetchModelsData } from "@/lib/fetchModelsData";
import { useCurrency } from "@/contexts/CurrencyContext";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Package, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useMemo } from "react";

interface ModelsTableProps {
  filters: {
    tipoVehiculo?: string | string[];
    brand?: string | string[];
    model?: string | string[];
    submodel?: string | string[];
  };
  statusFilter?: 'active' | 'inactive';
}

interface ModelData {
  model: string;
  submodel: string | null;
  brand: string;
  name: string;
  estado: string | null;
  count: number;
  precio_con_bono: number | null;
  precio_lista: number | null;
  bono: number | null;
}

export function ModelsTable({ filters, statusFilter = 'active' }: ModelsTableProps) {
  const { formatPrice } = useCurrency();
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const { data: modelsData, isLoading } = useQuery({
    queryKey: ['models-table', filters, statusFilter],
    queryFn: async () => {
      return await fetchModelsData({ filters, statusFilter });
    },
    staleTime: 30000,
  });

  const handleExport = async () => {
    if (!modelsData || modelsData.length === 0) return;
    
    setIsExporting(true);
    try {
      const { exportModelsToExcel } = await import('@/lib/exportUtils');
      await exportModelsToExcel(modelsData, "$", (p) => p);
    } catch (error) {
      console.error("Export failed:", error);
    } finally {
      setIsExporting(false);
    }
  };

  // Filtered by local search
  const filteredData = useMemo(() => {
    if (!modelsData) return [];
    if (!searchTerm.trim()) return modelsData;

    const term = searchTerm.toLowerCase().trim();
    return modelsData.filter(m => 
      m.model?.toLowerCase().includes(term) ||
      m.brand?.toLowerCase().includes(term) ||
      m.submodel?.toLowerCase().includes(term) ||
      m.name?.toLowerCase().includes(term)
    );
  }, [modelsData, searchTerm]);

  // Pagination logic
  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedData = filteredData.slice(startIndex, endIndex);

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize: number) => {
    setItemsPerPage(newSize);
    setCurrentPage(1);
  };

  if (isLoading) {
    return (
      <Card className="border-border/50 shadow-md">
        <CardContent className="py-12">
          <LoadingSpinner size="lg" text="Cargando modelos..." />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border/50 shadow-md hover:shadow-lg transition-shadow">
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="card-title flex items-center gap-2 text-lg">
              <Package className="h-5 w-5 text-primary" />
              {statusFilter === 'active' ? 'Catálogo de Modelos Activos' : 'Modelos Inactivos / Discontinuados'}
            </CardTitle>
            <CardDescription className="subtitle mt-1">
              Desglose detallado de precios oficiales, bonos y descuentos vigentes por versión.
            </CardDescription>
          </div>
          
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handleExport} 
            disabled={isExporting || !modelsData || modelsData.length === 0}
            className="gap-2 shrink-0 self-start sm:self-auto"
          >
            {isExporting ? <LoadingSpinner size="sm" /> : <Download className="h-4 w-4" />}
            Exportar Excel
          </Button>
        </div>

        {/* Toolbar: Search input + Page Size Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar marca, modelo o versión..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="pl-9 h-9 text-xs sm:text-sm bg-background/50"
            />
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-muted-foreground">
            <span>
              Mostrando <strong>{filteredData.length > 0 ? startIndex + 1 : 0}</strong> a <strong>{Math.min(endIndex, filteredData.length)}</strong> de <strong>{filteredData.length}</strong> modelos
            </span>

            <div className="flex items-center gap-1.5 pl-2 border-l border-border/50">
              <span className="hidden sm:inline">Filas:</span>
              {[10, 25, 50].map((size) => (
                <button
                  key={size}
                  onClick={() => handlePageSizeChange(size)}
                  className={`px-2 py-0.5 rounded text-xs transition-colors ${
                    itemsPerPage === size 
                      ? "bg-primary text-primary-foreground font-semibold" 
                      : "bg-muted/50 hover:bg-muted text-muted-foreground"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        <div className="overflow-x-auto rounded-lg border border-border/40">
          <Table>
            <TableHeader className="bg-muted/40 sticky top-0 z-10 backdrop-blur-sm">
              <TableRow>
                <TableHead className="min-w-[180px] font-semibold">Modelo</TableHead>
                <TableHead className="min-w-[140px] font-semibold">Versión</TableHead>
                <TableHead className="text-right font-semibold">Precio c/Bono</TableHead>
                <TableHead className="text-right font-semibold">Precio Lista</TableHead>
                <TableHead className="text-right font-semibold">Bono</TableHead>
                <TableHead className="text-right font-semibold">% Descuento</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData?.map((model, index) => {
                const discountPct = (model.bono && model.precio_lista && model.precio_lista > 0)
                  ? (model.bono / model.precio_lista) * 100
                  : 0;
                
                const isNuevo = model.estado?.toLowerCase() === 'nuevo';
                
                return (
                  <TableRow key={`${model.brand}-${model.model}-${model.submodel}-${index}`} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{model.model}</span>
                        {isNuevo && statusFilter === 'active' && (
                          <Badge variant="success" className="text-[10px] px-1.5 py-0">Nuevo</Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground font-normal">{model.brand}</div>
                    </TableCell>
                    <TableCell className="font-medium text-xs sm:text-sm">
                      {model.submodel || '-'}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-primary">
                      {formatPrice(model.precio_con_bono || 0)}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {formatPrice(model.precio_lista || 0)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {model.bono && model.bono > 0 ? formatPrice(model.bono) : '-'}
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={discountPct > 0 ? 'text-green-600 font-bold bg-green-500/10 px-2 py-0.5 rounded-full text-xs' : 'text-muted-foreground text-xs'}>
                        {discountPct > 0 ? `${discountPct.toFixed(1)}%` : '-'}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
              {(!paginatedData || paginatedData.length === 0) && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    {searchTerm 
                      ? `No se encontraron modelos que coincidan con "${searchTerm}".`
                      : `No hay modelos ${statusFilter === 'inactive' ? 'inactivos' : 'activos'} para mostrar.`}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        
        {/* Paginación */}
        {totalPages > 1 && (
          <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              Página {currentPage} de {totalPages}
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="gap-1 h-8 px-2.5 text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Anterior</span>
              </Button>

              <div className="flex gap-1 mx-1">
                {[...Array(totalPages)].map((_, i) => {
                  const pageNum = i + 1;
                  if (
                    pageNum === 1 ||
                    pageNum === totalPages ||
                    (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                  ) {
                    return (
                      <Button
                        key={pageNum}
                        variant={currentPage === pageNum ? "default" : "outline"}
                        size="sm"
                        onClick={() => setCurrentPage(pageNum)}
                        className="w-8 h-8 p-0 text-xs"
                      >
                        {pageNum}
                      </Button>
                    );
                  } else if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                    return (
                      <span key={pageNum} className="flex items-center px-1 text-xs text-muted-foreground">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="gap-1 h-8 px-2.5 text-xs"
              >
                <span className="hidden sm:inline">Siguiente</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
