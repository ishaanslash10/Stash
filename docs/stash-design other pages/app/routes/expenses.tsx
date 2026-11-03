import { OverviewScreen } from "@/components/stash-screens";

export function meta() {
  return [{ title: "Expense — Stash" }];
}

export default function ExpensesRoute() {
  return <OverviewScreen type="expenses" />;
}
