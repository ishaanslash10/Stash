import { OverviewScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Income — Stash" }];
}

export default function IncomeRoute() {
  return <OverviewScreen type="income" />;
}
