import { Icon } from "@/components/Icon";
import { CustomerPortalPhonePreview } from "./CustomerPortalPhonePreview";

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

          <ul className="mt-1 flex w-full flex-col gap-3">
            {CUSTOMER_BENEFITS.map((item) => (
              <li
                key={item.title}
                data-gsap="customer-point"
                className="group -mx-3 flex items-start gap-3.5 rounded-2xl p-3 transition-all duration-200 hover:bg-surface/75 hover:shadow-xs"
              >
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand transition-transform duration-200 group-hover:scale-110">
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

        <CustomerPortalPhonePreview />
      </div>
    </section>
  );
}
