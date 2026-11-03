import {
  IconArrowDownLeft,
  IconArrowDownRight,
  IconArrowLeftRight,
  IconArrowUpRight,
  IconChartPie,
  IconHome,
  IconPizza,
  IconSettings,
  IconTrain,
} from "@tabler/icons-react";
import { useState } from "react";

import { APP_TITLE } from "@/lib/app-config";

const budgetItems = [
  { name: "Food", amount: "₹3200 of ₹5000", percent: 64, icon: IconPizza },
  { name: "Travel", amount: "₹1200 of ₹2000", percent: 60, icon: IconTrain },
];

export function meta() {
  return [
    { title: APP_TITLE },
    { name: "description", content: "Your money, in your control." },
  ];
}

export default function HomeRoute() {
  const [activeTab, setActiveTab] = useState("Home");
  const [notice, setNotice] = useState("");

  return (
    <div className="min-h-dvh bg-[#0b0b0f] text-white" data-node-id="1:4380">
      <main className="mx-auto w-full max-w-[393px] px-[23px] pb-24 pt-[55px]">
        <header className="mb-[35px]" data-node-id="3:4382">
          <div className="flex items-baseline text-[36px] font-extrabold leading-[35px] tracking-[-2px]" aria-label="Stash">
            <span>ST</span><span className="text-[#c5f277]">A</span><span>SH</span>
          </div>
          <p className="text-[12px] font-bold leading-[15px]">MONEY, IN YOUR CONTROL</p>
        </header>

        <section className="rounded-[20px] bg-[#19191f] px-[22px] pb-5 pt-[25px]" data-node-id="3:4383" aria-label="Total balance">
          <h1 className="text-[15px] font-bold leading-[18px]" data-node-id="3:4385">TOTAL BALANCE</h1>
          <p className="mt-[15px] text-[32px] font-bold leading-[39px] text-[#c5f277]" data-node-id="4:5">₹25,000.00</p>
          <p className="mt-[41px] text-[12px] font-bold leading-[15px]" data-node-id="4:6">Spent this month&nbsp; ₹8,450</p>
        </section>

        <section className="mt-[35px]" aria-labelledby="quick-actions-title">
          <h2 id="quick-actions-title" className="mb-[18px] text-[18px] font-bold leading-[22px]" data-node-id="5:8">Quick Actions</h2>
          <div className="grid grid-cols-3 gap-[30px] sm:gap-[30px]">
            {[
              { label: "Income", Icon: IconArrowDownLeft },
              { label: "Expense", Icon: IconArrowUpRight },
              { label: "Transfer", Icon: IconArrowLeftRight },
            ].map(({ label, Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => setNotice(`${label} selected`)}
                className="flex h-[100px] flex-col items-center justify-center gap-[9px] rounded-[16px] bg-[#19191f] text-[14px] font-bold transition-colors hover:bg-[#222229] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c5f277]"
                aria-label={label}
                data-node-id={label === "Income" ? "5:9" : label === "Expense" ? "7:12" : "7:41"}
              >
                <span className="flex size-10 items-center justify-center rounded-[12px] bg-[#c5f277] text-[#111114]">
                  <Icon size={30} stroke={2.5} />
                </span>
                {label}
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">{notice}</p>
        </section>

        <section className="mt-[20px]" aria-labelledby="monthly-budget-title">
          <div className="mb-[7px] flex items-center justify-between">
            <h2 id="monthly-budget-title" className="text-[20px] font-bold leading-6" data-node-id="7:58">Monthly Budget</h2>
            <button type="button" onClick={() => setActiveTab("Budgets")} className="text-[14px] text-[#c5f277] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c5f277]" data-node-id="10:27">View all↗</button>
          </div>
          <div className="rounded-[20px] bg-[#19191f] px-[22px] py-[22px]" data-node-id="7:59">
            {budgetItems.map(({ name, amount, percent, icon: Icon }, index) => (
              <div key={name} className={index === 0 ? "pb-[20px]" : "pt-[20px]"}>
                {index > 0 && <div className="-mx-[13px] mb-[20px] border-t border-[#33333b]" />}
                <div className="flex items-center gap-[11px]">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-[#c5f277] text-[#111114]">
                    <Icon size={21} stroke={2.3} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-bold leading-[17px]">{name}</h3>
                    <p className="mt-[2px] text-[12px] leading-[15px]">{amount}</p>
                  </div>
                  <span className="text-[16px] font-bold leading-[19px]">{percent}%</span>
                </div>
                <div className="mt-6 h-[9px] overflow-hidden rounded-full bg-[#33333b]" role="progressbar" aria-label={`${name} budget used`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-[#c5f277]" style={{ width: `${percent}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-[14px] z-10 mx-auto flex h-[50px] w-[calc(100%-46px)] max-w-[347px] items-center justify-around rounded-full bg-[#19191f]">
        {[
          { label: "Home", Icon: IconHome },
          { label: "Budgets", Icon: IconChartPie },
          { label: "Activity", Icon: IconArrowLeftRight },
          { label: "Settings", Icon: IconSettings },
        ].map(({ label, Icon }) => {
          const selected = activeTab === label;
          return (
            <button key={label} type="button" onClick={() => setActiveTab(label)} aria-current={selected ? "page" : undefined} className={`flex min-w-[63px] flex-col items-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c5f277] ${selected ? "text-[#c5f277]" : "text-[#747480]"}`}>
              <Icon size={22} stroke={1.8} />
              <span className={`text-[8px] leading-[10px] ${selected ? "font-bold text-white" : "font-medium"}`}>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
