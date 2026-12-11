import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { LandingNavbar } from "./LandingNavbar";
import { PaperBookCard } from "./PaperBookCard";

const MINI_CUSTOMERS = [
  {
    name: "Ama Serwaa",
    initials: "AS",
    tone: "clay" as const,
    status: "Overdue",
    statusStyle: "bg-danger-subtle text-[#B8342A]",
    amount: "GH₵ 385.50",
    amountStyle: "text-[#B8342A]",
  },
  {
    name: "Kwame Asante",
    initials: "KA",
    tone: "green" as const,
    status: "Overdue",
    statusStyle: "bg-danger-subtle text-[#B8342A]",
    amount: "GH₵ 212.00",
    amountStyle: "text-[#B8342A]",
  },
  {
    name: "Kofi Mensah",
    initials: "KM",
    tone: "gold" as const,
    status: "Due soon",
    statusStyle: "bg-accent-subtle text-warning",
    amount: "GH₵ 120.00",
    amountStyle: "text-ink",
  },
  {
    name: "Akosua Darko",
    initials: "AD",
    tone: "green" as const,
    status: "Due soon",
    statusStyle: "bg-accent-subtle text-warning",
    amount: "GH₵ 96.00",
    amountStyle: "text-ink",
  },
  {
    name: "Yaw Boateng",
    initials: "YB",
    tone: "green" as const,
    status: "Paid",
    statusStyle: "bg-brand-subtle text-ink-brand",
    amount: "GH₵ 0.00",
    amountStyle: "text-ink",
  },
];

export function HeroSection() {
  return (
    <section
      data-gsap="hero-section"
      className="relative overflow-hidden bg-brand-strong px-5 pb-16 pt-5 sm:px-8 md:px-12 lg:px-16 lg:pb-20 lg:pt-7"
    >
      <LandingNavbar />

      <div className="mx-auto mt-10 grid w-full max-w-[1200px] items-center gap-12 lg:mt-14 lg:grid-cols-[minmax(0,540px)_1fr] lg:gap-10">
        {/* Left column: Copy & CTAs */}
        <div className="flex flex-col items-start gap-6 lg:pb-12 lg:pt-6">
          {/* Eyebrow pill */}
          <div
            data-gsap="hero-item"
            className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/8 px-3.5 py-1.5"
          >
            <span className="text-[15px] font-semibold text-accent">ɛka</span>
            <span className="text-[13px] font-medium text-[#FFFAF0]/80">
              is Twi for debt. Every shop keeps a book of it.
            </span>
          </div>

          <h1
            data-gsap="hero-item"
            className="text-[38px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[#FFFAF0] sm:text-[46px] lg:text-[56px] lg:leading-[62px]"
          >
            Every shop has a book of ɛka. Yours shouldn’t get wet.
          </h1>

          <p
            data-gsap="hero-item"
            className="max-w-[500px] text-[16px] leading-6 text-[#FFFAF0]/85"
          >
            Ka Book turns the paper credit book into your phone. You write it in
            seconds, customers get an SMS, and they pay you back by MoMo.
          </p>

          {/* CTAs */}
          <div
            data-gsap="hero-item"
            className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row"
          >
            <Link
              href="/onboarding"
              className="inline-flex h-[52px] items-center justify-center rounded-md bg-accent px-6 text-[15px] font-bold text-on-accent transition-opacity hover:opacity-95"
            >
              Start your book, it’s free
            </Link>
            <a
              href="#story"
              className="inline-flex h-[52px] items-center justify-center gap-2.5 rounded-md border-[1.5px] border-white/35 px-5 text-[15px] font-bold text-[#FFFAF0] transition-colors hover:bg-white/8"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/15">
                <Icon name="play" size={12} className="translate-x-[1px]" />
              </span>
              <span>Follow Ama’s day</span>
            </a>
          </div>

          {/* Trust points */}
          <div
            data-gsap="hero-item"
            className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-1"
          >
            {(
              [
                { icon: "gift", label: "Free to start" },
                { icon: "smartphone", label: "No password, just your phone" },
                { icon: "wallet", label: "All MoMo networks" },
              ] as const
            ).map((point) => (
              <div
                key={point.label}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#FFFAF0]/80"
              >
                <Icon name={point.icon} size={16} className="text-accent" />
                <span>{point.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right column: Paper book vs Ka Book phone composition */}
        <div className="relative mx-auto flex min-h-[480px] w-full max-w-[600px] items-center justify-center sm:min-h-[580px] lg:min-h-[610px]">
          {/* Tilted paper credit book (behind on left) */}
          <div
            data-gsap="hero-book"
            className="hidden rotate-6 will-change-transform sm:block sm:-translate-x-20 sm:translate-y-4 lg:-translate-x-28"
          >
            <PaperBookCard />
          </div>

          {/* Tilted Ka Book Phone (foreground on right) */}
          <div
            data-gsap="hero-phone"
            aria-label="Ka Book mobile app preview showing GH₵ 2,450.00 owed across 38 customers"
            className="relative z-10 w-[280px] -rotate-2 rounded-[42px] border border-white/15 bg-[#0A0F0D] p-[10px] shadow-[0_18px_44px_rgba(0,0,0,0.45)] will-change-transform sm:absolute sm:right-2 sm:top-4 sm:-rotate-3 lg:right-0"
          >
            <div className="overflow-hidden rounded-[33px] bg-canvas px-3.5 pb-3.5 pt-3">
              {/* Status */}
              <div className="flex items-center justify-between text-[12px] font-semibold text-ink">
                <span>9:41</span>
                <span className="h-1.5 w-10 rounded-full bg-ink/15" />
              </div>

              <p className="mt-2 text-[18px] font-bold tracking-[-0.01em] text-ink">
                Customers
              </p>

              {/* Owed summary card */}
              <div className="mt-2.5 rounded-lg bg-brand-strong px-3.5 py-3 text-on-brand">
                <p className="text-[12px] font-medium opacity-75">
                  Owed to you
                </p>
                <p className="mt-0.5 text-[20px] font-extrabold tracking-[-0.02em] tabular-nums">
                  GH₵ 2,450.00
                </p>
                <p className="mt-1 text-[12px] font-medium">
                  <span>38 customers</span>
                  <span className="ml-1.5 text-accent">· 6 overdue</span>
                </p>
              </div>

              {/* Customer rows */}
              <div className="mt-3 overflow-hidden rounded-lg border border-line bg-surface">
                {MINI_CUSTOMERS.map((c, idx) => (
                  <div
                    key={c.name}
                    className={`flex items-center gap-2.5 px-3 py-2.5 ${
                      idx > 0 ? "border-t border-line" : ""
                    }`}
                  >
                    <Avatar
                      name={c.name}
                      size="small"
                      tone={c.tone}
                      className="h-8 w-8 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold leading-5 text-ink">
                        {c.name}
                      </p>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${c.statusStyle}`}
                        >
                          {c.status}
                        </span>
                        <span
                          className={`text-[13px] font-bold tabular-nums ${c.amountStyle}`}
                        >
                          {c.amount}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
