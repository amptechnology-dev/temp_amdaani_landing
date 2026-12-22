import {
  LayoutDashboard,
  Package,
  Users,
  ShoppingCart,
  Receipt,
  Wallet,
  FileText,
  TrendingUp,
  PackageSearch,
  BarChart3,
  FileBarChart,
  PieChart,
  Landmark,
  UserCheck,
  Building2,
  CreditCard,
  BookOpen,
  MessageSquareHeart,
  LifeBuoy,
  ShieldCheck,
  HandCoins,
  ClipboardList,
  Ban,
  CalendarClock,
  Layers,
  Truck,
} from "lucide-react";

// -----------------------------------------
// Reports sub-items (single source of truth)
// hideForStaff: true  ->  role STAFF hole sidebar-e dekhabe na
// feature: "xyz"      ->  plan-e oi feature na thakle locked dekhabe
// requiresBatch: true ->  store-e batch tracking ON na thakle dekhabe na
// -----------------------------------------
export const reportSubItems = [
  {
    title: "Sales Report",
    url: "/dashboard/reports/sales",
    icon: TrendingUp,
    key: "sales",
  },
  {
    title: "Product Report",
    url: "/dashboard/reports/products",
    icon: Package,
    key: "products",
  },
  {
    title: "Product Wise Sales",
    url: "/dashboard/reports/product-wise-sales",
    icon: BarChart3,
    key: "productWiseSales",
  },
  {
    title: "Expense Report",
    url: "/dashboard/reports/expenses",
    icon: Wallet,
    key: "expenses",
  },
  {
    title: "GST Report",
    url: "/dashboard/reports/gst",
    icon: FileBarChart,
    key: "gst",
  },
  {
    title: "Stock Report",
    url: "/dashboard/reports/stock",
    icon: PackageSearch,
    key: "stock",
    requiresStock: true,
    feature: "stockManagement",
  },
  {
    title: "Expiry Report",
    url: "/dashboard/reports/expiry",
    icon: CalendarClock,
    key: "expiry",
    requiresBatch: true,
  },
  {
    title: "Batch Wise Stock Report",
    url: "/dashboard/reports/batch-stock",
    icon: Layers,
    key: "batchStock",
    requiresBatch: true,
  },
  {
    title: "Profit & Loss Report",
    url: "/dashboard/reports/profit-loss",
    icon: PieChart,
    key: "profitLoss",
  },
  {
    title: "Purchase Report",
    url: "/dashboard/reports/purchase",
    icon: ShoppingCart,
    key: "purchase",
    requiresPurchaseOrder: true,
    feature: "purchaseManagement",
    hideForStaff: true,
  },
  {
    title: "Creditors Report",
    url: "/dashboard/reports/creditors",
    icon: Landmark,
    key: "creditors",
  },
  {
    title: "Debtors Report",
    url: "/dashboard/reports/debtors",
    icon: UserCheck,
    key: "debtors",
  },
  {
    key: "due-collection-report",
    title: "Due Collection Report",
    url: "/dashboard/reports/due-collection-report",
    icon: HandCoins,
  },
  {
    key: "loading-sheet",
    title: "Loading Sheet Report",
    url: "/dashboard/reports/loading-sheet",
    icon: Truck,
    feature: "orders",
  },
  {
    key: "cancelled-sales",
    title: "Cancelled Sales Report",
    url: "/dashboard/reports/cancelled-sales",
    icon: Ban,
  },
  {
    key: "cancelled-purchase",
    title: "Cancelled Purchase Report",
    url: "/dashboard/reports/cancelled-purchase",
    icon: Ban,
    requiresPurchaseOrder: true,
    feature: "purchaseManagement",
    hideForStaff: true,
  },
];

