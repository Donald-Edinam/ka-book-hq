import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";

const CUSTOMER_BENEFITS = [
  {
    title: "See their balance any time",
    body: "What they took, what they paid, and what is left.",
  },
  {
    title: "Pay you back by MoMo",
    body: "From their own phone, in any amount.",
  },
  {
    title: "Order on credit",
    body: "Pick items from your shop. You decide yes or no.",
  },
];

const PORTAL_HISTORY = [
  {
    emoji: "🛒",
    bg: "bg-subtle",
    title: "Took goods",
    sub: "Sugar, Milk · 20 Nov",
    amount: "+ GH₵ 32.00",
    amountColor: "text-ink",
  },
  {
    emoji: "🛒",
    bg: "bg-subtle",
    title: "Took goods",
    sub: "Rice ×2, Cooking oil · 3 Nov",
    amount: "+ GH₵ 120.00",
    amountColor: "text-ink",
  },
  {
    emoji: "💵",
    bg: "bg-brand-subtle",
    title: "You paid by MoMo",
    sub: "17 Oct",
    amount: "− GH₵ 100.00",
    amountColor: "text-success",
  },
  {
    emoji: "🛒",
    bg: "bg-subtle",
    title: "Took goods",
    sub: "Bread, Eggs, Toffee · 9 Oct",
    amount: "+ GH₵ 48.50",
    amountColor: "text-ink",
  },
];

export function ForCustomersSection() {
  return (
    <section
      id="customers"
      data-gsap="customers-section"
      aria-labelledby="customers-heading"
      className="bg-brand-subtle px-5 py-20 sm:px-8 md:px-12 lg:px-16 lg:py-28"
    >
      <div className="mx-auto grid w-full max-w-[1200px] items-center gap-12 lg:grid-cols-[1fr_auto] lg:gap-20">
        {/* Copy */}
        <div className="flex flex-col items-start gap-6">
          <p className="type-overline text-ink-brand">FOR YOUR CUSTOMERS</p>
          <h2
            id="customers-heading"
            className="text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-ink sm:text-[38px]"
          >
            Your customers get their own page. No app to install.
          </h2>
          <p className="max-w-[540px] text-[16px] leading-6 text-ink-secondary">
            They open the link in their SMS, type a 4-number code and see
            exactly what they owe you.
          </p>

          <ul className="mt-1 flex w-full flex-col gap-4">
            {CUSTOMER_BENEFITS.map((item) => (
              <li
                key={item.title}
                data-gsap="customer-point"
                className="flex items-start gap-3.5"
              >
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
                  <Icon name="check" size={16} />
                </span>
                <div>
                  <p className="text-[17px] font-semibold leading-6 text-ink">
                    {item.title}
                  </p>
                  <p className="text-[15px] leading-[22px] text-ink-secondary">
                    {item.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Customer Portal Phone Preview */}
        <div
          data-gsap="customers-phone"
          aria-label="Customer portal preview for Ama Provisions"
          className="mx-auto w-full max-w-[312px] rounded-[46px] bg-[#121A14] p-2.5 shadow-lg will-change-transform"
        >
          <div className="relative h-[590px] overflow-hidden rounded-[37px] bg-canvas">
            {/* Status bar */}
            <div className="flex items-center justify-between px-5 py-2 text-[11px] font-semibold text-ink">
              <span>9:41</span>
              <span className="h-1.5 w-10 rounded-full bg-ink/15" />
            </div>

            {/* Browser address bar */}
            <div className="px-3.5 pb-1.5">
              <div className="rounded-sm bg-subtle px-3 py-1 text-center text-[10.5px] font-medium text-ink-secondary">
                kabook.app/ama-provisions
              </div>
            </div>

            {/* Shop bar */}
            <div className="flex items-center gap-2 px-3.5 py-1.5">
              <Avatar
                name="Ama Provisions"
                size="small"
                tone="gold"
                className="h-8 w-8 shrink-0 text-[11px]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-4 text-ink">
                  Ama Provisions
                </p>
                <p className="text-[10.5px] font-medium text-ink-secondary">
                  Madina, Accra
                </p>
              </div>
              <Avatar
                name="Ama Serwaa"
                size="small"
                tone="clay"
                className="h-7 w-7 shrink-0 text-[10.5px]"
              />
            </div>

            {/* Portal body */}
            <div className="mt-1 flex flex-col gap-3 px-3.5">
              <p className="text-[16px] font-bold text-ink">Hello Ama</p>

              {/* Balance card */}
              <div className="rounded-lg bg-brand-strong p-3.5 text-on-brand">
                <p className="text-[11px] opacity-85">You owe Ama Provisions</p>
                <p className="mt-0.5 text-[25px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums">
                  GH₵ 385.50
                </p>
                <div className="mt-2 flex items-center gap-1.5 rounded-sm bg-accent-subtle px-2.5 py-1 text-warning">
                  <Icon name="clock" size={12} className="shrink-0" />
                  <span className="text-[10.5px] font-semibold">
                    GH₵ 120.00 of it is from 3 Nov
                  </span>
                </div>
              </div>

              {/* Action buttons (visual preview) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex h-10 items-center justify-center gap-2 rounded-md bg-accent text-[12.5px] font-bold text-on-accent">
                  <Icon name="wallet" size={14} />
                  <span>Pay with MoMo</span>
                </div>
                <div className="flex h-10 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface-raised text-[12.5px] font-bold text-ink">
                  <Icon name="bag" size={14} />
                  <span>Order on credit</span>
                </div>
                <p className="text-center text-[10.5px] font-medium text-ink-secondary">
                  You can still take GH₵ 114.50 on credit.
                </p>
              </div>

              {/* History list */}
              <div>
                <p className="text-[9.5px] font-bold tracking-[0.06em] text-ink-secondary uppercase">
                  YOUR BOOK
                </p>
                <div className="mt-1.5 overflow-hidden rounded-md border border-line bg-surface">
                  {PORTAL_HISTORY.map((row, idx) => (
                    <div
                      key={`${row.title}-${idx}`}
                      className={`flex items-center gap-2 px-2.5 py-2 ${
                        idx > 0 ? "border-t border-line" : ""
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] ${row.bg}`}
                      >
                        {row.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11.5px] font-semibold text-ink">
                          {row.title}
                        </p>
                        <p className="truncate text-[10px] font-medium text-ink-secondary">
                          {row.sub}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[11.5px] font-bold tabular-nums ${row.amountColor}`}
                      >
                        {row.amount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Subtle bottom viewport fade so clipped list feels like a scrollable phone screen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-canvas via-canvas/75 to-transparent"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
