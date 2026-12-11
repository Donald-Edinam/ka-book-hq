"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type ReactNode, useLayoutEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

interface LandingMotionOrchestratorProps {
  children: ReactNode;
}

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
        /* ── 1. Hero Entrance + Opposing Book / Phone Parallax ── */
        const heroItems = root.querySelectorAll('[data-gsap="hero-item"]');
        if (heroItems.length > 0) {
          gsap.from(heroItems, {
            y: 28,
            opacity: 0,
            duration: 0.85,
            stagger: 0.09,
            ease: "power3.out",
            clearProps: "transform,opacity",
          });
        }

        const heroBook = root.querySelector('[data-gsap="hero-book"]');
        const heroPhone = root.querySelector('[data-gsap="hero-phone"]');
        const heroSection = root.querySelector('[data-gsap="hero-section"]');

        if (heroBook) {
          gsap.from(heroBook, {
            y: 44,
            opacity: 0,
            rotation: 12,
            duration: 1.0,
            delay: 0.15,
            ease: "power3.out",
          });
        }

        if (heroPhone) {
          gsap.from(heroPhone, {
            y: 60,
            opacity: 0,
            rotation: -7,
            duration: 1.05,
            delay: 0.25,
            ease: "power3.out",
          });
        }

        if (heroSection && heroBook) {
          gsap.to(heroBook, {
            y: 72,
            rotation: 11,
            ease: "none",
            scrollTrigger: {
              trigger: heroSection,
              start: "top top",
              end: "bottom top",
              scrub: 1.1,
            },
          });
        }

        if (heroSection && heroPhone) {
          gsap.to(heroPhone, {
            y: -64,
            rotation: 0,
            ease: "none",
            scrollTrigger: {
              trigger: heroSection,
              start: "top top",
              end: "bottom top",
              scrub: 0.9,
            },
          });
        }

        /* ── 2. Your Number Calculator Card Reveal ── */
        const calcCard = root.querySelector('[data-gsap="calc-card"]');
        if (calcCard) {
          gsap.from(calcCard, {
            y: 44,
            scale: 0.97,
            opacity: 0,
            duration: 0.85,
            ease: "power3.out",
            scrollTrigger: {
              trigger: calcCard,
              start: "top 86%",
              once: true,
            },
          });
        }

        /* ── 3. Story Timeline: Scroll-Driven Progress Line + Chapters ── */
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
                start: "top 65%",
                end: "bottom 75%",
                scrub: 0.6,
              },
            }
          );
        }

        const chapters = root.querySelectorAll('[data-gsap="story-chapter"]');
        chapters.forEach((chapter, index) => {
          const media = chapter.querySelector('[data-gsap="story-media"]');
          const text = chapter.querySelector('[data-gsap="story-text"]');
          const dot = chapter.querySelector('[data-gsap="story-dot"]');
          const parallaxImg = chapter.querySelector(
            '[data-gsap="parallax-img"]'
          );

          const isEven = index % 2 === 0;

          if (media) {
            gsap.from(media, {
              x: isEven ? -36 : 36,
              y: 28,
              opacity: 0,
              duration: 0.9,
              ease: "power3.out",
              scrollTrigger: {
                trigger: chapter,
                start: "top 82%",
                once: true,
              },
            });
          }

          if (text) {
            gsap.from(text, {
              x: isEven ? 36 : -36,
              y: 24,
              opacity: 0,
              duration: 0.9,
              delay: 0.08,
              ease: "power3.out",
              scrollTrigger: {
                trigger: chapter,
                start: "top 82%",
                once: true,
              },
            });
          }

          if (dot) {
            gsap.fromTo(
              dot,
              { scale: 0.72, opacity: 0.5 },
              {
                scale: 1,
                opacity: 1,
                duration: 0.45,
                ease: "back.out(2)",
                scrollTrigger: {
                  trigger: chapter,
                  start: "top 72%",
                  once: true,
                },
              }
            );
          }

          if (parallaxImg) {
            gsap.fromTo(
              parallaxImg,
              { yPercent: -7, scale: 1.08 },
              {
                yPercent: 7,
                scale: 1.08,
                ease: "none",
                scrollTrigger: {
                  trigger: chapter,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: true,
                },
              }
            );
          }
        });

        /* MoMo received toast pop */
        const storyToast = root.querySelector('[data-gsap="story-toast"]');
        if (storyToast) {
          gsap.from(storyToast, {
            y: 30,
            scale: 0.9,
            opacity: 0,
            duration: 0.75,
            ease: "back.out(1.7)",
            scrollTrigger: {
              trigger: storyToast,
              start: "top 90%",
              once: true,
            },
          });
        }

        /* Handwritten annotations & payoff */
        const handNotes = root.querySelectorAll('[data-gsap="hand-note"]');
        handNotes.forEach((note) => {
          gsap.from(note, {
            y: 22,
            opacity: 0,
            rotation: -2,
            duration: 0.8,
            ease: "power2.out",
            scrollTrigger: {
              trigger: note,
              start: "top 88%",
              once: true,
            },
          });
        });

        /* ── 4. Paper vs Ka Book Comparison ── */
        const diffSection = root.querySelector('[data-gsap="diff-section"]');
        const diffPaper = root.querySelector('[data-gsap="diff-paper"]');
        const diffKabook = root.querySelector('[data-gsap="diff-kabook"]');
        const diffChecks = root.querySelectorAll('[data-gsap="diff-check"]');

        if (diffSection && diffPaper) {
          gsap.from(diffPaper, {
            y: 44,
            rotation: -1.8,
            opacity: 0,
            duration: 0.85,
            ease: "power3.out",
            scrollTrigger: {
              trigger: diffSection,
              start: "top 78%",
              once: true,
            },
          });
        }

        if (diffSection && diffKabook) {
          gsap.from(diffKabook, {
            y: 44,
            rotation: 1.2,
            opacity: 0,
            duration: 0.85,
            delay: 0.12,
            ease: "power3.out",
            scrollTrigger: {
              trigger: diffSection,
              start: "top 78%",
              once: true,
            },
          });
        }

        if (diffChecks.length > 0 && diffKabook) {
          gsap.from(diffChecks, {
            x: 18,
            opacity: 0,
            duration: 0.55,
            stagger: 0.08,
            delay: 0.28,
            ease: "power2.out",
            scrollTrigger: {
              trigger: diffKabook,
              start: "top 80%",
              once: true,
            },
          });
        }

        /* ── 5. For Your Customers + Portal Phone Parallax ── */
        const customersSection = root.querySelector(
          '[data-gsap="customers-section"]'
        );
        const customerPoints = root.querySelectorAll(
          '[data-gsap="customer-point"]'
        );
        const customersPhone = root.querySelector(
          '[data-gsap="customers-phone"]'
        );

        if (customersSection && customerPoints.length > 0) {
          gsap.from(customerPoints, {
            y: 24,
            opacity: 0,
            duration: 0.7,
            stagger: 0.1,
            ease: "power3.out",
            scrollTrigger: {
              trigger: customersSection,
              start: "top 78%",
              once: true,
            },
          });
        }

        if (customersSection && customersPhone) {
          gsap.fromTo(
            customersPhone,
            { y: 42 },
            {
              y: -36,
              ease: "none",
              scrollTrigger: {
                trigger: customersSection,
                start: "top bottom",
                end: "bottom top",
                scrub: 1.0,
              },
            }
          );
        }

        /* ── 6. Pricing Cards Stagger ── */
        const pricingGrid = root.querySelector('[data-gsap="pricing-grid"]');
        const pricingCards = root.querySelectorAll(
          '[data-gsap="pricing-card"]'
        );
        if (pricingGrid && pricingCards.length > 0) {
          gsap.from(pricingCards, {
            y: 44,
            opacity: 0,
            duration: 0.8,
            stagger: 0.12,
            ease: "power3.out",
            scrollTrigger: {
              trigger: pricingGrid,
              start: "top 82%",
              once: true,
            },
          });
        }

        /* ── 7. Final CTA: Paper Book Parallax + "MOVED TO KA BOOK" Stamp Slam ── */
        const ctaBanner = root.querySelector('[data-gsap="cta-banner"]');
        const ctaBook = root.querySelector('[data-gsap="cta-book"]');
        const ctaStamp = root.querySelector('[data-gsap="cta-stamp"]');

        if (ctaBanner && ctaBook) {
          gsap.fromTo(
            ctaBook,
            { y: -28, rotation: -15 },
            {
              y: 30,
              rotation: -9,
              ease: "none",
              scrollTrigger: {
                trigger: ctaBanner,
                start: "top bottom",
                end: "bottom top",
                scrub: 1.0,
              },
            }
          );
        }

        if (ctaBanner && ctaStamp) {
          gsap.from(ctaStamp, {
            scale: 1.65,
            opacity: 0,
            rotation: 24,
            duration: 0.65,
            ease: "back.out(1.8)",
            scrollTrigger: {
              trigger: ctaBanner,
              start: "top 72%",
              once: true,
            },
          });
        }

        /* ── 8. FAQ Stagger ── */
        const faqList = root.querySelector('[data-gsap="faq-list"]');
        const faqItems = root.querySelectorAll('[data-gsap="faq-item"]');
        if (faqList && faqItems.length > 0) {
          gsap.from(faqItems, {
            y: 22,
            opacity: 0,
            duration: 0.6,
            stagger: 0.08,
            ease: "power2.out",
            scrollTrigger: {
              trigger: faqList,
              start: "top 84%",
              once: true,
            },
          });
        }

        /* ── 9. Footer Oversized Watermark Parallax ── */
        const footer = root.querySelector('[data-gsap="footer-section"]');
        const watermark = root.querySelector('[data-gsap="footer-watermark"]');
        const watermarkDot = root.querySelector(
          '[data-gsap="footer-watermark-dot"]'
        );

        if (footer && watermark) {
          gsap.fromTo(
            watermark,
            { y: 56 },
            {
              y: 0,
              ease: "none",
              scrollTrigger: {
                trigger: footer,
                start: "top bottom",
                end: "bottom bottom",
                scrub: 0.8,
              },
            }
          );
        }

        if (footer && watermarkDot) {
          gsap.from(watermarkDot, {
            scale: 0,
            opacity: 0,
            duration: 0.7,
            ease: "back.out(2.2)",
            scrollTrigger: {
              trigger: footer,
              start: "center bottom",
              once: true,
            },
          });
        }
      }, root);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return <div ref={rootRef}>{children}</div>;
}
