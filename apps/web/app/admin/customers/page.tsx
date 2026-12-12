"use client";

import { formatMoney } from "@ka-book/shared";
import Link from "next/link";
import { useState } from "react";
import { PermissionGate } from "@/components/admin/PermissionGate";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAdminMe } from "@/hooks/useAdminAuth";
import {
  useAdminCustomerDetail,
  useAdminCustomerSearch,
  useRevealCustomerPhone,
} from "@/hooks/useAdminOps";
import { WebApiError } from "@/lib/api/axios";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "CU";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminCustomersPage() {
  const { data: me } = useAdminMe();

  const [queryInput, setQueryInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [submitted, setSubmitted] = useState<{
    query: string;
    reason: string;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [revealedPhone, setRevealedPhone] = useState<{
    customerId: string;
    phone: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isPhoneQuery = /^\+?\d[\d\s-]{5,}$/.test(submitted?.query ?? "");
  const {
    data: searchData,
    isLoading: searching,
    isError: searchError,
  } = useAdminCustomerSearch({
    phone: isPhoneQuery ? submitted?.query : undefined,
    query: !isPhoneQuery ? submitted?.query : undefined,
    reason: submitted?.reason ?? "",
    enabled: Boolean(submitted),
  });

  const { data: detail, isLoading: loadingDetail } =
    useAdminCustomerDetail(selectedId);
  const revealPhone = useRevealCustomerPhone();

  const items = searchData?.items ?? [];

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!queryInput.trim() || !reasonInput.trim()) {
      setError("Both a customer phone/name and an audit reason are required.");
      return;
    }
    setSelectedId(null);
    setRevealedPhone(null);
    setSubmitted({
      query: queryInput.trim(),
      reason: reasonInput.trim(),
    });
  }

  async function handleRevealPhone(customerId: string) {
    const reason = submitted?.reason || reasonInput.trim();
    if (!reason) {
      setError("Enter a reason before revealing a full phone number.");
      return;
    }
    setError(null);
    try {
      const res = await revealPhone.mutateAsync({ customerId, reason });
      setRevealedPhone(res);
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not reveal customer phone.",
      );
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 125:1032 */}
      <div>
        <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
          Customers
        </h1>
        <p className="mt-1 text-[15px] text-[#56625B]">
          Reason-gated customer lookup across all shops. Every lookup and phone
          reveal is recorded in the audit log.
        </p>
      </div>

      {/* Lookup Bar — Figma 125:1036 */}
      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-3 lg:flex-row lg:items-center"
      >
        <div className="flex min-h-[50px] flex-1 items-center gap-2.5 rounded-[12px] border-2 border-[#E2D7C2] bg-[#FFFBF3] px-4 focus-within:border-[#F2A93B]">
          <Icon name="phone" size={18} className="shrink-0 text-[#56625B]" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Phone number or customer name (e.g. 024 555 0142 or Ama)"
            className="w-full bg-transparent text-[15px] text-[#14201A] placeholder:text-[#A39C8C] focus:outline-none"
          />
          {submitted && !searching && (
            <span className="shrink-0 text-[13px] font-medium text-[#164F37]">
              {items.length} {items.length === 1 ? "person" : "people"} found
            </span>
          )}
        </div>

        <div className="flex min-h-[50px] items-center gap-2 rounded-[12px] bg-[#ECE4D3] px-4 lg:w-[320px]">
          <span className="shrink-0 text-[13px] font-medium text-[#56625B]">
            Why you looked:
          </span>
          <input
            type="text"
            value={reasonInput}
            onChange={(e) => setReasonInput(e.target.value)}
            placeholder="Ticket T-2041"
            className="w-full bg-transparent text-[14.5px] font-semibold text-[#1F6B4A] placeholder:font-normal placeholder:text-[#7A847C] focus:outline-none"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="large"
          loading={searching}
        >
          Look up
        </Button>
      </form>

      {(error || searchError) && (
        <p
          role="alert"
          className="rounded-[12px] border border-line-danger bg-danger-subtle px-4 py-3 text-[13.5px] font-medium text-[#B8342A]"
        >
          {error || "Customer search failed."}
        </p>
      )}

      {/* Search Results */}
      {submitted && !searching && (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] lg:col-span-5">
            <div className="bg-[#ECE4D3] px-4 py-2.5">
              <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                Matches ({items.length})
              </p>
            </div>
            {items.length === 0 ? (
              <p className="p-5 text-[14px] text-[#56625B]">
                No customers matched your search.
              </p>
            ) : (
              <div className="divide-y divide-[#E2D7C2]">
                {items.map((c) => {
                  const active = selectedId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                        active ? "bg-[#EAF3EE]" : "hover:bg-[#FAF3E6]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#14201A]">
                          {c.name}
                        </p>
                        <p className="truncate text-[12.5px] text-[#56625B]">
                          {c.shopName} · {c.phoneMasked ?? "Masked"}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold text-[#14201A] tabular-nums">
                        {formatMoney(c.balancePesewas)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Customer Profile — Figma 125:1047 */}
          <section className="lg:col-span-7">
            {!selectedId ? (
              <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-6 text-[14px] text-[#56625B]">
                Select a customer from the left to view their book profile and
                recent ledger entries.
              </div>
            ) : loadingDetail || !detail ? (
              <div className="h-64 animate-pulse rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]" />
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#FBEAE8] text-[18px] font-extrabold text-[#B8342A]">
                        {getInitials(detail.name)}
                      </div>
                      <div>
                        <h2 className="text-[19px] font-bold text-[#14201A]">
                          {detail.name}
                        </h2>
                        <p className="font-mono text-[13.5px] font-medium text-[#56625B]">
                          {revealedPhone?.customerId === detail.id
                            ? revealedPhone.phone
                            : (detail.phoneMasked ?? "Masked")}
                        </p>
                      </div>
                    </div>

                    <PermissionGate
                      role={me?.role}
                      permission="customers.read_phone"
                    >
                      {revealedPhone?.customerId !== detail.id && (
                        <Button
                          variant="secondary"
                          size="medium"
                          loading={revealPhone.isPending}
                          onClick={() => void handleRevealPhone(detail.id)}
                        >
                          Reveal full number
                        </Button>
                      )}
                    </PermissionGate>
                  </div>

                  <div className="mt-4 grid gap-3 border-t border-[#E2D7C2] pt-4 sm:grid-cols-3">
                    <div>
                      <p className="text-[12px] font-medium text-[#56625B]">
                        Owes in total
                      </p>
                      <p className="mt-0.5 text-[20px] font-extrabold text-[#14201A] tabular-nums">
                        {formatMoney(detail.balancePesewas)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] font-medium text-[#56625B]">
                        Credit limit
                      </p>
                      <p className="mt-0.5 text-[20px] font-extrabold text-[#14201A] tabular-nums">
                        {formatMoney(detail.creditLimitPesewas)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] font-medium text-[#56625B]">
                        Shop
                      </p>
                      <Link
                        href={`/admin/shops/${detail.shop.id}`}
                        className="mt-0.5 inline-block text-[15px] font-bold text-[#1F6B4A] hover:underline"
                      >
                        {detail.shop.name}
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Recent Ledger Entries */}
                <div className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
                  <div className="bg-[#ECE4D3] px-5 py-2.5">
                    <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                      Recent entries ({detail.recentEntries.length})
                    </p>
                  </div>
                  {detail.recentEntries.length === 0 ? (
                    <p className="p-5 text-[14px] text-[#56625B]">
                      No ledger entries yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E2D7C2]">
                      {detail.recentEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-3 px-5 py-3 text-[13.5px]"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={
                                  entry.type === "CREDIT" ? "current" : "paid"
                                }
                              >
                                {entry.type}
                              </Badge>
                              <span className="text-[12.5px] text-[#56625B]">
                                {new Date(entry.createdAt).toLocaleString(
                                  "en-GH",
                                )}
                              </span>
                            </div>
                            {entry.note && (
                              <p className="mt-1 text-[13px] text-[#14201A]">
                                {entry.note}
                              </p>
                            )}
                          </div>
                          <span className="font-bold text-[#14201A] tabular-nums">
                            {formatMoney(entry.amountPesewas)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
