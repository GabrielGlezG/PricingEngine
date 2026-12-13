import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider } from "./contexts/AuthContext";
import { CurrencyProvider } from "./contexts/CurrencyContext";
import { LastUpdateProvider } from "./contexts/LastUpdateContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { NewLayout } from "./components/NewLayout";
import { LoadingSpinner } from "./components/LoadingSpinner";

// Lazy-loaded routes for optimal initial bundle size (Code Splitting)
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Upload = lazy(() => import("./pages/Upload"));
const Compare = lazy(() => import("./pages/Compare"));
const Destacados = lazy(() => import("./pages/Destacados"));
const PriceEvolution = lazy(() => import("./pages/PriceEvolution"));
const Subscription = lazy(() => import("./pages/Subscription"));
const Admin = lazy(() => import("./pages/Admin"));
const Login = lazy(() => import("./pages/Login"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const PageLoader = () => (
  <div className="flex h-[60vh] w-full items-center justify-center">
    <LoadingSpinner size="lg" text="Cargando módulo..." />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          <CurrencyProvider>
            <LastUpdateProvider>
              <BrowserRouter>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />
                    
                    <Route path="/dashboard" element={
                      <ProtectedRoute requireSubscription={true}>
                        <NewLayout>
                          <Dashboard />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    <Route path="/upload" element={
                      <ProtectedRoute requireAdmin={true}>
                        <NewLayout>
                          <Upload />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    <Route path="/compare" element={
                      <ProtectedRoute requireSubscription={true}>
                        <NewLayout>
                          <Compare />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    <Route path="/insights" element={
                      <ProtectedRoute requireSubscription={true}>
                        <NewLayout>
                          <Destacados />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    {/* Backward compatibility redirect */}
                    <Route path="/destacados" element={<Navigate to="/insights" replace />} />
                    
                    <Route path="/price-evolution" element={
                      <ProtectedRoute requireSubscription={true}>
                        <NewLayout>
                          <PriceEvolution />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    <Route path="/subscription" element={
                      <ProtectedRoute requireSubscription={false} allowWithoutProfile={true}>
                        <NewLayout>
                          <Subscription />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    <Route path="/admin" element={
                      <ProtectedRoute requireAdmin={true}>
                        <NewLayout>
                          <Admin />
                        </NewLayout>
                      </ProtectedRoute>
                    } />
                    
                    {/* Catch-all 404 */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </LastUpdateProvider>
          </CurrencyProvider>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
