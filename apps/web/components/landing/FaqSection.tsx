"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";

const FAQS = [
  {
    q: "Do my customers need a smartphone?",
    a: "No. Every customer gets an SMS with what they took and what they owe. Customers with a smartphone can also open their page and pay by MoMo.",
  },
  {
    q: "What if I have no internet?",
    a: "Ka Book works offline. You can record credits and payments even when your data is off or the network is slow — everything saves safely on your phone and syncs automatically once you’re back online.",
  },
  {
    q: "Can I move my paper book into Ka Book?",
    a: "Yes. You can add existing customers and their current balances in minutes, or call our support team on WhatsApp and we will help you copy your paper book in.",
  },
  {
    q: "Do I need to pay to start?",
    a: "No. Ka Book is free to start with up to 30 customers and 50 SMS every month. You only upgrade when your shop grows — no card required, pay by MoMo any time.",
  },
  {
    q: "Can I use it in Twi?",
    a: "Yes. Ka Book includes built-in English and Twi voice guides and clear SMS messages so you and your customers feel right at home.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="bg-canvas px-5 py-20 sm:px-8 md:px-12 lg:px-16 lg:py-28"
    >
      <div className="mx-auto grid w-full max-w-[1200px] items-start gap-12 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-20">
        {/* Left column */}
        <div className="flex flex-col items-start gap-4">
          <p className="type-overline text-ink-brand">QUESTIONS</p>
          <h2
            id="faq-heading"
            className="text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-ink sm:text-[34px]"
          >
            Things shop owners ask us
          </h2>
          <p className="text-[16px] leading-6 text-ink-secondary">
            Still unsure? Call or WhatsApp our team and we will set it up with
            you.
          </p>
          <a
            href="tel:+233302900000"
            className="group mt-2 inline-flex h-[52px] items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface-raised px-6 text-[15px] font-bold text-ink transition-all duration-150 hover:-translate-y-0.5 hover:border-ink hover:bg-subtle active:translate-y-0 active:scale-[0.97]"
          >
            <Icon
              name="phone"
              size={18}
              className="transition-transform duration-200 group-hover:rotate-12"
            />
            <span>Talk to us</span>
          </a>
        </div>

        {/* Right column: Accordion */}
        <div data-gsap="faq-list" className="flex flex-col gap-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            return (
              <div
                key={item.q}
                data-gsap="faq-item"
                className={`rounded-[18px] border bg-surface transition-all duration-200 ${
                  isOpen
                    ? "border-line-brand shadow-sm"
                    : "border-line hover:border-line-strong"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="flex min-h-[64px] w-full items-center justify-between gap-4 px-6 py-5 text-left"
                >
                  <span className="text-[17px] font-semibold leading-6 tracking-[-0.005em] text-ink">
                    {item.q}
                  </span>
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                      isOpen
                        ? "rotate-45 bg-brand-subtle text-ink-brand"
                        : "text-ink-secondary"
                    }`}
                  >
                    <Icon name="plus" size={20} />
                  </span>
                </button>
                <div
                  id={panelId}
                  className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                    isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 pt-0 text-[15px] leading-[22px] text-ink-secondary">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
