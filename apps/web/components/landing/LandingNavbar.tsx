"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

const NAV_LINKS = [
  { num: "01", label: "The story", sub: "Follow Ama’s day", href: "#story" },
  {
    num: "02",
    label: "How it works",
    sub: "Three taps, not three pages",
    href: "#difference",
  },
  {
    num: "03",
    label: "For customers",
    sub: "Their own page, no app",
    href: "#customers",
  },
  { num: "04", label: "Pricing", sub: "Free to start", href: "#pricing" },
  { num: "05", label: "Help", sub: "Guides, calls and WhatsApp", href: "#faq" },
];

export function LandingNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [lang, setLang] = useState<"en" | "tw">("en");

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <>
      <header className="w-full">
        <nav
          aria-label="Primary"
          className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-6"
        >
          {/* Logo */}
          <Link
            href="/"
            className="group inline-flex min-h-[44px] items-center gap-2.5 text-[#FFFAF0] transition-opacity hover:opacity-95"
          >
            <img
              src="/images/landing/app-icon-small.svg"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-105"
            />
            <span className="text-[19px] font-extrabold tracking-[-0.01em] text-[#FFFAF0]">
              Ka Book
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden items-center gap-8 lg:flex">
            {NAV_LINKS.slice(0, 4).map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="relative py-1 text-[15px] font-semibold text-[#FFFAF0]/80 transition-colors hover:text-[#FFFAF0] after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-0 after:rounded-full after:bg-accent after:transition-all after:duration-200 hover:after:w-full"
              >
                {item.label}
              </a>
            ))}
          </div>

          {/* Desktop right actions */}
          <div className="hidden items-center gap-6 lg:flex">
            <Link
              href="/unlock"
              className="inline-flex min-h-[44px] items-center px-2 text-[15px] font-semibold text-[#FFFAF0] transition-colors hover:text-accent"
            >
              Sign in
            </Link>
            <Link
              href="/onboarding"
              className="inline-flex h-[44px] items-center justify-center rounded-md bg-accent px-5 text-[15px] font-bold text-on-accent shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(242,169,59,0.35)] active:translate-y-0 active:scale-[0.97]"
            >
              Start free
            </Link>
          </div>

          {/* Mobile / Tablet right actions */}
          <div className="flex items-center gap-3 lg:hidden">
            <Link
              href="/onboarding"
              className="hidden h-[44px] items-center justify-center rounded-md bg-accent px-4 text-[14px] font-bold text-on-accent sm:inline-flex"
            >
              Start free
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-white/10 text-[#FFFAF0] transition-colors hover:bg-white/15"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>
          </div>
        </nav>
      </header>

      {/* Full-screen Mobile Menu Drawer matching Figma 169:337 */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-brand-strong px-5 pb-7 pt-4 text-[#FFFAF0]"
        >
          {/* Top bar */}
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="inline-flex items-center gap-2.5"
            >
              <img
                src="/images/landing/app-icon-small.svg"
                alt=""
                width={36}
                height={36}
                className="h-9 w-9"
              />
              <span className="text-[20px] font-extrabold tracking-[-0.01em] text-[#FFFAF0]">
                Ka Book
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-white/10 text-[#FFFAF0] transition-colors hover:bg-white/20"
            >
              <Icon name="x" size={22} />
            </button>
          </div>

          {/* Numbered section links */}
          <div className="mt-7 flex flex-col">
            {NAV_LINKS.map((item, idx) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3.5 border-b border-white/10 py-4 transition-opacity hover:opacity-90"
              >
                <span className="w-6 text-[12px] font-bold tracking-[0.06em] text-[#FFFAF0]/45">
                  {item.num}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[24px] font-bold leading-8 tracking-[-0.01em] ${
                      idx === 0 ? "text-accent" : "text-[#FFFAF0]"
                    }`}
                  >
                    {item.label}
                  </p>
                  <p className="text-[13px] font-medium text-[#FFFAF0]/60">
                    {item.sub}
                  </p>
                </div>
                <Icon
                  name="arrow-right"
                  size={20}
                  className={idx === 0 ? "text-accent" : "text-[#FFFAF0]/50"}
                />
              </a>
            ))}
          </div>

          {/* ɛka note */}
          <div className="mt-5 flex items-center gap-3 rounded-lg bg-white/6 px-4 py-3.5">
            <span className="font-hand shrink-0 text-[34px] font-bold leading-none text-accent">
              ɛka
            </span>
            <p className="text-[13px] font-medium leading-[18px] text-[#FFFAF0]/75">
              Twi for debt. Every shop keeps a book of it. Yours can live on
              your phone.
            </p>
          </div>

          {/* Bottom actions */}
          <div className="mt-auto flex flex-col gap-2.5 pt-6">
            <Link
              href="/onboarding"
              onClick={() => setMenuOpen(false)}
              className="inline-flex h-[52px] w-full items-center justify-center rounded-md bg-accent px-6 text-[15px] font-bold text-on-accent"
            >
              Start your book, it’s free
            </Link>
            <Link
              href="/unlock"
              onClick={() => setMenuOpen(false)}
              className="inline-flex h-[52px] w-full items-center justify-center rounded-md border-[1.5px] border-white/35 px-6 text-[15px] font-bold text-[#FFFAF0]"
            >
              Sign in
            </Link>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div
                className="inline-flex rounded-full bg-white/10 p-0.5"
                role="group"
                aria-label="Language"
              >
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    lang === "en"
                      ? "bg-accent text-on-accent"
                      : "text-[#FFFAF0]/75"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang("tw")}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                    lang === "tw"
                      ? "bg-accent text-on-accent"
                      : "text-[#FFFAF0]/75"
                  }`}
                >
                  Twi
                </button>
              </div>
              <a
                href="tel:+233302900000"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-[#FFFAF0]/90"
              >
                <Icon name="phone" size={16} />
                <span>030 290 0000</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
