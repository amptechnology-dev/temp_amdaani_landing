// app/dashboard/payment-in/page.jsx
import AllTransactionsPage from "../../../../components/transactions/AllTransactions";

export const dynamic = "force-dynamic";

export default function PaymentInPage() {
  return <AllTransactionsPage fixedTab="customers" />;
}