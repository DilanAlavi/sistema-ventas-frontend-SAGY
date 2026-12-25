export type Role = 'ADMIN' | 'BRANCH_ADMIN' | 'SELLER' | 'INVENTORY';
export type LocationType = 'HEADQUARTERS' | 'BRANCH' | 'WAREHOUSE';
export type CiExtension = 'LP' | 'CB' | 'SC' | 'OR' | 'PT' | 'CH' | 'TJ' | 'BE' | 'PD';
export type SessionEndReason = 'MANUAL' | 'INACTIVITY' | 'EXPIRED' | 'FORCED';

export interface LocationSummary {
  id: string;
  code: string;
  name: string;
  type: LocationType;
}

export interface Location extends LocationSummary {
  address: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { users: number };
}

export interface UserSummary {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
}

export interface User {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  secondLastName: string | null;
  ciNumber: string;
  ciComplement: string | null;
  ciExtension: CiExtension;
  email: string;
  phone: string;
  address: string;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
  locationId: string;
  location: LocationSummary;
  createdBy: UserSummary | null;
}

export interface Company {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  logo: string | null;
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

type AuditUser = UserSummary & {
  role: Role;
  location: { id: string; name: string };
};

export interface UserSession {
  id: string;
  userId: string;
  startedAt: string;
  lastActivityAt: string;
  endedAt: string | null;
  endReason: SessionEndReason | null;
  ipAddress: string | null;
  userAgent: string | null;
  user?: AuditUser;
}

export interface AuditLog {
  id: string;
  userId: string | null;
  sessionId: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  locationId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user?: AuditUser | null;
}

export interface UserActivity {
  sessions: UserSession[];
  logs: AuditLog[];
}

/** Un día anterior: lo vendido hasta esta misma hora y en todo el día */
export interface DashboardPrevious {
  date: string;
  soFar: string;
  net: string;
}

export interface DashboardTop {
  id: string;
  code: string;
  name: string;
  units: number;
  net: string;
}

/** Panel de inicio: cada rol recibe solo sus partes */
export interface Dashboard {
  scope: 'company' | 'location' | 'seller' | 'inventory';
  /** Hoy en Bolivia (YYYY-MM-DD) */
  date: string;
  locations?: { id: string; name: string }[];
  sales?: {
    today: { net: string; sales: number; averageTicket: string; returned: string };
    yesterday?: DashboardPrevious;
    lastWeek?: DashboardPrevious;
    days?: ReportRow[];
  };
  top?: { today: DashboardTop[]; month?: DashboardTop[] };
  cash?: {
    id: string;
    number: number;
    openedAt: string;
    user: { firstName: string; lastName: string };
    location: { id: string; name: string };
  }[];
  receivable?: { total: string; customers: number; overdue: string; overdueCustomers: number };
  payable?: { total: string; purchases: number; suppliers: number };
  quotes?: { valid: number; validTotal: string; from: string; created: number; converted: number };
  transfers?: { pending: number; oldest: string | null };
  team?: { active: number; online: number; failedLogins: number };
}

// ─────────────────────────────── Productos ───────────────────────────────

export type BaseUnit = 'PIEZA' | 'UNIDAD';
export type PackagingType = 'BOX_PACKAGE' | 'BOX' | 'PACKAGE' | 'NONE';

export interface CatalogItem {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { products: number };
}

export interface Product {
  id: string;
  code: string;
  name: string;
  alternativeNames: string[];
  barcode: string;
  baseUnit: BaseUnit;
  unitsPerPackage: number | null;
  packagesPerBox: number | null;
  unitsPerBox: number | null;
  isActive: boolean;
  brandId: string;
  categoryId: string;
  createdAt: string;
  updatedAt: string;
  brand: { id: string; name: string };
  category: { id: string; name: string };
  createdBy: UserSummary | null;
  /** Miniatura de la foto principal (dirección temporal) */
  imageUrl?: string | null;
}

export interface PackagingSummary {
  total: number;
  BOX_PACKAGE: number;
  BOX: number;
  PACKAGE: number;
  NONE: number;
}

export interface ImportReport {
  fileName: string;
  totalRows: number;
  created: number;
  failed: number;
  createdItems: { row: number; code: string; name: string; barcode: string }[];
  errors: { row: number; code: string | null; name: string | null; errors: string[] }[];
  newBrands: string[];
}

// ─────────────────────────────── Inventario ───────────────────────────────

export type StockUnit = 'PIEZA' | 'PAQUETE' | 'CAJA';
export type StockStatus = 'OUT' | 'LOW' | 'OK' | 'NO_MIN';
export type MovementType =
  | 'INITIAL'
  | 'ENTRY'
  | 'ADJUSTMENT'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'TRANSFER_RETURN'
  | 'SALE'
  | 'SALE_CANCEL'
  | 'RETURN'
  | 'PURCHASE_CANCEL';

export type InventoryProduct = Pick<
  Product,
  | 'id'
  | 'code'
  | 'name'
  | 'alternativeNames'
  | 'barcode'
  | 'baseUnit'
  | 'unitsPerPackage'
  | 'packagesPerBox'
  | 'unitsPerBox'
  | 'isActive'
  | 'brand'
  | 'category'
>;

export interface StockLevelLite {
  locationId: string;
  quantity: number;
  minQty: number | null;
  minUnit: StockUnit | null;
  minBase: number | null;
}

export type StockListResponse = Paginated<InventoryProduct & { stockLevels: StockLevelLite[] }> & {
  locations: LocationSummary[];
};

export interface StockMovement {
  id: string;
  productId: string;
  locationId: string;
  type: MovementType;
  quantity: number;
  balanceAfter: number;
  boxes: number;
  packages: number;
  pieces: number;
  reason: string | null;
  note: string | null;
  createdAt: string;
  location: LocationSummary;
  user: UserSummary | null;
  product?: Pick<
    Product,
    'id' | 'code' | 'name' | 'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'
  >;
}

export interface ProductStockDetail {
  product: InventoryProduct;
  total: number;
  stocks: {
    location: LocationSummary;
    quantity: number;
    minQty: number | null;
    minUnit: StockUnit | null;
    minBase: number | null;
    status: StockStatus;
    canManage: boolean;
  }[];
  movements: StockMovement[];
}

export interface LowStockRow {
  id: string;
  productId: string;
  locationId: string;
  quantity: number;
  minQty: number | null;
  minUnit: StockUnit | null;
  minBase: number | null;
  status: StockStatus;
  missing: number;
  product: InventoryProduct;
  location: LocationSummary;
}

export type LowStockResponse = Paginated<LowStockRow> & { outCount: number; lowCount: number };

export interface StockAlerts {
  count: number;
  outCount: number;
  items: LowStockRow[];
  incomingTransfers: number;
}

// ─────────────────────────────── Envíos ───────────────────────────────

export type TransferStatus = 'IN_TRANSIT' | 'RECEIVED' | 'REJECTED' | 'CANCELLED';

export type PickerProduct = Pick<
  Product,
  'id' | 'code' | 'name' | 'barcode' | 'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'
> & { brand: { name: string }; available: number; imageUrl?: string | null };

export interface TransferItem {
  id: string;
  productId: string;
  quantity: number;
  unitQty: number;
  unit: StockUnit;
  receivedQuantity: number | null;
  product: Pick<
    Product,
    'id' | 'code' | 'name' | 'barcode' | 'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox'
  >;
}

export interface Transfer {
  id: string;
  number: number;
  originId: string;
  destinationId: string;
  status: TransferStatus;
  note: string | null;
  hasDifferences: boolean;
  createdAt: string;
  closedAt: string | null;
  closeNote: string | null;
  origin: LocationSummary;
  destination: LocationSummary;
  createdBy: UserSummary;
  closedBy: UserSummary | null;
  canReceive: boolean;
  canCancel: boolean;
}

export type TransferListItem = Transfer & {
  items: { quantity: number; receivedQuantity: number | null; product: { code: string; name: string } }[];
};

export type TransferDetail = Transfer & { items: TransferItem[] };

// ─────────────────────────────── Precios ───────────────────────────────

export type PresentationKind =
  | 'PIEZA'
  | 'PAR'
  | 'JUEGO'
  | 'DOCENA'
  | 'MEDIA_DOCENA'
  | 'PAQUETE'
  | 'CAJA'
  | 'OTRO';
export type PriceMode = 'FIXED' | 'DERIVED';

export interface PriceList {
  id: string;
  name: string;
  sortOrder: number;
  isWholesale: boolean;
  /** Precio Plus: solo el Admin lo asigna */
  isSpecial: boolean;
  fallbackListId: string | null;
  isActive: boolean;
  fallback?: { id: string; name: string } | null;
}

export interface PriceZone {
  id: string;
  name: string;
  isActive: boolean;
  locations?: (LocationSummary & { isActive: boolean })[];
}

export interface PriceConfig {
  zones: PriceZone[];
  lists: PriceList[];
  sellingLocations: (LocationSummary & { priceZoneId: string | null })[];
}

export interface EffectiveCell {
  amount: string;
  perUnit: string | null;
  mode: PriceMode;
  inherited: string | null;
  derivedFrom: string | null;
  belowCost: boolean;
}

export interface EffectivePresentation {
  id: string;
  kind: PresentationKind;
  name: string;
  units: number | null;
  costPrice?: string | null;
  prices: Record<string, EffectiveCell | null>;
  /** Solo en la caja: precios por cantidad de cada tipo de cliente */
  tiers?: Record<string, { minUnits: number; amount: string }[]>;
}

export interface PriceTierRow {
  presentationId: string;
  zoneId: string;
  priceListId: string;
  minUnits: number;
  amount: string;
}

export interface PricedProduct {
  id: string;
  code: string;
  name: string;
  baseUnit: BaseUnit;
  unitsPerPackage: number | null;
  packagesPerBox: number | null;
  unitsPerBox: number | null;
  saleMultiple: number;
  wholesaleClosedOnly: boolean;
  brand: { id: string; name: string };
  category: { id: string; name: string };
}

export type PriceListResponse = Paginated<PricedProduct & { presentations: EffectivePresentation[] }> & {
  zoneId: string | null;
  lists: PriceList[];
};

export interface PresentationRaw {
  id: string;
  kind: PresentationKind;
  name: string;
  units: number | null;
  effectiveUnits: number | null;
  costPrice?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface PriceCellRaw {
  presentationId: string;
  zoneId: string;
  priceListId: string;
  mode: PriceMode;
  amount: string | null;
  sourcePresentationId: string | null;
}

export interface PriceHistoryEntry {
  id: string;
  presentation: string;
  zone: string | null;
  priceList: string | null;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  user: UserSummary;
}

export interface ProductPriceDetail {
  product: PricedProduct;
  presentations: PresentationRaw[];
  prices: PriceCellRaw[];
  effective: Record<string, EffectivePresentation[]>;
  lists: PriceList[];
  zones: PriceZone[];
  history: PriceHistoryEntry[];
  tiers: PriceTierRow[];
}

export interface PriceImportReport {
  fileName: string;
  totalRows: number;
  productsUpdated: number;
  changes: number;
  errors: { row: number; code: string | null; errors: string[] }[];
}

// ─────────────────────────────── Ventas ───────────────────────────────

export interface Customer {
  id: string;
  name: string;
  documentNumber: string | null;
  phone: string | null;
  priceListId: string;
  isActive: boolean;
  createdAt: string;
  creditEnabled: boolean;
  creditLimit: string;
  creditDays: number;
  priceList: { id: string; name: string; isWholesale: boolean; isSpecial: boolean };
  /** Estados Plus del cliente */
  plusGroups?: { group: { name: string; isMain: boolean; products: { productId: string }[] } }[];
}

export interface CatalogItem {
  id: string;
  code: string;
  name: string;
  barcode: string;
  brand: { name: string };
  baseUnit: BaseUnit;
  saleMultiple: number;
  wholesaleClosedOnly: boolean;
  minClosedUnits: number | null;
  imageUrl?: string | null;
  exactMatch: boolean;
  presentations: EffectivePresentation[];
}

export interface CatalogResponse {
  location: { id: string; name: string; zone: string };
  defaultListId: string;
  items: CatalogItem[];
}

export interface SellingLocation extends LocationSummary {
  priceZone: { id: string; name: string } | null;
}

export type QuoteState = 'VALID' | 'EXPIRED' | 'CONVERTED' | 'CANCELLED';

export interface QuoteItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  presentationId: string;
  presentationName: string;
  units: number;
  quantity: number;
  unitPrice: string;
  subtotal: string;
}

export interface Quote {
  id: string;
  number: number;
  customerId: string | null;
  customerName: string;
  customerDocument: string | null;
  phone: string | null;
  priceListName: string;
  validUntil: string;
  state: QuoteState;
  total: string;
  note: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  location: { id: string; name: string };
  user: UserSummary;
  /** Venta en la que se convirtió */
  sale: { id: string; number: number; createdAt: string } | null;
  // Solo en el detalle
  cancelledBy?: UserSummary | null;
  items?: QuoteItem[];
  canConvert?: boolean;
  canCancel?: boolean;
  _count?: { items: number };
}

/** Cotización lista para la caja, con los precios de hoy */
export interface QuoteCart {
  quote: Quote;
  /** null si no tiene cliente registrado o está desactivado */
  customer: Customer | null;
  products: Omit<CatalogItem, 'exactMatch'>[];
}

export interface SaleItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  presentationName: string;
  units: number;
  quantity: number;
  unitPrice: string;
  subtotal: string;
  returnedQuantity: number;
}

