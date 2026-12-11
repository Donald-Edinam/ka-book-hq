import React from "react";

interface PaperBookCardProps {
  className?: string;
  compact?: boolean;
}

const LEDGER_ROWS = [
  { name: "Kofi M.", note: "rice x2", amount: "50" },
  { name: "Ama S.", note: "rice + oil", amount: "45" },
  { name: "Akosua", note: "milk, eggs", amount: "34", crossed: true },
  { name: "Yaw", note: "???", amount: "20" },
  { name: "Kwame", note: "since Oct!!", amount: "212", circled: true },
  { name: "Esi", note: "bread", amount: "10" },
  { name: "Kojo", note: "paid?? ask", amount: "30" },
  { name: "Adwoa", note: "gari", amount: "15", crossed: true },
  { name: "Kofi M.", note: "sugar", amount: "12" },
  { name: "Ama S.", note: "oil", amount: "20" },
  { name: "Akos B.", note: "30", amount: "" },
  { name: "Yaa", note: "tins", amount: "45" },
];

export function PaperBookCard({
  className = "",
  compact = false,
}: PaperBookCardProps) {
  const rowHeight = compact ? 27 : 30.5;
  const headerOffset = compact ? 42 : 48;

  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-[6px] bg-[#FBF5E3] shadow-[0_16px_36px_rgba(0,0,0,0.35)] select-none ${
        compact ? "h-[396px] w-[304px]" : "h-[452px] w-[346px]"
      } ${className}`}
    >
      {/* Horizontal ruled lines */}
      {Array.from({ length: 13 }).map((_, idx) => (
        <div
          key={idx}
          className="absolute left-0 right-0 h-px bg-[#8CB2D9]/50"
          style={{ top: `${headerOffset + 22 + idx * rowHeight}px` }}
        />
      ))}

      {/* Vertical red margin line */}
      <div
        className="absolute bottom-0 top-0 w-[1.5px] bg-[#C73329]/55"
        style={{ left: compact ? "44px" : "50px" }}
      />

      {/* Binder punch holes */}
      {[52, 138, 224, 310, 396].map((top) => (
        <div
          key={top}
          className="absolute h-3 w-3 rounded-full bg-[#0E1F17]/90 shadow-inner"
          style={{ left: compact ? "15px" : "17px", top: `${top}px` }}
        />
      ))}

      {/* Header */}
      <p
        className="font-hand absolute font-bold text-[#293885]"
        style={{
          left: compact ? "56px" : "64px",
          top: compact ? "18px" : "22px",
          fontSize: compact ? "23px" : "26px",
        }}
      >
        Nov &nbsp;·&nbsp; ɛka book
      </p>

      {/* Handwritten ledger rows */}
      {LEDGER_ROWS.map((row, idx) => {
        const top = headerOffset + idx * rowHeight;
        return (
          <div
            key={`${row.name}-${idx}`}
            className="font-hand absolute right-4 flex items-baseline text-[#293885]"
            style={{
              left: compact ? "56px" : "64px",
              top: `${top}px`,
              fontSize: compact ? "20px" : "22px",
              lineHeight: 1.2,
            }}
          >
            <span className="w-[88px] shrink-0">{row.name}</span>
            <span className="flex-1 text-[0.92em] opacity-90">{row.note}</span>
            <span className="relative w-10 text-right font-bold">
              {row.amount}
              {row.circled && (
                <img
                  src="/images/landing/hand-circle.svg"
                  alt=""
                  className="pointer-events-none absolute -right-2 -top-1.5 h-9 w-16 max-w-none rotate-6"
                />
              )}
            </span>
            {row.crossed && (
              <span className="pointer-events-none absolute left-0 right-1 top-[55%] h-[2px] -rotate-1 bg-[#293885]/80" />
            )}
          </div>
        );
      })}

      {/* Water stain */}
      <img
        src="/images/landing/water-stain.svg"
        alt=""
        className="pointer-events-none absolute bottom-5 right-3 h-[120px] w-[164px] rotate-12 opacity-90"
      />

      {/* Torn top-right corner */}
      <img
        src="/images/landing/torn-corner.svg"
        alt=""
        className="pointer-events-none absolute right-0 top-0 h-[58px] w-[58px]"
      />
    </div>
  );
}
