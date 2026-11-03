import {
  IconAdjustments,
  IconArrowLeft,
  IconArrowLeftRight,
  IconChartPie,
  IconHome,
  IconPlus,
} from "@tabler/icons-react";
import { Link } from "react-router";

const navItems = [
  { label: "Home", to: "/", Icon: IconHome },
  { label: "Budgets", to: "/budgets", Icon: IconChartPie },
  { label: "Activity", to: "/activity", Icon: IconArrowLeftRight },
  { label: "Settings", to: "/settings", Icon: IconAdjustments },
];

export function StashBottomNav({ active }: { active: string }) {
  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-[14px] z-20 mx-auto flex h-[50px] w-[calc(100%-46px)] max-w-[347px] items-center justify-around rounded-full bg-[#19191f]">
      {navItems.map(({ label, to, Icon }) => {
        const selected = active === label;
        return (
          <Link
            key={label}
            to={to}
            aria-current={selected ? "page" : undefined}
            className={`flex min-w-[63px] flex-col items-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c5f277] ${selected ? "text-[#c5f277]" : "text-[#747480]"}`}
          >
            <Icon size={22} stroke={1.8} />
            <span className={`text-[8px] leading-[10px] ${selected ? "font-bold text-white" : "font-medium"}`}>
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function StashPage({
  children,
  active,
  className = "",
}: {
  children: React.ReactNode;
  active: string;
  className?: string;
}) {
  return (
    <div className="min-h-dvh bg-[#0b0b0f] text-white">
      <main className={`mx-auto min-h-dvh w-full max-w-[393px] px-[23px] pb-[112px] ${className}`}>
        {children}
      </main>
      <StashBottomNav active={active} />
    </div>
  );
}

export function StashPillHeader({
  title,
  backTo = "/",
}: {
  title: string;
  backTo?: string;
}) {
  return (
    <header className="relative flex h-[48px] items-center justify-center" data-node-id="shared-pill-header">
      <Link
        to={backTo}
        aria-label="Go back"
        className="absolute left-0 top-1/2 flex size-[27px] -translate-y-1/2 items-center justify-center rounded-full bg-[#c5f277] text-[#0b0b0f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <IconArrowLeft size={17} stroke={2.5} />
      </Link>
      <h1 className="max-w-[calc(100%-90px)] truncate rounded-full bg-[#19191f] px-[25px] py-[7px] text-center text-[28px] font-extrabold leading-[34px] text-[#c5f277]">
        {title}
      </h1>
    </header>
  );
}

export function StashPageTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="pt-[44px]">
      <h1 className="text-[36px] font-extrabold leading-[43px] tracking-[-0.8px] text-[#c5f277]">{title}</h1>
      {subtitle && <p className="mt-[8px] text-[12px] font-bold leading-[15px]">{subtitle}</p>}
    </header>
  );
}

export function StashFloatingAdd({ to }: { to: string }) {
  return (
    <Link
      to={to}
      aria-label="Add"
      className="fixed bottom-[108px] left-[calc(50%+123px)] z-10 flex size-[56px] items-center justify-center rounded-full bg-[#c5f277] text-[#0b0b0f] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
    >
      <IconPlus size={44} stroke={2.2} />
    </Link>
  );
}