export interface SaleReturn {
  id: string;
  number: number;
  reason: string;
  total: string;
  stockReturned: boolean;
  createdAt: string;
  user: UserSummary;
  /** Caja de donde salió el efectivo (null: solo bajó la deuda) */
  cashSession: { number: number } | null;
  creditAmount: string;
  items: {
    id: string;
    quantity: number;
    unitPrice: string;
    subtotal: string;
    saleItem: Pick<SaleItem, 'productCode' | 'productName' | 'presentationName' | 'units'>;
  }[];
}

export interface Sale {
  id: string;
  number: number;
  locationId: string;
  zoneName: string;
  customerId: string | null;
  customerName: string;
  customerDocument: string | null;
  priceListName: string;
  total: string;
  paid: string;
  change: string;
  creditAmount: string;
  /** Solo en el detalle: lo que falta pagar */
  creditBalance?: string;
  dueDate: string | null;
  creditNote: string | null;
  creditAuthorizedBy?: UserSummary | null;
  status: 'COMPLETED' | 'CANCELLED';
  stockDeducted: boolean;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  location: { id: string; name: string };
  seller: UserSummary;
  cancelledBy?: UserSummary | null;
  items?: SaleItem[];
  returns?: SaleReturn[];
  quote?: { id: string; number: number } | null;
  returnedTotal: string;
  canCancel?: boolean;
  canReturn?: boolean;
  _count?: { items: number };
}

