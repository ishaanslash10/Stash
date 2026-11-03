import {
  IconArrowLeftRight,
  IconBuildingBank,
  IconCalendarEvent,
  IconCar,
  IconChartPie,
  IconChevronLeft,
  IconChevronRight,
  IconCoin,
  IconDeviceGamepad2,
  IconFilter,
  IconHome,
  IconLanguage,
  IconMoneybag,
  IconPigMoney,
  IconReceipt,
  IconSearch,
  IconToolsKitchen2,
  IconUser,
  IconWallet,
  IconPlus,
} from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";

import {
  StashFloatingAdd,
  StashPage,
  StashPageTitle,
  StashPillHeader,
} from "@/components/stash-ui";

const lime = "#c5f277";
const budgets = [
  { name: "Food", amount: "₹3200 of ₹5000", percent: 64, saved: "₹1800", Icon: IconToolsKitchen2 },
  { name: "Travel", amount: "₹1200 of ₹2000", percent: 60, saved: "₹800", Icon: IconCar },
];

const transactionData = {
  income: [
    { title: "Salary", subtitle: "22-10-2026", amount: "+₹80,000", Icon: IconReceipt },
    { title: "Pocket Money", subtitle: "22-10-2026", amount: "+₹5,000", Icon: IconMoneybag },
    { title: "From Friend", subtitle: "22-10-2026", amount: "+₹2,000", Icon: IconUser },
  ],
  expenses: [
    { title: "Rent", subtitle: "22-10-2026", amount: "-₹20,000", Icon: IconHome },
    { title: "Lunch", subtitle: "22-10-2026", amount: "-₹250", Icon: IconToolsKitchen2 },
    { title: "To Friend", subtitle: "22-10-2026", amount: "-₹2,000", Icon: IconUser },
  ],
};

