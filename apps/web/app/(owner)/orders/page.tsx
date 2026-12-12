"use client";

import { formatGhs } from "@ka-book/shared";
import { useEffect, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import {
  useAcceptOrder,
  useDeclineOrder,
  useOrders,
  type ApiOrder,
} from "@/hooks/useOrders";
import { WebApiError } from "@/lib/api/axios";

type OrderTab = "new" | "accepted" | "declined";

export default function OrdersPage() {
  const [tab, setTab] = useState<OrderTab>("new");
  const { data: orders = [], isLoading } = useOrders(tab);
  const acceptOrder = useAcceptOrder();
  const declineOrder = useDeclineOrder();

  const [isOnline, setIsOnline] = useState(true);
  const [acceptTarget, setAcceptTarget] = useState<ApiOrder | null>(null);
  const [declineTarget, setDeclineTarget] = useState<ApiOrder | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  async function handleConfirmAccept() {
    if (!acceptTarget) return;
    try {
      await acceptOrder.mutateAsync(acceptTarget.id);
      setAcceptTarget(null);
      setBanner({
        tone: "ok",
        text: `Accepted order from ${acceptTarget.customer.name} and added ${formatGhs(
          acceptTarget.totalPesewas,
        )} to their book.`,
      });
    } catch (err) {
      setAcceptTarget(null);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not accept order. Check your connection.",
      });
    }
  }

  async function handleConfirmDecline(e: React.FormEvent) {
    e.preventDefault();
    if (!declineTarget) return;
    try {
      await declineOrder.mutateAsync({
        orderId: declineTarget.id,
        reason: declineReason.trim() || undefined,
      });
      setDeclineTarget(null);
      setDeclineReason("");
      setBanner({
        tone: "ok",
        text: `Declined order from ${declineTarget.customer.name}.`,
      });
    } catch (err) {
      setDeclineTarget(null);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not decline order. Check your connection.",
      });
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
      <div>
        <p className="type-overline text-ink-brand">ORDERS ON CREDIT</p>
        <h1 className="type-h1 mt-1 text-ink">Customer orders</h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          Accepting an order adds it to the customer’s credit book and sends an
          SMS.
        </p>
      </div>

      {!isOnline && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-focus/40 bg-accent-subtle px-4 py-3 text-[13px] font-semibold text-warning"
        >
          <Icon name="wifi-off" size={18} className="shrink-0" />
          <span>
            You are offline. Accepting or declining orders needs an internet
            connection.
          </span>
        </div>
      )}

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-[var(--radius-md)] border px-4 py-3 text-[14px] font-medium ${
            banner.tone === "error"
              ? "border-line-danger bg-danger-subtle text-[#B8342A]"
              : "border-line-brand bg-brand-subtle text-ink"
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

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 rounded-[var(--radius-md)] bg-subtle p-1">
        {(
          [
            { id: "new", label: "New" },
            { id: "accepted", label: "Accepted" },
            { id: "declined", label: "Declined" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[42px] rounded-[var(--radius-sm)] text-[14px] font-bold transition-colors ${
              tab === t.id
                ? "bg-surface text-ink shadow-xs"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[var(--radius-lg)] bg-surface"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-[22px] border border-line bg-surface p-8 text-center">
          <p className="text-[16px] font-bold text-ink">
            No {tab} credit orders
          </p>
          <p className="mt-1 text-[14px] text-ink-secondary">
            When customers pick items on their page, their orders appear here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[16px] font-bold text-ink">
                    {order.customer.name}
                  </p>
                  <p className="text-[13px] text-ink-secondary">
                    {order.customer.phone}
                  </p>
                </div>
                <Badge
                  variant={
                    order.status === "ACCEPTED"
                      ? "paid"
                      : order.status === "DECLINED"
                        ? "overdue"
                        : "due-soon"
                  }
                >
                  {order.status === "NEW"
                    ? "New"
                    : order.status === "ACCEPTED"
                      ? "Accepted"
                      : "Declined"}
                </Badge>
              </div>

              <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-canvas px-3">
                {order.lines.map((line, idx) => (
                  <li
                    key={`${line.productId}-${idx}`}
                    className="flex items-center justify-between py-2 text-[14px]"
                  >
                    <span>
                      {line.name} × {line.quantity}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatGhs(line.lineTotalPesewas)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between text-[15px]">
                <span className="font-semibold text-ink-secondary">Total</span>
                <span className="text-[18px] font-extrabold tabular-nums text-ink">
                  {formatGhs(order.totalPesewas)}
                </span>
              </div>

              {order.declineReason && (
                <p className="text-[13px] text-[#B8342A]">
                  Reason: {order.declineReason}
                </p>
              )}

              {order.status === "NEW" && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    variant="primary"
                    size="medium"
                    disabled={!isOnline}
                    onClick={() => setAcceptTarget(order)}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    size="medium"
                    disabled={!isOnline}
                    onClick={() => {
                      setDeclineReason("");
                      setDeclineTarget(order);
                    }}
                  >
                    Decline
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Accept Check Sheet */}
      <Sheet
        open={Boolean(acceptTarget)}
        onClose={() => setAcceptTarget(null)}
        title="Accept order on credit?"
        description="This adds the order total to the customer's credit book immediately."
      >
        {acceptTarget && (
          <div className="flex flex-col gap-4">
            <div className="rounded-[var(--radius-md)] bg-brand-strong p-4 text-center text-[#FFFAF0]">
              <p className="text-[13px] opacity-80">
                {acceptTarget.customer.name}
              </p>
              <p className="mt-1 text-[28px] font-extrabold tabular-nums">
                + {formatGhs(acceptTarget.totalPesewas)}
              </p>
            </div>
            <Button
              variant="primary"
              size="large"
              fullWidth
              loading={acceptOrder.isPending}
              onClick={() => void handleConfirmAccept()}
            >
              Accept & add to book
            </Button>
          </div>
        )}
      </Sheet>

      {/* Decline Sheet */}
      <Sheet
        open={Boolean(declineTarget)}
        onClose={() => setDeclineTarget(null)}
        title="Decline order"
        description="Optionally tell the customer why you are declining."
      >
        <form onSubmit={handleConfirmDecline} className="flex flex-col gap-4">
          <input
            type="text"
            placeholder="Optional reason (e.g. Out of stock)"
            value={declineReason}
            onChange={(e) => setDeclineReason(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          />
          <Button
            type="submit"
            variant="danger"
            size="large"
            fullWidth
            loading={declineOrder.isPending}
          >
            Decline order
          </Button>
        </form>
      </Sheet>
    </main>
  );
}
