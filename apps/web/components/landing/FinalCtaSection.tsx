import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PaperBookCard } from "./PaperBookCard";

export function FinalCtaSection() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="bg-canvas px-5 py-16 sm:px-8 md:px-12 lg:px-16 lg:py-24"
    >
      <div
        data-gsap="cta-banner"
        className="relative mx-auto w-full max-w-[1200px] overflow-hidden rounded-[32px] bg-brand-strong px-6 py-12 text-[#FFFAF0] sm:px-12 sm:py-16 lg:min-h-[440px] lg:rounded-[40px] lg:px-16 lg:py-16"
      >
        {/* Copy */}
        <div className="relative z-10 flex max-w-[600px] flex-col items-start gap-4">
          <p className="font-hand text-[44px] font-bold leading-none text-accent sm:text-[56px] lg:text-[64px]">
            Close the paper book.
          </p>
          <h2
            id="final-cta-heading"
            className="text-[40px] font-extrabold leading-[1.08] tracking-[-0.02em] text-[#FFFAF0] sm:text-[52px] lg:text-[60px] lg:leading-[64px]"
          >
            Open Ka Book.
          </h2>
          <p className="max-w-[520px] text-[16px] leading-6 text-[#FFFAF0]/85">
            Set up in 5 minutes with just your phone number. Free to start.
            Bring your paper book along, we help you copy it in.
          </p>

          <div className="mt-3 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href="/onboarding"
              className="inline-flex h-[52px] items-center justify-center rounded-md bg-accent px-6 text-[15px] font-bold text-on-accent transition-opacity hover:opacity-95"
            >
              Start your book, it’s free
            </Link>
            <a
              href="tel:+233302900000"
              className="inline-flex h-[52px] items-center justify-center gap-2 rounded-md border-[1.5px] border-white/35 px-5 text-[15px] font-bold text-[#FFFAF0] transition-colors hover:bg-white/8"
            >
              <Icon name="phone" size={18} />
              <span>Call or WhatsApp us</span>
            </a>
          </div>
        </div>

        {/* Decorative tilted Paper Book + MOVED TO KA BOOK stamp (desktop) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 hidden lg:block xl:right-8"
        >
          <div data-gsap="cta-book" className="-rotate-12 will-change-transform">
            <PaperBookCard compact />
          </div>
          <div
            data-gsap="cta-stamp"
            className="absolute -left-6 top-52 rotate-12 rounded-[14px] border-4 border-accent bg-[#13281E]/90 px-6 py-4 shadow-lg will-change-transform"
          >
            <p className="text-[18px] font-bold tracking-[0.02em] text-accent">
              MOVED TO KA BOOK
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