// -----------------------------------------
// Grouped sidebar sections (single source of truth)
// -----------------------------------------
export const sections = [
  {
    label: "Menu",
    items: [{ title: "Overview", url: "/dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Master",
    items: [
      { title: "Items", url: "/dashboard/items", icon: Package },
      {
        title: "Vendors",
        url: "/dashboard/vendors",
        icon: Users,
        requiresPurchaseOrder: true,
        feature: "purchaseManagement",
        hideForStaff: true,
      },
      { title: "Customers", url: "/dashboard/customers", icon: Users },
    ],
  },
  {
    label: "Billing & Other Expenses",
    items: [
      {
        title: "Purchase",
        url: "/dashboard/purchase",
        icon: ShoppingCart,
        requiresPurchaseOrder: true,
        feature: "purchaseManagement",
        hideForStaff: true,
      },
      {
        title: "Orders",
        url: "/dashboard/orders",
        icon: ClipboardList,
        feature: "orders",
      },
      {
        title: "Quotations",
        url: "/dashboard/quotations",
        icon: FileText,
        feature: "orders",
      },
      { title: "Sales", url: "/dashboard/sales", icon: Receipt },
      { title: "Other Expenses", url: "/dashboard/expenses", icon: Wallet },
    ],
  },
  {
    label: "Reports & Insights",
    items: [
      {
        title: "All Transactions",
        url: "/dashboard/transactions",
        icon: FileText,
      },
    ],
  },
  {
    label: "Business Setup",
    items: [
      { title: "Business Profile", url: "/dashboard/profile", icon: Building2 },
      // NOTE: /dashboard/staff page tomar project-e thakte hobe.
      // Na thakle ei item ta muche dao.
      {
        title: "Manage Staff",
        url: "/dashboard/users",
        icon: UserCheck,
        feature: "manageStaff",
        hideForStaff: true,
      },
      {
        title: "Print Preference",
        url: "/dashboard/print-preference",
        icon: FileText,
      },
    ],
  },
  {
    label: "Subscriptions",
    items: [
      { title: "Plans & Pricing", url: "/dashboard/pricing", icon: CreditCard },
    ],
  },
  {
    label: "Resources",
    items: [
      {
        title: "Our Products",
        url: "/dashboard/products",
        icon: PackageSearch,
      },
      { title: "How to Use", url: "/dashboard/how-to-use", icon: BookOpen },
      {
        title: "Give Feedback",
        url: "/dashboard/feedback",
        icon: MessageSquareHeart,
      },
    ],
  },
  {
    label: "Support",
    items: [
      { title: "Help & Support", url: "/dashboard/support", icon: LifeBuoy },
      {
        title: "Privacy Policy",
        url: "/dashboard/privacy-policy",
        icon: ShieldCheck,
      },
    ],
  },
];

// isStaff / isBatchEnabled default false, tai jekhane pass kora hoy ni
// (jemon purono call) segulo age-er moto-i kaj korbe.
export function isItemVisible(
  item,
  {
    isStockEnabled,
    isPurchaseOrderEnabled,
    isStaff = false,
    isBatchEnabled = false,
  },
) {
  if (item.requiresStock && !isStockEnabled) return false;
  if (item.requiresPurchaseOrder && !isPurchaseOrderEnabled) return false;
  if (item.requiresBatch && !isBatchEnabled) return false;
  if (item.hideForStaff && isStaff) return false;
  return true;
}

/**
 * Given the current pathname, resolve { title, parent } for the Topbar.
 * - Checks report sub-items first (more specific match).
 * - Falls back to top-level section items.
 * - Falls back to a formatted last URL segment if nothing matches.
 */
export function getPageInfo(pathname) {
  if (!pathname || pathname === "/dashboard") {
    return { title: "Overview", parent: null };
  }

  // Longest-prefix match among report sub-items
  const reportMatch = reportSubItems
    .filter((item) => pathname.startsWith(item.url))
    .sort((a, b) => b.url.length - a.url.length)[0];
  if (reportMatch) {
    return { title: reportMatch.title, parent: "Reports" };
  }

  // Longest-prefix match among top-level section items
  const allItems = sections.flatMap((s) => s.items);
  const match = allItems
    .filter(
      (item) => item.url !== "/dashboard" && pathname.startsWith(item.url),
    )
    .sort((a, b) => b.url.length - a.url.length)[0];
  if (match) {
    return { title: match.title, parent: null };
  }

  // Fallback: derive a readable title from the URL
  const segments = pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1] || "Dashboard";
  const fallbackTitle = last
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { title: fallbackTitle, parent: null };
}