export type SalesListResponse = Paginated<Sale> & {
  summary: {
    completedCount: number;
    completedTotal: string;
    returnsCount: number;
    returnsTotal: string;
    /** Vendido menos devuelto */
    netTotal: string;
    /** De lo vendido, cuánto fue a crédito */
    creditTotal: string;
    cancelledCount: number;
    bySeller: { seller: UserSummary; count: number; total: string }[];
  };
};

export type CashMovementType = 'INCOME' | 'WITHDRAWAL' | 'REFUND' | 'CREDIT_PAYMENT';

export interface CashMovement {
  id: string;
  type: CashMovementType;
  amount: string;
  reason: string;
  createdAt: string;
  user: UserSummary;
}

/** Turno de caja en el historial */
export interface CashSessionRow {
  id: string;
  number: number;
  status: 'OPEN' | 'CLOSED';
  locationId: string;
  openedAt: string;
  closedAt: string | null;
  openingAmount: string;
  expectedAmount: string | null;
  countedAmount: string | null;
  difference: string | null;
  closingNote: string | null;
  adminNote: string | null;
  adminNoteAt: string | null;
  adminNoteBy: UserSummary | null;
  location: LocationSummary;
  user: UserSummary;
}

export interface CashSession extends CashSessionRow {
  movements: CashMovement[];
  summary: {
    salesCount: number;
    salesTotal: string;
    creditSales?: string;
    cancelledCount: number;
    cancelledTotal: string;
    refunds: string;
    creditPayments: string;
    income: string;
    withdrawals: string;
    expected: string;
  };
}

