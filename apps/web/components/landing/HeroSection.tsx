import Link from "next/link";
import { Icon } from "@/components/Icon";
import { HeroPhonePreview } from "./HeroPhonePreview";
import { LandingNavbar } from "./LandingNavbar";
import { PaperBookCard } from "./PaperBookCard";

export function HeroSection() {
  return (
    <section
      data-gsap="hero-section"
      className="relative overflow-hidden bg-brand-strong px-5 pb-14 pt-5 sm:px-8 md:px-12 lg:px-16 lg:pb-16 lg:pt-6"
    >
      {/* Subtle atmospheric lighting & ruled-ledger texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(65% 55% at 78% 28%, rgba(31, 107, 74, 0.55) 0%, rgba(14, 31, 23, 0) 70%), radial-gradient(40% 40% at 14% 85%, rgba(242, 169, 59, 0.14) 0%, rgba(14, 31, 23, 0) 70%)",
        }}
      />

      <div className="relative z-10">
        <LandingNavbar />

        <div className="mx-auto mt-8 grid w-full max-w-[1200px] items-center gap-10 lg:mt-10 lg:grid-cols-[minmax(0,560px)_1fr] lg:gap-12">
          {/* Left column: Architectural display type + focused action */}
          <div className="flex flex-col items-start gap-5 lg:py-4">
            <h1
              data-gsap="hero-item"
              className="text-[40px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#FFFAF0] sm:text-[50px] lg:text-[60px]"
            >
              Every shop has a book of{" "}
              <span className="text-accent">ɛka</span>. Yours shouldn’t get wet.
            </h1>

            <p
              data-gsap="hero-item"
              className="max-w-[490px] text-[17px] leading-[1.55] text-[#FFFAF0]/85"
            >
              Ka Book turns your paper credit book into your phone. Write who
              owes you in seconds, send polite SMS receipts, and get paid back
              by MoMo.
            </p>

            <p
              data-gsap="hero-item"
              className="font-hand text-[24px] font-bold leading-none text-accent/90"
            >
              ɛka is Twi for credit — free to start, works offline on any phone.
            </p>

            {/* Primary CTA + Secondary story anchor */}
            <div
              data-gsap="hero-item"
              className="mt-1 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center"
            >
              <Link
                href="/onboarding"
                className="inline-flex h-[54px] items-center justify-center rounded-xl bg-accent px-7 text-[15.5px] font-extrabold text-on-accent shadow-sm transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
              >
                Start your book, it’s free
              </Link>
              <a
                href="#story"
                className="group inline-flex h-[54px] items-center justify-center gap-2.5 rounded-xl border border-white/25 px-5 text-[15px] font-bold text-[#FFFAF0] transition-colors duration-150 hover:border-white/50 hover:bg-white/10"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/15 transition-colors duration-150 group-hover:bg-accent group-hover:text-on-accent">
                  <Icon name="play" size={12} className="translate-x-[1px]" />
                </span>
                <span>Follow Ama’s day</span>
              </a>
            </div>
          </div>

          {/* Right column: Paper book vs Interactive Ka Book phone */}
          <div className="relative mx-auto flex min-h-[430px] w-full max-w-[580px] items-center justify-center sm:min-h-[500px] lg:min-h-[530px]">
            <div
              data-gsap="hero-book"
              className="hidden rotate-6 sm:block sm:-translate-x-20 sm:translate-y-4 lg:-translate-x-24"
            >
              <PaperBookCard />
            </div>

            <HeroPhonePreview />
          </div>
        </div>
      </div>
    </section>
  );
}