function AccountCards({ compact = false, selectedAccount = "Primary Bank", onSelect }: { compact?: boolean; selectedAccount?: string; onSelect?: (value: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-[10px]">
      {[
        { name: "Primary Bank", total: "₹77,000", Icon: IconBuildingBank },
        { name: "Cash Wallet", total: "₹10,000", Icon: IconPigMoney },
      ].map(({ name, total, Icon }) => (
        <button
          key={name}
          type="button"
          onClick={() => onSelect?.(name)}
          className={`flex min-w-0 flex-col rounded-[12px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${selectedAccount === name ? "bg-[#c5f277] text-[#19191f]" : "bg-[#19191f] text-[#747480]"} ${compact ? "h-[50px] flex-row items-center gap-2 px-[12px]" : "h-[137px] justify-between px-[15px] py-[14px]"}`}
        >
          <span className="flex min-w-0 items-center gap-[8px]">
            <Icon size={compact ? 25 : 25} stroke={2} className="shrink-0" />
            <span className="truncate text-[16px] font-bold leading-5">{name}</span>
          </span>
          {!compact && (
            <span className="w-full text-center">
              <span className="block text-[20px] font-bold leading-6">Total Money</span>
              <span className="mt-[10px] block text-[20px] font-bold leading-6">{total}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function TransactionList({ type }: { type: "income" | "expenses" }) {
  return (
    <div className="rounded-[20px] bg-[#19191f] px-[15px] py-[3px]">
      {transactionData[type].map(({ title, subtitle, amount, Icon }, index) => (
        <article key={title} className={`flex min-h-[81px] items-center gap-[10px] ${index < 2 ? "border-b border-[#33333b]" : ""}`}>
          <span className="flex size-[45px] shrink-0 items-center justify-center rounded-[12px] bg-[#c5f277] text-[#19191f]">
            <Icon size={27} stroke={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-bold leading-5 text-white">{title}</h2>
            <p className="mt-0.5 text-[10px] leading-3 text-[#747480]">{subtitle}</p>
          </div>
          <p className={`shrink-0 text-right text-[20px] font-bold leading-6 ${type === "income" ? "text-[#c5f277]" : "text-white"}`}>{amount}</p>
        </article>
      ))}
    </div>
  );
}

export function ActivityScreen() {
  const [filter, setFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const filters = ["All", "Expenses", "Income", "Transfers"];
  const activity = [
    { title: "Lunch", subtitle: "Food . Cash", amount: "-₹250", Icon: IconToolsKitchen2 },
    { title: "Monthly Salary", subtitle: "Salary . Bank", amount: "+₹80,000", Icon: IconReceipt },
    { title: "Moved to savings", subtitle: "Transfer . Bank → Savings", amount: "₹2,000", Icon: IconArrowLeftRight },
  ];
  return (
    <StashPage active="Activity" className="pt-[44px]">
      <StashPageTitle title="Activity" subtitle="YOUR MONEY, IN MOTION" />
      <div className="mt-[24px] grid grid-cols-2 gap-[10px]">
        {[{ label: "Money in", amount: "₹12,000", color: "text-[#c5f277]" }, { label: "Money out", amount: "₹8,450", color: "text-white" }].map((stat) => (
          <div key={stat.label} className="h-[70px] rounded-[16px] bg-[#19191f] px-[12px] py-[12px]">
            <p className="text-[12px] leading-[14px] text-[#747480]">{stat.label}</p>
            <p className={`mt-[12px] text-[16px] font-bold leading-[19px] ${stat.color}`}>{stat.amount}</p>
          </div>
        ))}
      </div>
      <div className="mt-[24px] flex h-[36px] items-center gap-[10px] rounded-[16px] bg-[#19191f] px-[12px]">
        <IconSearch size={22} className="shrink-0 text-[#c5f277]" />
        <input aria-label="Search your transactions" placeholder="Search your transactions" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-[#747480]" />
        <button type="button" aria-label="Filter transactions" className="text-[#c5f277]"><IconFilter size={21} /></button>
      </div>
      <div className="mt-[12px] flex gap-[10px] overflow-x-auto pb-1">
        {filters.map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`shrink-0 rounded-[18px] px-[18px] py-[8px] text-[16px] leading-[19px] ${filter === item ? "bg-[#c5f277] font-bold text-[#19191f]" : "bg-[#19191f] text-white"}`}>{item}</button>)}
      </div>
      <div className="mt-[24px] flex items-center justify-between">
        <h2 className="text-[20px] font-bold leading-6">Today</h2>
        <span className="text-[14px] font-bold text-[#747480]">16 OCT</span>
      </div>
      <div className="mt-[16px]">
        {activity.filter((item) => (filter === "All" || (filter === "Income" && item.amount.startsWith("+")) || (filter === "Expenses" && item.amount.startsWith("-")) || (filter === "Transfers" && item.title.startsWith("Moved"))) && `${item.title} ${item.subtitle}`.toLowerCase().includes(searchTerm.toLowerCase())).map(({ title, subtitle, amount, Icon }, index, filtered) => (
          <article key={title} className={`flex min-h-[82px] items-center gap-[10px] ${index < filtered.length - 1 ? "border-b-2 border-[#33333b]" : ""}`}>
            <span className="flex size-[50px] shrink-0 items-center justify-center rounded-[12px] bg-[#19191f] text-[#c5f277]"><Icon size={36} stroke={1.8} /></span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[18px] font-bold leading-[22px]">{title}</h3>
              <p className="mt-[3px] truncate text-[12px] leading-[15px]">{subtitle}</p>
            </div>
            <p className="shrink-0 text-[16px] font-bold">{amount}</p>
          </article>
        ))}
      </div>
      <StashFloatingAdd to="/transactions/add" />
    </StashPage>
  );
}

function BudgetCard({ name, amount, percent, saved, Icon, showDivider = false }: (typeof budgets)[number] & { showDivider?: boolean }) {
  return (
    <article className={`rounded-[24px] bg-[#19191f] px-[22px] pb-[21px] pt-[22px] ${showDivider ? "relative before:absolute before:-top-[25px] before:left-[10px] before:right-[10px] before:border-t before:border-[#33333b] before:content-['']" : ""}`}>
      <div className="flex items-start gap-[13px]">
        <span className="flex size-[40px] shrink-0 items-center justify-center rounded-[12px] bg-[#c5f277] text-[#19191f]"><Icon size={24} stroke={2} /></span>
        <div className="min-w-0 flex-1 pt-[2px]">
          <h2 className="text-[18px] font-bold leading-[22px]">{name}</h2>
          <p className="mt-[2px] text-[12px] leading-[15px]">{amount}</p>
        </div>
        <div className="flex flex-col items-center text-[#c5f277]">
          <span className="relative mt-[4px] block h-[23px] w-[47px] rounded-full border-[3px] border-[#c5f277]">
            <span className="absolute right-[2px] top-[2px] size-[13px] rounded-full bg-[#c5f277]" />
          </span>
          <span className="mt-[3px] text-[11px] font-bold text-[#747480]">Rollover</span>
        </div>
      </div>
      <div className="relative mt-[22px] h-[9px] rounded-full bg-[#33333b]">
        <span className="absolute -top-[38px] -translate-x-1/2 text-[20px] font-bold" style={{ left: `${percent}%` }}>{percent}%</span>
        <span className="absolute -top-[14px] -translate-x-1/2 text-[13px] leading-none text-[#c5f277]" style={{ left: `${percent}%` }}>▼</span>
        <span className="block h-full rounded-full bg-[#c5f277]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-[8px] text-[16px] font-bold leading-[19px] text-[#747480]">STASHED</p>
      <p className="mt-[2px] text-[16px] font-bold leading-[19px] text-[#c5f277]">{saved}</p>
    </article>
  );
}

export function BudgetsScreen() {
  const [month, setMonth] = useState(0);
  return (
    <StashPage active="Budgets" className="pt-[44px]">
      <StashPageTitle title="Budgets" subtitle="Monthly Allowance" />
      <div className="mt-[24px] flex h-[55px] items-center justify-between rounded-[16px] bg-[#19191f] px-[22px]">
        <button type="button" aria-label="Previous month" onClick={() => setMonth(month - 1)} className="text-[#c5f277]"><IconChevronLeft size={24} fill={lime} /></button>
        <div className="flex items-center gap-[17px]"><IconCalendarEvent size={25} className="text-[#c5f277]" /><span className="text-[24px] font-bold">{month === 0 ? "2026-10" : month < 0 ? "2026-09" : "2026-11"}</span></div>
        <button type="button" aria-label="Next month" onClick={() => setMonth(month + 1)} className="text-[#c5f277]"><IconChevronRight size={24} fill={lime} /></button>
      </div>
      <div className="mt-[24px] space-y-[48px]">
        {budgets.map((budget, index) => <BudgetCard key={budget.name} {...budget} showDivider={index > 0} />)}
      </div>
      <StashFloatingAdd to="/budgets/add" />
    </StashPage>
  );
}

const expenseCategories = [
  { label: "Rent", Icon: IconHome },
  { label: "Lunch", Icon: IconToolsKitchen2 },
  { label: "Travel", Icon: IconCar },
  { label: "To Friend", Icon: IconUser },
  { label: "Other...", Icon: IconHome },
];
const incomeCategories = [
  { label: "Salary", Icon: IconReceipt },
  { label: "Pocket Money", Icon: IconMoneybag },
  { label: "From Friend", Icon: IconUser },
  { label: "Other...", Icon: IconHome },
];
const budgetCategories = [
  ...incomeCategories.slice(0, 2),
  ...expenseCategories.slice(0, 3),
  { label: "Entertainment", Icon: IconDeviceGamepad2 },
  { label: "Other...", Icon: IconHome },
];

function CategoryButtons({ type, selected, onSelect }: { type: "income" | "expense" | "budget"; selected: string; onSelect: (value: string) => void }) {
  const items = type === "income" ? incomeCategories : type === "expense" ? expenseCategories : budgetCategories;
  return (
    <div className="flex flex-wrap gap-x-[12px] gap-y-[15px]">
      {items.map(({ label, Icon }) => {
        const active = selected === label;
        return (
          <button key={label} type="button" onClick={() => onSelect(label)} className={`flex h-[40px] items-center gap-[9px] rounded-[13px] px-[12px] text-[16px] font-bold ${active ? "bg-[#c5f277] text-[#19191f]" : "bg-[#19191f] text-[#c5f277]"}`}>
            <Icon size={24} stroke={1.8} />{label}
          </button>
        );
      })}
    </div>
  );
}

function AmountInput({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="block text-[15px] font-bold leading-[18px] text-[#747480]">
      {label}
      <span className="mt-[2px] flex h-[74px] items-center gap-[20px] rounded-[12px] bg-[#19191f] px-[24px]">
        <span className="text-[48px] font-extrabold leading-[58px] text-[#c5f277]">₹</span>
        <input aria-label={label} inputMode="decimal" placeholder="0.00" value={value} onChange={(event) => onChange(event.target.value)} className="w-full min-w-0 bg-transparent text-[48px] font-extrabold leading-[58px] text-white outline-none placeholder:text-[#747480]" />
      </span>
    </label>
  );
}

function NoteInput() {
  return (
    <label className="block min-h-[93px] rounded-[12px] bg-[#19191f] px-[10px] py-[10px] text-[15px] font-bold leading-[18px] text-[#c5f277]">
      Add Note:
      <textarea aria-label="Add Note" className="mt-[8px] block min-h-[47px] w-full resize-none bg-transparent text-white outline-none" />
    </label>
  );
}

export function AddTransactionScreen({ mode }: { mode: "income" | "expense" | "transfer" | "transaction" | "budget" }) {
  const [kind, setKind] = useState<"income" | "expense">(mode === "expense" ? "expense" : "income");
  const [category, setCategory] = useState(mode === "expense" ? "Rent" : "Salary");
  const [account, setAccount] = useState("Primary Bank");
  const [destination, setDestination] = useState("Cash Wallet");
  const [amount, setAmount] = useState("");
  const [rollover, setRollover] = useState(true);
  const formMode = mode === "transaction" ? kind : mode === "transfer" ? "transfer" : mode;
  const title = mode === "transaction" ? "Add Transactions" : mode === "budget" ? "Add Budget" : formMode === "income" ? "Income" : formMode === "expense" ? "Expense" : "Transfer";
  const submitText = mode === "budget" ? "Add Budget" : mode === "transfer" ? "Record Transfer" : mode === "transaction" ? "Add Transaction" : mode === "income" ? "STASH" : "Add Spend";

  return (
    <StashPage active={mode === "budget" ? "Budgets" : "Activity"} className="pt-[60px]">
      <StashPillHeader title={title} backTo={mode === "budget" ? "/budgets" : "/activity"} />
      {mode === "transaction" && (
        <div className="mt-[35px] grid grid-cols-2 gap-[20px]">
          {(["income", "expense"] as const).map((value) => <button key={value} onClick={() => { setKind(value); setCategory(value === "income" ? "Salary" : "Rent"); }} className={`h-[48px] rounded-full text-[28px] font-extrabold capitalize ${kind === value ? "bg-[#c5f277] text-[#19191f]" : "bg-[#19191f] text-[#c5f277]"}`}>{value}</button>)}
        </div>
      )}
      {mode !== "budget" && <div className={mode === "transaction" ? "mt-[24px]" : "mt-[35px]"}><AmountInput label="Add Amount" value={amount} onChange={setAmount} /></div>}
      {mode === "budget" && <div className="mt-[51px]"><p className="mb-[2px] text-[18px] font-bold leading-[18px] text-[#747480]">Select Category</p><CategoryButtons type="budget" selected={category} onSelect={setCategory} /></div>}
      {mode === "budget" && <div className="mt-[33px]"><AmountInput label="Add Budget" value={amount} onChange={setAmount} /></div>}
      {mode === "budget" ? (
        <button type="button" onClick={() => setRollover(!rollover)} className="mt-[35px] flex min-h-[99px] w-full items-start justify-between rounded-[24px] bg-[#19191f] px-[15px] py-[15px] text-left">
          <span className="max-w-[245px]"><span className="block text-[20px] font-bold leading-[24px] text-[#c5f277]">Monthly Rollover</span><span className="mt-[2px] block text-[12px] font-bold leading-[15px] text-[#747480]">Automatically carry forward remaining savings or budget deficit into subsequent months.</span></span>
          <span className={`mt-[8px] flex h-[26px] w-[48px] items-center rounded-full border-[3px] border-[#c5f277] p-[2px] ${rollover ? "justify-end" : "justify-start"}`}><span className="size-[14px] rounded-full bg-[#c5f277]" /></span>
        </button>
      ) : (
        <>
          {mode === "transfer" ? (
            <>
              <div className="mt-[45px]"><p className="mb-[2px] text-[18px] font-bold leading-[18px] text-[#747480]">Select Stash</p><AccountCards compact selectedAccount={account} onSelect={setAccount} /></div>
              <div className="mt-[39px]"><p className="mb-[2px] text-[18px] font-bold leading-[18px] text-[#747480]">Transfer To</p><div className="grid grid-cols-2 gap-[10px]">{["Primary Bank", "Cash Wallet"].map((item) => <button key={item} onClick={() => setDestination(item)} className={`flex h-[50px] items-center gap-[8px] rounded-[12px] px-[12px] text-left text-[16px] font-bold ${destination === item ? "bg-[#c5f277] text-[#19191f]" : "bg-[#19191f] text-[#747480]"}`}>{item === "Primary Bank" ? <IconBuildingBank size={25} /> : <IconPigMoney size={25} />}{item}</button>)}</div></div>
              <div className="mt-[72px]"><NoteInput /></div>
            </>
          ) : (
            <>
              <div className={mode === "transaction" ? "mt-[24px]" : "mt-[45px]"}><p className="mb-[2px] text-[18px] font-bold leading-[18px] text-[#747480]">Select Stash</p><AccountCards compact selectedAccount={account} onSelect={setAccount} /></div>
              <div className={mode === "transaction" ? "mt-[24px]" : "mt-[45px]"}><p className="mb-[2px] text-[18px] font-bold leading-[18px] text-[#747480]">Category</p><CategoryButtons type={formMode === "income" ? "income" : "expense"} selected={category} onSelect={setCategory} /></div>
              <div className="mt-[24px]"><NoteInput /></div>
            </>
          )}
        </>
      )}
      {mode !== "budget" && <button type="button" className={`mx-auto mt-[39px] flex min-h-[48px] items-center justify-center rounded-full bg-[#c5f277] px-[22px] text-[24px] font-extrabold leading-[29px] text-[#19191f] ${mode === "transaction" ? "w-full" : ""}`}>{submitText}</button>}
    </StashPage>
  );
}

export function OverviewScreen({ type }: { type: "income" | "expenses" }) {
  return (
    <StashPage active="Activity" className="pt-[60px]">
      <StashPillHeader title={type === "income" ? "Income" : "Expense"} backTo="/activity" />
      <div className="mt-[35px]"><AccountCards /></div>
      <h2 className="mt-[49px] text-[20px] font-bold leading-6 text-[#c5f277]">{type === "income" ? "YOUR STASH" : "YOUR SPEND"}</h2>
      <div className="mt-[15px]"><TransactionList type={type} /></div>
      <StashFloatingAdd to={type === "income" ? "/income/add" : "/expense/add"} />
    </StashPage>
  );
}

export function SettingsScreen() {
  const rows = [
    { title: "Manage Accounts", subtitle: "Bank . Cash", Icon: IconWallet, to: "/settings/accounts" },
    { title: "Language", subtitle: "Current Language", Icon: IconLanguage, to: "/settings/language" },
    { title: "Currency", subtitle: "Current Currency", Icon: IconCoin },
  ];
  return (
    <StashPage active="Settings" className="pt-[44px]">
      <StashPageTitle title="Settings" subtitle="PREFERENCES & DATA MANAGEMENT" />
      <div className="mt-[35px]">
        {rows.map(({ title, subtitle, Icon, to }, index) => {
          const content = <><span className="flex size-[50px] shrink-0 items-center justify-center rounded-[14px] bg-[#19191f] text-[#c5f277]"><Icon size={32} stroke={1.8} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[20px] font-bold leading-6 text-white">{title}</span><span className="mt-[5px] block text-[14px] leading-[17px] text-white">{subtitle}</span></span></>;
          return to ? <Link key={title} to={to} className={`flex min-h-[82px] items-center gap-[14px] border-b-2 border-[#33333b] ${index === 2 ? "border-b-0" : ""}`}>{content}</Link> : <div key={title} className="flex min-h-[82px] items-center gap-[14px]">{content}</div>;
        })}
      </div>
    </StashPage>
  );
}

export function AccountsScreen() {
  return (
    <StashPage active="Settings" className="pt-[60px]">
      <StashPillHeader title="Accounts" backTo="/settings" />
      <div className="mt-[52px] space-y-[50px]">
        <button className="flex h-[112px] w-full items-center gap-[18px] rounded-[15px] bg-[#c5f277] px-[30px] text-left text-[#19191f]"><IconBuildingBank size={53} stroke={1.8} /><span className="text-[30px] font-bold">Primary Bank</span></button>
        <button className="flex h-[112px] w-full items-center gap-[18px] rounded-[15px] bg-[#19191f] px-[30px] text-left text-[#747480]"><IconPigMoney size={53} stroke={1.8} /><span className="text-[30px] font-bold">Cash Wallet</span></button>
        <div className="flex h-[112px] items-center justify-center rounded-[15px] bg-[#19191f] text-[#c5f277]"><span className="flex size-[54px] items-center justify-center rounded-full border-[3px] border-[#c5f277]"><IconPlus size={40} stroke={2} /></span></div>
      </div>
    </StashPage>
  );
}

export function LanguageScreen() {
  const [language, setLanguage] = useState("English");
  return (
    <StashPage active="Settings" className="pt-[60px]">
      <StashPillHeader title="Language" backTo="/settings" />
      <h2 className="mt-[42px] px-[9px] text-[18px] font-bold leading-[22px] text-[#747480]">Select Your Language</h2>
      <div className="mt-[45px] space-y-[49px]">
        {["English", "Hindi"].map((item) => <button key={item} onClick={() => setLanguage(item)} className={`flex h-[112px] w-full items-center justify-center rounded-[15px] text-[32px] font-bold ${language === item ? "bg-[#c5f277] text-[#19191f]" : "bg-[#19191f] text-[#747480]"}`}>{item}</button>)}
      </div>
    </StashPage>
  );
}