export interface ReceivableRow {
  id: string;
  name: string;
  documentNumber: string | null;
  phone: string | null;
  sales: number;
  balance: string;
  overdue: string;
  daysLate: number;
  lastPayment: { createdAt: string; amount: string } | null;
}

export type ReceivablesResponse = Paginated<ReceivableRow> & {
  summary: { customers: number; balance: string; overdue: string };
};

/** Cuenta corriente de un cliente */
/** Historial de un cliente: compras de la más reciente a la más antigua */
export interface CustomerPurchases extends Paginated<{
  id: string;
  number: number;
  createdAt: string;
  status: Sale['status'];
  total: string;
  creditAmount: string;
  returnedTotal: string;
  location: { id: string; name: string };
  seller: UserSummary;
  _count: { items: number };
}> {
  summary: {
    /** Comprado menos devuelto */
    net: string;
    bought: string;
    returned: string;
    purchases: number;
    cancelled: number;
    averageTicket: string;
    firstPurchase: string | null;
    lastPurchase: string | null;
    daysSinceLast: number | null;
    /** null: compró en un solo día */
    everyDays: number | null;
  };
  locations: { id: string; name: string }[];
}

/** Lo que un cliente lleva en una sucursal */
export interface CustomerLocationProducts {
  id: string;
  name: string;
  products: {
    id: string;
    code: string;
    name: string;
    units: number;
    net: string;
    purchases: number;
    lastPurchase: string;
    daysSince: number;
  }[];
}

