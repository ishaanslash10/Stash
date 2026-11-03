import { AddTransactionScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Income — Stash" }];
}

export default function AddIncomeRoute() {
  return <AddTransactionScreen mode="income" />;
}
