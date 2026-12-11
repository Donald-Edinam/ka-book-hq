import { Icon } from "@/components/Icon";

const PAPER_ITEMS = [
  "Gets wet, torn or lost",
  "You chase every cedi yourself",
  "Your word against theirs",
  "No idea who is late",
  "Cash only, when they remember",
];

const KABOOK_ITEMS = [
  "Safe on your phone, locked with a PIN",
  "Polite SMS reminders do the asking",
  "A receipt for every credit, every time",
  "Late customers float to the top",
  "Customers pay you back by MoMo",
];

export function PaperVsKaBookSection() {
  return (
    <section
      id="difference"
      data-gsap="diff-section"
      aria-labelledby="difference-heading"
      className="bg-surface px-5 py-20 sm:px-8 md:px-12 lg:px-16 lg:py-28"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-12">
        {/* Heading */}
        <div className="flex flex-col items-center gap-3.5 text-center">
          <p className="type-overline text-ink-brand">THE DIFFERENCE</p>
          <h2
            id="difference-heading"
            className="text-[36px] font-extrabold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[46px] lg:text-[56px] lg:leading-[62px]"
          >
            Same book. Better ending.
          </h2>
        </div>

        {/* Side-by-side comparison cards */}
        <div className="grid w-full gap-6 lg:grid-cols-2">
          {/* Paper book card */}
          <div
            data-gsap="diff-paper"
            className="relative overflow-hidden rounded-[28px] border border-line bg-[#FBF5E3] px-6 py-8 transition-transform duration-300 will-change-transform hover:-rotate-[0.6deg] hover:shadow-md sm:px-10 sm:py-9"
          >
            {/* Horizontal ruled lines */}
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 h-px bg-[#8CB2D9]/45"
                style={{ top: `${92 + idx * 52}px` }}
              />
            ))}
            {/* Vertical margin line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-10 top-0 w-[1.5px] bg-[#C73329]/50 sm:left-14"
            />

            <div className="relative pl-8 sm:pl-10">
              <h3 className="font-hand text-[38px] font-bold leading-none text-[#293885] sm:text-[44px]">
                The paper book
              </h3>

              <ul className="mt-7 flex flex-col gap-4">
                {PAPER_ITEMS.map((item) => (
                  <li
                    key={item}
                    className="font-hand flex items-baseline gap-3 text-[26px] leading-[34px] text-[#293885] sm:text-[30px] sm:leading-[36px]"
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0 font-bold text-[#C73329]"
                    >
                      ✗
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Ka Book card */}
          <div
            data-gsap="diff-kabook"
            className="flex flex-col justify-between rounded-[28px] bg-brand-strong px-6 py-8 text-[#FFFAF0] ring-1 ring-transparent transition-all duration-300 will-change-transform hover:-translate-y-1 hover:shadow-xl hover:ring-accent/40 sm:px-10 sm:py-9"
          >
            <div>
              <div className="flex items-center gap-3">
                <img
                  src="/images/landing/app-icon-small.svg"
                  alt=""
                  width={40}
                  height={40}
                  className="h-10 w-10 shrink-0"
                />
                <h3 className="text-[22px] font-extrabold tracking-[-0.01em] text-[#FFFAF0]">
                  Ka Book
                </h3>
              </div>

              <ul className="mt-7 flex flex-col gap-4">
                {KABOOK_ITEMS.map((item) => (
                  <li
                    key={item}
                    data-gsap="diff-check"
                    className="group flex items-center gap-3.5 rounded-xl px-2 py-1.5 -mx-2 transition-colors duration-150 hover:bg-white/6"
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6">
                      <Icon name="check" size={16} />
                    </span>
                    <span className="text-[17px] font-semibold leading-6 tracking-[-0.005em] text-[#FFFAF0]">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
