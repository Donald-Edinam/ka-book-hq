"use client";

import { useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAdminAudit } from "@/hooks/useAdminTeam";

export default function AdminAuditPage() {
  const [area, setArea] = useState("");
  const [who, setWho] = useState("");
  const [sensitiveOnly, setSensitiveOnly] = useState(false);

  const { data, isLoading } = useAdminAudit({
    area: area.trim() || undefined,
    who: who.trim() || undefined,
    sensitive: sensitiveOnly ? true : undefined,
  });

  const events = data?.items ?? [];

  function handleExportCsv() {
    if (events.length === 0) return;
    const header = ["id", "at", "action", "actorType", "actor", "sensitive", "targetId", "reason"];
    const rows = events.map((ev) =>
      [
        ev.id,
        ev.at,
        ev.action,
        ev.actorType,
        ev.actor,
        String(ev.sensitive),
        ev.targetId ?? "",
        (ev.reason ?? "").replace(/"/g, '""'),
      ]
        .map((v) => `"${v}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kabook-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 117:570 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            Audit log
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            Every action by staff, shop owners and the system. Entries cannot be
            changed or deleted.
          </p>
        </div>

        <Button
          variant="secondary"
          size="medium"
          disabled={events.length === 0}
          onClick={handleExportCsv}
        >
          <Icon name="share" size={17} />
          <span>Export for review</span>
        </Button>
      </div>

      {/* Filters — Figma 117:1170 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex min-h-[42px] w-full items-center gap-2 rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3 sm:w-[320px]">
          <Icon name="search" size={17} className="shrink-0 text-[#A39C8C]" />
          <input
            type="text"
            placeholder="Action, shop, payment or case ID"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="w-full bg-transparent text-[14px] text-[#14201A] placeholder:text-[#A39C8C] focus:outline-none"
          />
        </div>

        <div className="flex min-h-[42px] items-center gap-2 rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3 text-[14px]">
          <span className="text-[#56625B]">Who:</span>
          <input
            type="text"
            placeholder="Everyone"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            className="w-32 bg-transparent font-semibold text-[#14201A] placeholder:font-semibold placeholder:text-[#14201A] focus:outline-none"
          />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={sensitiveOnly}
          onClick={() => setSensitiveOnly((prev) => !prev)}
          className="flex min-h-[42px] items-center gap-2.5 rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3.5 text-[14px] font-semibold text-[#14201A] transition-colors hover:bg-[#FAF3E6]"
        >
          <span
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
              sensitiveOnly ? "bg-[#1F6B4A]" : "bg-[#D8D0C2]"
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                sensitiveOnly ? "translate-x-4.5" : "translate-x-1"
              }`}
            />
          </span>
          <span>Sensitive only</span>
        </button>
      </div>

      {/* Audit Log Card — Figma 117:1196 */}
      <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
        <div className="bg-[#ECE4D3] px-5 py-2">
          <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
            {events.length} logged {events.length === 1 ? "event" : "events"}
          </p>
        </div>

        {isLoading ? (
          <div className="h-48 animate-pulse bg-[#FFFBF3]" />
        ) : events.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-[#56625B]">
            No audit events match your filters.
          </p>
        ) : (
          <div className="divide-y divide-[#E2D7C2]">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13.5px] transition-colors hover:bg-[#FAF3E6]"
              >
                <span className="w-[155px] shrink-0 text-[12.5px] font-medium text-[#56625B]">
                  {new Date(ev.at).toLocaleString("en-GH")}
                </span>

                <div className="flex w-[160px] shrink-0 items-center gap-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ECE4D3] text-[11px] font-bold text-[#56625B]">
                    {ev.actorType.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="truncate font-mono text-[12px] font-medium text-[#56625B]">
                    {ev.actor.slice(0, 10)}…
                  </span>
                </div>

                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <span className="font-mono text-[12.5px] font-bold text-[#14201A]">
                    {ev.action}
                  </span>
                  {ev.sensitive && <Badge variant="overdue">Sensitive</Badge>}
                  <span className="text-[13px] text-[#56625B]">
                    {ev.reason || ev.targetId || "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
