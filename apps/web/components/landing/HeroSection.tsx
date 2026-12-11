import Link from "next/link";
import { Icon } from "@/components/Icon";
import { HeroPhonePreview } from "./HeroPhonePreview";
import { LandingNavbar } from "./LandingNavbar";
import { PaperBookCard } from "./PaperBookCard";

const TRUST_POINTS = [
  { icon: "gift" as const, label: "Free to start" },
  { icon: "smartphone" as const, label: "No password, just your phone" },
  { icon: "wallet" as const, label: "All MoMo networks" },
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
            className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/8 px-3.5 py-1.5 transition-colors hover:bg-white/12"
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
              className="inline-flex h-[52px] items-center justify-center rounded-md bg-accent px-6 text-[15px] font-bold text-on-accent shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(242,169,59,0.35)] active:translate-y-0 active:scale-[0.97]"
            >
              Start your book, it’s free
            </Link>
            <a
              href="#story"
              className="group inline-flex h-[52px] items-center justify-center gap-2.5 rounded-md border-[1.5px] border-white/35 px-5 text-[15px] font-bold text-[#FFFAF0] transition-all duration-150 hover:-translate-y-0.5 hover:border-white/60 hover:bg-white/10 active:translate-y-0 active:scale-[0.97]"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/15 transition-transform duration-200 group-hover:scale-110 group-hover:bg-accent group-hover:text-on-accent">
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
            {TRUST_POINTS.map((point) => (
              <div
                key={point.label}
                className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[#FFFAF0]/80 transition-colors hover:text-[#FFFAF0]"
              >
                <Icon
                  name={point.icon}
                  size={16}
                  className="text-accent transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"
                />
                <span>{point.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right column: Paper book vs Interactive Ka Book phone */}
        <div className="relative mx-auto flex min-h-[480px] w-full max-w-[600px] items-center justify-center sm:min-h-[580px] lg:min-h-[610px]">
          {/* Tilted paper credit book (behind on left) */}
          <div
            data-gsap="hero-book"
            className="hidden rotate-6 will-change-transform sm:block sm:-translate-x-20 sm:translate-y-4 lg:-translate-x-28"
          >
            <PaperBookCard />
          </div>

          <HeroPhonePreview />
        </div>
      </div>
    </section>
  );
}
