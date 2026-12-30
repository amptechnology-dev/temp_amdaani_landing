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
  CalendarClock,
  Truck,
  FileCheck2,
  ArrowDownToLine,
  ArrowUpFromLine
} from "lucide-react";

const report = (key, title, slug, icon, extra = {}) => ({
  key,
  title,
  icon,
  url: `/dashboard/reports/${slug}`,
  ...extra,
});

export const reportSubItems = [
  report("sales", "Sales Report", "sales", TrendingUp),
  report("products", "Product Report", "products", Package),
  report(
    "productWiseSales",
    "Product Wise Sales",
    "product-wise-sales",
    BarChart3,
  ),
  report("expenses", "Expense Report", "expenses", Wallet),
  report("gst", "GST Report", "gst", FileBarChart),
  report("stock", "Stock Report", "stock", PackageSearch, {
    requiresStock: true,
    feature: "stockManagement",
  }),
  report("expiry", "Expiry Report", "expiry", CalendarClock, {
    requiresBatch: true,
  }),
  report("profitLoss", "Profit & Loss Report", "profit-loss", PieChart),
  report("purchase", "Purchase Report", "purchase", ShoppingCart, {
    requiresPurchaseOrder: true,
    feature: "purchaseManagement",
    hideForStaff: true,
  }),
  report("creditors", "Creditors Report", "creditors", Landmark),
  report("debtors", "Debtors Report", "debtors", UserCheck),
  report(
    "due-collection-report",
    "Due Collection Report",
    "due-collection-report",
    HandCoins,
  ),
  report("loading-sheet", "Loading Sheet Report", "loading-sheet", Truck, {
    feature: "orders",
  }),
];

const link = (title, path, icon, extra = {}) => ({
  title,
  icon,
  url: `/dashboard${path}`,
  ...extra,
});
const purchaseOnly = {
  requiresPurchaseOrder: true,
  feature: "purchaseManagement",
  hideForStaff: true,
};
const orders = { feature: "orders" };

export const sections = [
  {
    label: "Menu",
    items: [
      link("Home", "", LayoutDashboard),
      {
        title: "Sale",
        icon: Receipt,
        children: [
          link("Sale Invoices", "/sales", Receipt),
          link("Quotation", "/quotations", FileText, orders),
          link("Proforma Invoice", "/proforma", FileCheck2, orders),
          link("Sales Order", "/orders", ClipboardList, orders),
          link("Delivery Challan", "/challan", Truck),
          link("Sales Return", "/sales-return", ArrowDownToLine),
          link("Payment In", "/payment-in", HandCoins),
        ],
      },
      {
        title: "Purchase",
        icon: ShoppingCart,
        children: [
          link("Purchase Bill", "/purchase", ShoppingCart, purchaseOnly),
          link("Purchase Return", "/purchase-return", ArrowUpFromLine, purchaseOnly),
          link("Payment Out", "/payment-out", Wallet, purchaseOnly),
        ],
      },
      link("Expense", "/expenses", Wallet),
      {
        title: "Parties",
        icon: Users,
        children: [
          link("Customers", "/customers", Users),
          link("Supplier", "/vendors", Truck, purchaseOnly),
        ],
      },
      link("Items", "/items", Package),
      link("All Transactions", "/transactions", FileText),
      {
        title: "Reports",
        icon: FileBarChart,
        feature: "reports",
        children: reportSubItems,
      },
    ],
  },
  {
    label: "Business Setup",
    items: [
      link("Business Profile", "/profile", Building2),
      link("Manage Staff", "/users", UserCheck, {
        feature: "manageStaff",
        hideForStaff: true,
      }),
      link("Print Preference", "/print-preference", FileText),
    ],
  },
  {
    label: "Subscriptions",
    items: [link("Plans & Pricing", "/pricing", CreditCard)],
  },
  {
    label: "Resources",
    items: [
      link("Our Products", "/products", PackageSearch),
      link("How to Use", "/how-to-use", BookOpen),
      link("Give Feedback", "/feedback", MessageSquareHeart),
    ],
  },
  {
    label: "Support",
    items: [
      link("Help & Support", "/support", LifeBuoy),
      link("Privacy Policy", "/privacy-policy", ShieldCheck),
    ],
  },
];

export const isPathActive = (pathname, url) =>
  pathname === url ||
  (url !== "/dashboard" && !!pathname?.startsWith(`${url}/`));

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
  return !(item.hideForStaff && isStaff);
}

export function getPageInfo(pathname) {
  if (!pathname || pathname === "/dashboard")
    return { title: "Overview", parent: null };
  for (const item of sections.flatMap((s) => s.items)) {
    const match = (item.children || [item]).find((i) =>
      isPathActive(pathname, i.url),
    );
    if (match)
      return { title: match.title, parent: item.children ? item.title : null };
  }
  const last = pathname.split("/").filter(Boolean).pop() || "Dashboard";
  return {
    title: last.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    parent: null,
  };
}
