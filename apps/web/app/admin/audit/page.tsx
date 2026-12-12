"use client";

import { useState } from "react";
import { Badge } from "@/components/Badge";
import { useAdminAudit } from "@/hooks/useAdminTeam";

export default function AdminAuditPage() {
  const [area, setArea] = useState("");
  const [who, setWho] = useState("");
  const [sensitiveOnly, setSensitiveOnly] = useState<boolean | undefined>(
    undefined,
  );

  const { data, isLoading } = useAdminAudit({
    area: area.trim() || undefined,
    who: who.trim() || undefined,
    sensitive: sensitiveOnly,
  });

  const events = data?.items ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="type-overline text-ink-brand">COMPLIANCE & SECURITY</p>
        <h1 className="type-h1 mt-1 text-ink">Audit log</h1>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-[18px] border border-line bg-surface p-4 sm:grid-cols-3">
        <input
          type="text"
          placeholder="Filter by action (e.g. SHOP, ADMIN, SMS)"
          value={area}
          onChange={(e) => setArea(e.target.value)}
          className="min-h-[44px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[14px]"
        />
        <input
          type="text"
          placeholder="Filter by actor ID"
          value={who}
          onChange={(e) => setWho(e.target.value)}
          className="min-h-[44px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[14px]"
        />
        <select
          value={
            sensitiveOnly === undefined
              ? "all"
              : sensitiveOnly
                ? "true"
                : "false"
          }
          onChange={(e) => {
            const v = e.target.value;
            setSensitiveOnly(
              v === "all" ? undefined : v === "true" ? true : false,
            );
          }}
          className="min-h-[44px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[14px]"
        >
          <option value="all">All events</option>
          <option value="true">Sensitive only</option>
          <option value="false">Standard only</option>
        </select>
      </div>

      {/* Audit table */}
      <section className="overflow-hidden rounded-[20px] border border-line bg-surface">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-surface" />
        ) : events.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-ink-secondary">
            No audit events match your filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="border-b border-line bg-canvas/60 text-[12px] font-bold uppercase tracking-[0.04em] text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Reason / Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-canvas/40">
                    <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-ink-secondary">
                      {new Date(ev.at).toLocaleString("en-GH")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[12.5px] font-bold text-ink">
                          {ev.action}
                        </span>
                        {ev.sensitive && (
                          <Badge variant="overdue">Sensitive</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-ink-secondary">
                      {ev.actorType}: {ev.actor.slice(0, 10)}…
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">
                      {ev.reason || ev.targetId || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
