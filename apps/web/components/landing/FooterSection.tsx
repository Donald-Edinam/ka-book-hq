import Link from "next/link";

export function FooterSection() {
  return (
    <footer
      data-gsap="footer-section"
      className="overflow-hidden bg-brand-strong px-5 pt-16 text-[#FFFAF0] sm:px-8 md:px-12 lg:px-16"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10">
        {/* Top columns */}
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,320px)_1fr_1fr_1fr] lg:gap-12">
          {/* Brand */}
          <div className="flex flex-col gap-3.5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <img
                src="/images/landing/app-icon-small.svg"
                alt=""
                width={36}
                height={36}
                className="h-9 w-9"
              />
              <span className="text-[18px] font-extrabold tracking-[-0.01em] text-[#FFFAF0]">
                Ka Book
              </span>
            </Link>
            <p className="max-w-[280px] text-[15px] leading-[22px] text-[#FFFAF0]/75">
              The credit book for shops across Ghana.
            </p>
          </div>

          {/* Product */}
          <div className="flex flex-col gap-3 text-[15px]">
            <p className="font-semibold text-[#FFFAF0]">Product</p>
            <a
              href="#story"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              How it works
            </a>
            <a
              href="#difference"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Features
            </a>
            <a
              href="#pricing"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Pricing
            </a>
            <a
              href="#customers"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              For customers
            </a>
          </div>

          {/* Help */}
          <div className="flex flex-col gap-3 text-[15px]">
            <p className="font-semibold text-[#FFFAF0]">Help</p>
            <a
              href="#faq"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Help centre
            </a>
            <a
              href="tel:+233302900000"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Call or WhatsApp us
            </a>
            <Link
              href="/onboarding"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Shop owner guide
            </Link>
            <Link
              href="/unlock"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Sign in
            </Link>
          </div>

          {/* Company */}
          <div className="flex flex-col gap-3 text-[15px]">
            <p className="font-semibold text-[#FFFAF0]">Company</p>
            <a
              href="#story"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              About
            </a>
            <a
              href="#faq"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Privacy
            </a>
            <a
              href="#faq"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Terms
            </a>
            <Link
              href="/admin/sign-in"
              className="text-[#FFFAF0]/70 transition-colors hover:text-[#FFFAF0]"
            >
              Admin portal
            </Link>
          </div>
        </div>

        <div className="h-px w-full bg-white/12" />

        {/* Bottom meta */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-[13px] font-medium text-[#FFFAF0]/60">
          <p>© 2026 Ka Book. Made in Ghana.</p>
          <p>English · Twi</p>
        </div>

        {/* Oversized subtle watermark matching Figma 165:922 */}
        <div
          data-gsap="footer-watermark"
          aria-hidden="true"
          className="relative -mb-4 flex select-none items-baseline justify-center overflow-hidden pt-2 will-change-transform sm:-mb-8"
        >
          <span className="whitespace-nowrap text-[clamp(72px,17vw,240px)] font-extrabold leading-[0.86] tracking-[-0.05em] text-[#FFFAF0]/[0.06]">
            Ka Book
          </span>
          <span
            data-gsap="footer-watermark-dot"
            className="ml-2 inline-block h-[clamp(16px,4vw,52px)] w-[clamp(16px,4vw,52px)] shrink-0 rounded-full bg-accent transition-transform duration-300 will-change-transform hover:scale-125"
          />
        </div>
      </div>
    </footer>
  );
}
