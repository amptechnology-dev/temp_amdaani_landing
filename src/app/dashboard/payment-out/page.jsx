// app/dashboard/payment-out/page.jsx
import AllTransactionsPage from "../../../../components/transactions/AllTransactions";

export const dynamic = "force-dynamic";

export default function PaymentOutPage() {
  return <AllTransactionsPage fixedTab="vendors" />;
}