export interface CustomerAccount {
  customer: {
    id: string;
    name: string;
    documentNumber: string | null;
    phone: string | null;
    priceList: string;
    creditEnabled: boolean;
    creditLimit: string;
    creditDays: number;
  };
  balance: string;
  overdue: string;
  daysLate: number;
  available: string;
  debts: {
    saleId: string;
    number: number;
    location: string;
    createdAt: string;
    dueDate: string;
    credit: string;
    balance: string;
    daysLate: number;
  }[];
  statement: {
    type: 'SALE' | 'PAYMENT' | 'RETURN' | 'CANCEL';
    id: string;
    date: string;
    number: string;
    detail: string;
    location: string;
    charge: string | null;
    credit: string | null;
    balance: string;
  }[];
}

export interface PlusCustomer {
  id: string;
  name: string;
  documentNumber: string | null;
  phone: string | null;
  isActive: boolean;
  priceList: { id: string; name: string };
}

export interface PlusGroup {
  id: string;
  name: string;
  isMain: boolean;
  customers: PlusCustomer[];
  products: { id: string; code: string; name: string }[];
}

export interface PlusOverview {
  plusListId: string | null;
  products: {
    id: string;
    code: string;
    name: string;
    isActive: boolean;
    prices: { presentation: string; sortOrder: number; amount: string | null; derived: boolean }[];
  }[];
  groups: PlusGroup[];
}

// ───────────── Reportes ─────────────

export interface ReportRow {
  key: string;
  name: string;
  sales: number;
  sold: string;
  returned: string;
  /** Vendido menos devuelto */
  net: string;
}

export interface ReportItemRow {
  name: string;
  units: number;
  net: string;
}

export interface SalesReport {
  from: string;
  to: string;
  summary: {
    net: string;
    sold: string;
    sales: number;
    averageTicket: string;
    cancelled: number;
    cancelledTotal: string;
    returns: number;
    returned: string;
    cash: string;
    credit: string;
  };
  days: ReportRow[];
  locations: ReportRow[];
  sellers: ReportRow[];
  types: ReportRow[];
  categories: ReportItemRow[];
  brands: ReportItemRow[];
}

/** Piezas y monto ya sin devoluciones; `sales` = en cuántas ventas */
export interface SoldFigures {
  units: number;
  net: string;
  sales: number;
}

export interface ReportedProduct extends SoldFigures {
  id: string;
  code: string;
  name: string;
  category: string;
  brand: string;
  /** Código, nombres y código de barras, para buscar */
  search: string;
  active: boolean;
  stock: number;
  lastSale: string | null;
  daysSince: number | null;
  byLocation: Record<string, SoldFigures>;
}

export type SoldAt = SoldFigures & { id: string; name: string };

export interface ProductsReport {
  from: string;
  to: string;
  customer: string | null;
  totals: SoldFigures;
  locations: SoldAt[];
  products: ReportedProduct[];
}

export interface ProductDetailReport {
  product: { id: string; code: string; name: string; active: boolean; category: string; brand: string; stock: number };
  totals: SoldFigures;
  months: (SoldFigures & { month: string })[];
  locations: SoldAt[];
  presentations: (SoldFigures & { name: string; pieces: number; quantity: number })[];
  customers: SoldAt[];
}

// ───────────── Compras y proveedores ─────────────

export type FileKind = 'PRODUCT_IMAGE' | 'PURCHASE_INVOICE' | 'PURCHASE_GOODS' | 'PAYMENT_RECEIPT';

