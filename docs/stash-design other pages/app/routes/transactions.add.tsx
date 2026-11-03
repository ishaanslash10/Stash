import { AddTransactionScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Add Transactions — Stash" }];
}

export default function AddTransactionRoute() {
  return <AddTransactionScreen mode="transaction" />;
}
