import { AddTransactionScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Expense — Stash" }];
}

export default function AddExpenseRoute() {
  return <AddTransactionScreen mode="expense" />;
}