type Person = Pick<UserSummary, 'id' | 'firstName' | 'lastName'>;

export interface StoredFile {
  id: string;
  kind: FileKind;
  name: string;
  mimeType: string;
  size: number;
  isMain: boolean;
  createdAt: string;
  user: Person | null;
  url: string | null;
  thumbUrl: string | null;
}

export interface Supplier {
  id: string;
  name: string;
  documentNumber: string | null;
  phone: string | null;
  city: string | null;
  address: string | null;
  contact: string | null;
  notes: string | null;
  isActive: boolean;
  /** Solo para el Admin */
  purchased?: string;
  due?: string;
}

export type PurchaseStatus = 'ORDERED' | 'RECEIVED' | 'CANCELLED';
export type PaymentState = 'PENDING' | 'PARTIAL' | 'PAID';
export type SupplierPaymentMethod = 'CASH' | 'TRANSFER' | 'QR' | 'CHECK';

export interface PurchaseItem {
  id: string;
  productId: string;
  unit: StockUnit;
  unitsPer: number;
  quantity: number;
  /** Lo pedido, en piezas o unidades */
  baseQuantity: number;
  receivedQuantity: number | null;
  /** Solo para el Admin; null = falta el costo */
  unitCost?: string | null;
  subtotal?: string | null;
  product: Pick<Product, 'id' | 'code' | 'name' | 'barcode' | 'baseUnit' | 'unitsPerPackage' | 'packagesPerBox' | 'unitsPerBox' | 'imageUrl'>;
}

/** Los montos llegan solo al Admin */
export interface Purchase {
  id: string;
  number: number;
  status: PurchaseStatus;
  date: string;
  invoiceNumber: string | null;
  notes: string | null;
  hasDifferences: boolean;
  createdAt: string;
  receivedAt: string | null;
  receiveNote: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  supplier: Pick<Supplier, 'id' | 'name' | 'documentNumber' | 'phone' | 'city'>;
  location: LocationSummary;
  createdBy: UserSummary;
  receivedBy: UserSummary | null;
  cancelledBy: UserSummary | null;
  items: PurchaseItem[];
  total?: string | null;
  paid?: string;
  due?: string | null;
  overpaid?: string;
  paymentState?: PaymentState | null;
  canReceive: boolean;
  canCancel: boolean;
}

export interface PurchaseDetail extends Purchase {
  payments: {
    id: string;
    number: number;
    date: string;
    method: SupplierPaymentMethod;
    reference: string | null;
    cancelledAt: string | null;
    amount: string;
  }[];
}

export interface PurchaseBalance {
  id: string;
  number: number;
  status: PurchaseStatus;
  date: string;
  invoiceNumber: string | null;
  location: string;
  total: string | null;
  paid: string;
  balance: string;
  overpaid: string;
  paymentState: PaymentState | null;
  days: number;
}

export interface SupplierPayment {
  id: string;
  number: number;
  amount: string;
  date: string;
  method: SupplierPaymentMethod;
  reference: string | null;
  note: string | null;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  supplier: { id: string; name: string };
  user: Person;
  cancelledBy: Person | null;
  receipts: number;
  purchases: { id: string; number: number; amount: string }[];
}

export interface SupplierAccount {
  supplier: Supplier;
  purchased: string;
  paid: string;
  due: string;
  advances: string;
  overpaid: string;
  withoutCost: number;
  purchases: PurchaseBalance[];
  payments: SupplierPayment[];
}

export interface PayableSupplier {
  id: string;
  name: string;
  phone: string | null;
  city: string | null;
  due: string;
  oldest: string;
  days: number;
  purchases: PurchaseBalance[];
}

export interface PayableResponse {
  total: string;
  purchases: number;
  withoutCost: number;
  suppliers: PayableSupplier[];
}

export interface CostChange {
  product: { id: string; code: string; name: string };
  presentations: {
    id: string;
    name: string;
    units: number;
    before: string | null;
    after: string;
    changes: boolean;
  }[];
}

export interface ProductPurchase {
  id: string;
  purchaseId: string;
  number: number;
  date: string;
  status: PurchaseStatus;
  supplier: { id: string; name: string };
  location: string;
  unit: StockUnit;
  unitsPer: number;
  quantity: number;
  baseQuantity: number;
  unitCost: string | null;
  pieceCost: string | null;
  subtotal: string | null;
}
