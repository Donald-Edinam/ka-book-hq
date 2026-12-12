"use client";

import { formatMoney } from "@ka-book/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PermissionGate } from "@/components/admin/PermissionGate";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { useAdminMe } from "@/hooks/useAdminAuth";
import {
  useAdminShopDetail,
  useFlagAdminShop,
  usePauseAdminShop,
  useSignOutShopOwner,
  useUnflagAdminShop,
  useUnpauseAdminShop,
} from "@/hooks/useAdminOps";
import { WebApiError } from "@/lib/api/axios";

type ActionMode = "pause" | "unpause" | "flag" | "unflag" | "signout" | null;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "SH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function AdminShopDetailPage() {
  const params = useParams<{ id: string }>();
  const shopId = params?.id ?? "";

  const { data: me } = useAdminMe();
  const { data: shop, isLoading, isError } = useAdminShopDetail(shopId);

  const pauseShop = usePauseAdminShop();
  const unpauseShop = useUnpauseAdminShop();
  const flagShop = useFlagAdminShop();
  const unflagShop = useUnflagAdminShop();
  const signOutOwner = useSignOutShopOwner();

  const [actionMode, setActionMode] = useState<ActionMode>(null);
  const [reason, setReason] = useState("");
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!shop || !actionMode || !reason.trim()) return;
    const cleanReason = reason.trim();
    try {
      if (actionMode === "pause") {
        await pauseShop.mutateAsync({ shopId: shop.id, reason: cleanReason });
        setBanner({ tone: "ok", text: `${shop.name} has been paused.` });
      } else if (actionMode === "unpause") {
        await unpauseShop.mutateAsync({ shopId: shop.id, reason: cleanReason });
        setBanner({ tone: "ok", text: `${shop.name} is active again.` });
      } else if (actionMode === "flag") {
        await flagShop.mutateAsync({ shopId: shop.id, reason: cleanReason });
        setBanner({ tone: "ok", text: `${shop.name} has been flagged.` });
      } else if (actionMode === "unflag") {
        await unflagShop.mutateAsync({ shopId: shop.id, reason: cleanReason });
        setBanner({ tone: "ok", text: `Cleared flag on ${shop.name}.` });
      } else if (actionMode === "signout") {
        const res = await signOutOwner.mutateAsync({
          shopId: shop.id,
          reason: cleanReason,
        });
        setBanner({
          tone: "ok",
          text: `Revoked ${res.revokedCount} owner session(s).`,
        });
      }
      setActionMode(null);
      setReason("");
    } catch (err) {
      setActionMode(null);
      setBanner({
        tone: "error",
        text: err instanceof WebApiError ? err.message : "Action failed.",
      });
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-8 w-40 animate-pulse rounded bg-[#ECE4D3]" />
        <div className="h-44 animate-pulse rounded-[16px] bg-[#FFFBF3]" />
      </div>
    );
  }

  if (isError || !shop) {
    return (
      <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-6">
        <p className="text-[15px] font-semibold text-[#14201A]">
          Shop not found.
        </p>
        <Link
          href="/admin/shops"
          className="mt-2 inline-block text-[14px] font-bold text-[#1F6B4A] hover:underline"
        >
          Back to Shops
        </Link>
      </div>
    );
  }

  const isPending =
    pauseShop.isPending ||
    unpauseShop.isPending ||
    flagShop.isPending ||
    unflagShop.isPending ||
    signOutOwner.isPending;

  return (
    <div className="flex flex-col gap-5">
      {/* Breadcrumb — Figma 86:732 */}
      <div className="flex items-center gap-2 text-[14px]">
        <Link
          href="/admin/shops"
          className="inline-flex items-center gap-1.5 font-semibold text-[#1F6B4A] hover:underline"
        >
          <Icon name="arrow-left" size={16} />
          <span>Shops</span>
        </Link>
        <span className="text-[#A39C8C]">/</span>
        <span className="text-[#56625B]">{shop.name}</span>
      </div>

      {/* Shop Header — Figma 86:739 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#EAF3EE] text-[20px] font-extrabold text-[#1F6B4A]">
            {getInitials(shop.name)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
                {shop.name}
              </h1>
              {shop.flagged && <Badge variant="overdue">Flagged</Badge>}
              <Badge variant={shop.status === "ACTIVE" ? "paid" : "paused"}>
                {shop.status}
              </Badge>
            </div>
            <p className="mt-1 text-[14.5px] text-[#56625B]">
              {shop.area ?? "Ghana"} · Joined{" "}
              {new Date(shop.createdAt).toLocaleDateString("en-GH")} · Shop ID{" "}
              {shop.id.slice(0, 8)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate
            role={me?.role}
            permission="shops.reset_owner_sessions"
          >
            <Button
              variant="secondary"
              size="medium"
              onClick={() => {
                setReason("");
                setActionMode("signout");
              }}
            >
              Sign out owner
            </Button>
          </PermissionGate>

          <PermissionGate role={me?.role} permission="shops.pause">
            <Button
              variant="secondary"
              size="medium"
              onClick={() => {
                setReason("");
                setActionMode(shop.flagged ? "unflag" : "flag");
              }}
            >
              {shop.flagged ? "Clear flag" : "Flag shop"}
            </Button>
          </PermissionGate>

          <PermissionGate role={me?.role} permission="shops.pause">
            <Button
              variant={shop.status === "ACTIVE" ? "danger" : "primary"}
              size="medium"
              onClick={() => {
                setReason("");
                setActionMode(shop.status === "ACTIVE" ? "pause" : "unpause");
              }}
            >
              {shop.status === "ACTIVE" ? "Suspend shop" : "Activate shop"}
            </Button>
          </PermissionGate>
        </div>
      </div>

      {/* Risk / Status Banner — Figma 86:771 */}
      {(shop.flagged || shop.status === "PAUSED") && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#B8342A] bg-[#FBEAE8] px-4 py-3.5">
          <div className="flex items-start gap-3">
            <Icon name="shield" size={20} className="mt-0.5 text-[#B8342A]" />
            <div>
              <p className="font-semibold text-[#B8342A]">
                {shop.status === "PAUSED"
                  ? "Shop is currently paused"
                  : "Flagged for admin review"}
              </p>
              <p className="text-[14px] text-[#14201A]">
                {shop.statusReason ||
                  "Flagged or paused by operations. Review ledger and owner activity before clearing."}
              </p>
            </div>
          </div>
          {shop.flagged && (
            <PermissionGate role={me?.role} permission="shops.pause">
              <Button
                variant="primary"
                size="medium"
                onClick={() => {
                  setReason("");
                  setActionMode("unflag");
                }}
              >
                Mark as safe
              </Button>
            </PermissionGate>
          )}
        </div>
      )}

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-[12px] border px-4 py-3 text-[14px] font-medium ${
            banner.tone === "error"
              ? "border-line-danger bg-danger-subtle text-[#B8342A]"
              : "border-line-brand bg-brand-subtle text-[#14201A]"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setBanner(null)}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      {/* 4 Shop Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
          <p className="text-[13px] font-medium text-[#56625B]">Total owed</p>
          <p className="mt-1.5 text-[24px] font-extrabold text-[#14201A] tabular-nums">
            {formatMoney(shop.metrics.totalOwedPesewas)}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
          <p className="text-[13px] font-medium text-[#56625B]">
            Credit issued
          </p>
          <p className="mt-1.5 text-[24px] font-extrabold text-[#14201A] tabular-nums">
            {formatMoney(shop.metrics.totalCreditIssuedPesewas)}
          </p>
        </div>

        <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
          <p className="text-[13px] font-medium text-[#56625B]">
            MoMo collected
          </p>
          <p className="mt-1.5 text-[24px] font-extrabold text-[#1F6B4A] tabular-nums">
            {formatMoney(shop.metrics.momoCollectedPesewas)}
          </p>
          <p className="mt-1 text-[12px] text-[#56625B]">
            {shop.metrics.momoSuccessCount} successful payments
          </p>
        </div>

        <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
          <p className="text-[13px] font-medium text-[#56625B]">
            Book size
          </p>
          <p className="mt-1.5 text-[24px] font-extrabold text-[#14201A] tabular-nums">
            {shop.counts.customers}
          </p>
          <p className="mt-1 text-[12px] text-[#56625B]">
            customers · {shop.counts.entries} entries
          </p>
        </div>
      </div>

      {/* Owners & Configuration */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
          <div className="border-b border-[#E2D7C2] bg-[#ECE4D3]/60 px-5 py-3">
            <h2 className="text-[15px] font-bold text-[#14201A]">
              Shop owners
            </h2>
          </div>
          <div className="divide-y divide-[#E2D7C2]">
            {shop.owners.map((owner) => (
              <div
                key={owner.id}
                className="flex items-center justify-between px-5 py-3.5 text-[14px]"
              >
                <span className="font-mono font-semibold text-[#14201A]">
                  {owner.phoneMasked ?? "Masked"}
                </span>
                <span className="text-[13px] text-[#56625B]">
                  {owner.lastSeenAt
                    ? `Last seen ${new Date(owner.lastSeenAt).toLocaleString("en-GH")}`
                    : "Never seen"}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
          <div className="border-b border-[#E2D7C2] bg-[#ECE4D3]/60 px-5 py-3">
            <h2 className="text-[15px] font-bold text-[#14201A]">
              Shop settings & activity
            </h2>
          </div>
          <div className="divide-y divide-[#E2D7C2] text-[14px]">
            <div className="flex justify-between px-5 py-3">
              <span className="text-[#56625B]">Credit terms</span>
              <span className="font-semibold text-[#14201A]">
                {shop.creditTermsDays} days
              </span>
            </div>
            <div className="flex justify-between px-5 py-3">
              <span className="text-[#56625B]">Daily SMS cap</span>
              <span className="font-semibold text-[#14201A]">
                {shop.dailySmsCap} / day
              </span>
            </div>
            <div className="flex justify-between px-5 py-3">
              <span className="text-[#56625B]">Orders / SMS sent</span>
              <span className="font-semibold text-[#14201A]">
                {shop.counts.orders} orders · {shop.counts.smsMessages} SMS
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Reason Sheet */}
      <Sheet
        open={Boolean(actionMode)}
        onClose={() => setActionMode(null)}
        title={
          actionMode === "pause"
            ? `Suspend ${shop.name}?`
            : actionMode === "unpause"
              ? `Activate ${shop.name}?`
              : actionMode === "flag"
                ? `Flag ${shop.name}`
                : actionMode === "unflag"
                  ? `Mark ${shop.name} as safe`
                  : `Sign out ${shop.name} owner sessions`
        }
        description="Every sensitive admin action requires an audit reason."
      >
        <form onSubmit={handleActionSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            required
            placeholder="Reason (e.g. Risk check RK-117, owner request)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          />
          <Button
            type="submit"
            variant={actionMode === "pause" ? "danger" : "primary"}
            size="large"
            fullWidth
            loading={isPending}
          >
            Confirm
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
