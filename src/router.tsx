import { Link, Route, Routes } from 'react-router-dom';
import { RedirectIfAuthenticated, RequireAuth, RequireRole } from '@/auth/route-guards';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { AuditPage } from '@/pages/audit/audit-page';
import { CompanyPage } from '@/pages/company-page';
import { DashboardPage } from '@/pages/dashboard-page';
import { LocationsPage } from '@/pages/locations/locations-page';
import { LoginPage } from '@/pages/login-page';
import { AddStockPage } from '@/pages/inventory/add-stock-page';
import { LowStockPage } from '@/pages/inventory/low-stock-page';
import { TransfersPage } from '@/pages/inventory/transfers-page';
import { MovementsPage } from '@/pages/inventory/movements-page';
import { StockPage } from '@/pages/inventory/stock-page';
import { PriceConfigPage } from '@/pages/prices/price-config-page';
import { PlusPricesPage } from '@/pages/prices/plus-prices-page';
import { NewPurchasePage } from '@/pages/purchases/new-purchase-page';
import { PayablePage } from '@/pages/purchases/payable-page';
import { PurchasesPage } from '@/pages/purchases/purchases-page';
import { SupplierPaymentsPage } from '@/pages/purchases/supplier-payments-page';
import { SuppliersPage } from '@/pages/purchases/suppliers-page';
import { QuotesPage } from '@/pages/quotes/quotes-page';
import { ProductReportPage } from '@/pages/reports/product-report-page';
import { ProductsReportPage } from '@/pages/reports/products-report-page';
import { ReportsPage } from '@/pages/reports/reports-page';
import { CashHistoryPage } from '@/pages/sales/cash-history-page';
import { CashPage } from '@/pages/sales/cash-page';
import { CustomerPage } from '@/pages/sales/customer-page';
import { CustomersPage } from '@/pages/sales/customers-page';
import { ReceivablesPage } from '@/pages/sales/receivables-page';
import { NewQuotePage, NewSalePage } from '@/pages/sales/new-sale-page';
import { SalesDayPage } from '@/pages/sales/sales-day-page';
import { PricesPage } from '@/pages/prices/prices-page';
import { CatalogsPage } from '@/pages/products/catalogs-page';
import { LabelsPage } from '@/pages/products/labels-page';
import { PackagingPage } from '@/pages/products/packaging-page';
import { ProductsPage } from '@/pages/products/products-page';
import { ProfilePage } from '@/pages/profile-page';
import { UsersPage } from '@/pages/users/users-page';

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
      <p className="text-5xl font-bold text-primary">404</p>
      <p className="text-muted-foreground">La página que buscas no existe.</p>
      <Button asChild variant="outline">
        <Link to="/">Volver al inicio</Link>
      </Button>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<RedirectIfAuthenticated />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="empresa/mi-perfil" element={<ProfilePage />} />

          <Route element={<RequireRole roles={['ADMIN', 'BRANCH_ADMIN']} />}>
            <Route path="empresa/usuarios" element={<UsersPage />} />
            <Route path="empresa/sedes" element={<LocationsPage />} />
            <Route path="empresa/auditoria" element={<AuditPage />} />
          </Route>

          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="empresa/informacion" element={<CompanyPage />} />
          </Route>

          <Route path="productos" element={<ProductsPage />} />
          <Route path="productos/empaques" element={<PackagingPage />} />
          <Route element={<RequireRole roles={['ADMIN', 'INVENTORY']} />}>
            <Route path="productos/catalogos" element={<CatalogsPage />} />
          </Route>
          <Route element={<RequireRole roles={['ADMIN', 'BRANCH_ADMIN', 'INVENTORY']} />}>
            <Route path="productos/etiquetas" element={<LabelsPage />} />
          </Route>

          <Route path="inventario" element={<StockPage />} />
          <Route path="inventario/envios" element={<TransfersPage />} />
          <Route element={<RequireRole roles={['ADMIN', 'BRANCH_ADMIN']} />}>
            <Route path="inventario/anadir-stock" element={<AddStockPage />} />
          </Route>
          <Route path="inventario/bajo-stock" element={<LowStockPage />} />
          <Route element={<RequireRole roles={['ADMIN', 'BRANCH_ADMIN', 'SELLER']} />}>
            <Route path="ventas/nueva" element={<NewSalePage />} />
            <Route path="ventas" element={<SalesDayPage />} />
            <Route path="ventas/cotizaciones" element={<QuotesPage />} />
            <Route path="ventas/cotizaciones/nueva" element={<NewQuotePage />} />
            <Route path="ventas/caja" element={<CashPage />} />
            <Route path="ventas/cobranza" element={<ReceivablesPage />} />
            <Route path="ventas/clientes/:id" element={<CustomerPage />} />
          </Route>
          <Route element={<RequireRole roles={['ADMIN', 'BRANCH_ADMIN']} />}>
            <Route path="ventas/cajas" element={<CashHistoryPage />} />
            <Route path="reportes" element={<ReportsPage />} />
            <Route path="reportes/productos" element={<ProductsReportPage />} />
            <Route path="reportes/productos/:id" element={<ProductReportPage />} />
          </Route>
          <Route path="ventas/clientes" element={<CustomersPage />} />
          <Route path="precios" element={<PricesPage />} />
          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="precios/configuracion" element={<PriceConfigPage />} />
            <Route path="precios/plus" element={<PlusPricesPage />} />
            <Route path="compras/por-pagar" element={<PayablePage />} />
            <Route path="compras/pagos" element={<SupplierPaymentsPage />} />
          </Route>
          <Route element={<RequireRole roles={['ADMIN', 'INVENTORY']} />}>
            <Route path="compras" element={<PurchasesPage />} />
            <Route path="compras/nueva" element={<NewPurchasePage />} />
            <Route path="compras/proveedores" element={<SuppliersPage />} />
          </Route>
          <Route path="inventario/movimientos" element={<MovementsPage />} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
