import type { Metadata } from "next";
import { FaqSection } from "@/components/landing/FaqSection";
import { FinalCtaSection } from "@/components/landing/FinalCtaSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { ForCustomersSection } from "@/components/landing/ForCustomersSection";
import { HeroSection } from "@/components/landing/HeroSection";
import { LandingMotionOrchestrator } from "@/components/landing/LandingMotionOrchestrator";
import { PaperVsKaBookSection } from "@/components/landing/PaperVsKaBookSection";
import { PricingSection } from "@/components/landing/PricingSection";
import { StorySection } from "@/components/landing/StorySection";
import { YourNumberCalculator } from "@/components/landing/YourNumberCalculator";

export const metadata: Metadata = {
  title: "Ka Book — The credit book for shops across Ghana",
  description:
    "Ka Book turns the paper credit book into your phone. Record credit in seconds, send polite SMS receipts and reminders, and get paid back by MoMo.",
};

export default function LandingPage() {
  return (
    <LandingMotionOrchestrator>
      <div className="flex min-h-screen flex-col bg-canvas text-ink">
        <main className="flex-1">
          <HeroSection />
          <YourNumberCalculator />
          <StorySection />
          <PaperVsKaBookSection />
          <ForCustomersSection />
          <PricingSection />
          <FinalCtaSection />
          <FaqSection />
        </main>
        <FooterSection />
      </div>
    </LandingMotionOrchestrator>
  );
}
