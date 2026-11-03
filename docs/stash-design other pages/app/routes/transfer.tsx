import { AddTransactionScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Transfer — Stash" }];
}

export default function TransferRoute() {
  return <AddTransactionScreen mode="transfer" />;
}
