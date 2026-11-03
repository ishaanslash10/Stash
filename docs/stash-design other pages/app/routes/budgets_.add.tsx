import { AddTransactionScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Add Budget — Stash" }];
}

export default function AddBudgetRoute() {
  return <AddTransactionScreen mode="budget" />;
}
