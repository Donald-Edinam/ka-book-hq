import Link from "next/link";
import { Icon } from "@/components/Icon";

const PLANS = [
  {
    name: "Free",
    price: "GH₵ 0",
    tagline: "For trying Ka Book",
    featured: false,
    ctaLabel: "Start free",
    ctaHref: "/onboarding",
    features: [
      "Up to 30 customers",
      "50 SMS a month",
      "Customers pay by MoMo",
      "Customer page",
    ],
  },
  {
    name: "Pro",
    badge: "Most shops",
    price: "GH₵ 45",
    tagline: "For most shops",
    featured: true,
    ctaLabel: "Start 30 days free",
    ctaHref: "/onboarding?plan=pro",
    features: [
      "Unlimited customers",
      "500 SMS a month",
      "Automatic reminders",
      "Orders on credit",
    ],
  },
  {
    name: "Business",
    price: "GH₵ 120",
    tagline: "For bigger shops",
    featured: false,
    ctaLabel: "Talk to us",
    ctaHref: "tel:+233302900000",
    features: [
      "Up to 5 staff with their own PIN",
      "Several branches",
      "2,000 SMS a month",
      "Reports and faster support",
    ],
  },
];

export function PricingSection() {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="bg-surface px-5 py-20 sm:px-8 md:px-12 lg:px-16 lg:py-28"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-12">
        {/* Heading */}
        <div className="flex max-w-[680px] flex-col items-center gap-3.5 text-center">
          <p className="type-overline text-ink-brand">PRICING</p>
          <h2
            id="pricing-heading"
            className="text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-ink sm:text-[38px]"
          >
            Start free. Upgrade when your shop grows.
          </h2>
          <p className="text-[16px] leading-6 text-ink-secondary">
            Pay by MoMo each month. Stop any time, and you always keep your
            book.
          </p>
        </div>

        {/* 3 Plan Cards */}
        <div
          data-gsap="pricing-grid"
          className="grid w-full items-stretch gap-6 lg:grid-cols-3"
        >
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              data-gsap="pricing-card"
              className={`group flex flex-col gap-5 rounded-[28px] px-7 py-8 transition-all duration-300 will-change-transform hover:-translate-y-1.5 hover:shadow-xl ${
                plan.featured
                  ? "bg-brand-strong text-on-brand shadow-lg ring-1 ring-accent/25 hover:ring-accent/60 lg:-translate-y-2"
                  : "border border-line bg-canvas text-ink hover:border-line-brand/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[17px] font-semibold tracking-[-0.005em]">
                  {plan.name}
                </h3>
                {plan.badge && (
                  <span className="rounded-full bg-accent px-2.5 py-1 text-[13px] font-semibold leading-none text-on-accent">
                    {plan.badge}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="text-[36px] font-extrabold leading-none tracking-[-0.02em] tabular-nums">
                  {plan.price}
                </span>
                <span
                  className={`text-[15px] ${
                    plan.featured ? "text-on-brand/75" : "text-ink-secondary"
                  }`}
                >
                  a month
                </span>
              </div>

              <p
                className={`text-[15px] ${
                  plan.featured ? "text-on-brand/80" : "text-ink-secondary"
                }`}
              >
                {plan.tagline}
              </p>

              <div
                className={`h-px w-full ${
                  plan.featured ? "bg-white/15" : "bg-line"
                }`}
              />

              <ul className="flex flex-1 flex-col gap-3.5">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-center gap-2.5">
                    <Icon
                      name="check"
                      size={18}
                      className={
                        plan.featured
                          ? "shrink-0 text-accent"
                          : "shrink-0 text-ink-brand"
                      }
                    />
                    <span className="text-[15px] leading-[22px]">{feat}</span>
                  </li>
                ))}
              </ul>

              {plan.ctaHref.startsWith("tel:") ? (
                <a
                  href={plan.ctaHref}
                  className="mt-2 inline-flex h-[52px] w-full items-center justify-center rounded-md border-[1.5px] border-line-strong bg-surface-raised px-6 text-[15px] font-bold text-ink transition-all duration-150 hover:border-ink hover:bg-subtle active:scale-[0.97]"
                >
                  {plan.ctaLabel}
                </a>
              ) : (
                <Link
                  href={plan.ctaHref}
                  className={`mt-2 inline-flex h-[52px] w-full items-center justify-center rounded-md px-6 text-[15px] font-bold transition-all duration-150 active:scale-[0.97] ${
                    plan.featured
                      ? "bg-accent text-on-accent hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(242,169,59,0.35)]"
                      : "border-[1.5px] border-line-strong bg-surface-raised text-ink hover:border-ink hover:bg-subtle"
                  }`}
                >
                  {plan.ctaLabel}
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
