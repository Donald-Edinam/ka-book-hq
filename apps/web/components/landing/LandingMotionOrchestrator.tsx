"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type ReactNode, useLayoutEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

interface LandingMotionOrchestratorProps {
  children: ReactNode;
}

/**
 * Lightweight, GPU-only scroll motion for the Ka Book landing page.
 *
 * Key guarantees:
 * - Never hides sections at `opacity: 0` waiting for ScrollTrigger (eliminates blank white gaps).
 * - Uses at most 2 scrubbed transform-only effects (hero depth + story progress bar) so scrolling
 *   stays locked at 60fps on laptops and low-end Android devices.
 * - Honors `prefers-reduced-motion: reduce`.
 */
export function LandingMotionOrchestrator({
  children,
}: LandingMotionOrchestratorProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        /* 1. Crisp, transform-only Hero entrance (stays visible immediately) */
        const heroItems = root.querySelectorAll('[data-gsap="hero-item"]');
        if (heroItems.length > 0) {
          gsap.from(heroItems, {
            y: 16,
            duration: 0.55,
            stagger: 0.06,
            ease: "power2.out",
            clearProps: "transform",
          });
        }

        /* 2. Subtle opposing Hero book/phone depth parallax (desktop only) */
        const heroSection = root.querySelector('[data-gsap="hero-section"]');
        const heroBook = root.querySelector('[data-gsap="hero-book"]');
        const heroPhone = root.querySelector('[data-gsap="hero-phone"]');

        if (heroSection && heroBook && window.innerWidth >= 1024) {
          gsap.to(heroBook, {
            y: 36,
            ease: "none",
            scrollTrigger: {
              trigger: heroSection,
              start: "top top",
              end: "bottom top",
              scrub: true,
            },
          });
        }

        if (heroSection && heroPhone && window.innerWidth >= 1024) {
          gsap.to(heroPhone, {
            y: -28,
            ease: "none",
            scrollTrigger: {
              trigger: heroSection,
              start: "top top",
              end: "bottom top",
              scrub: true,
            },
          });
        }

        /* 3. Story vertical timeline progress bar (single GPU scaleY scrub) */
        const storyTimeline = root.querySelector(
          '[data-gsap="story-timeline"]'
        );
        const storyProgress = root.querySelector(
          '[data-gsap="story-progress"]'
        );

        if (storyTimeline && storyProgress) {
          gsap.fromTo(
            storyProgress,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: "none",
              scrollTrigger: {
                trigger: storyTimeline,
                start: "top 70%",
                end: "bottom 75%",
                scrub: true,
              },
            }
          );
        }
      }, root);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return <div ref={rootRef}>{children}</div>;
}
