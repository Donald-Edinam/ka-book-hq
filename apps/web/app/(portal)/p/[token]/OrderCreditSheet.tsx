"use client";

import { formatGhs } from "@ka-book/shared";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import {
  useCreatePortalOrder,
  usePortalCheck,
  usePortalProducts,
  type PortalOrderRecord,
} from "@/hooks/usePortal";
import { WebApiError } from "@/lib/api/axios";

export interface OrderCreditSheetProps {
  open: boolean;
  onClose: () => void;
  token: string;
  shopName: string;
  creditLeftPesewas: number | null;
  actionPass: string | null;
  onActionPassIssued: (pass: string) => void;
}

type Stage = "browse" | "verify" | "done";

export function OrderCreditSheet({
  open,
  onClose,
  token,
  shopName,
  creditLeftPesewas,
  actionPass,
  onActionPassIssued,
}: OrderCreditSheetProps) {
  const { data: products = [], isLoading } = usePortalProducts(token, open);
  const portalCheck = usePortalCheck(token);
  const createOrder = useCreatePortalOrder(token);

  const [stage, setStage] = useState<Stage>("browse");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [createdOrder, setCreatedOrder] = useState<PortalOrderRecord | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setStage("browse");
      setQuantities({});
      setNote("");
      setLastFour("");
      setCreatedOrder(null);
      setError(null);
    }
  }, [open]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    if (categoryFilter === "All") return products;
    return products.filter((p) => p.category === categoryFilter);
  }, [products, categoryFilter]);

  const selectedLines = useMemo(() => {
    return products
      .filter((p) => (quantities[p.id] ?? 0) > 0)
      .map((p) => ({
        productId: p.id,
        quantity: quantities[p.id] ?? 0,
        subtotalPesewas: p.pricePesewas * (quantities[p.id] ?? 0),
      }));
  }, [products, quantities]);

  const totalPesewas = useMemo(
    () => selectedLines.reduce((acc, l) => acc + l.subtotalPesewas, 0),
    [selectedLines],
  );

  const exceedsCredit =
    creditLeftPesewas !== null && totalPesewas > creditLeftPesewas;

  function adjustQty(productId: string, delta: number) {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(99, (prev[productId] ?? 0) + delta));
      return { ...prev, [productId]: next };
    });
  }

  async function submitOrder(passToUse: string) {
    setError(null);
    try {
      const order = await createOrder.mutateAsync({
        actionPass: passToUse,
        lines: selectedLines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
        })),
        note: note.trim() || undefined,
      });
      setCreatedOrder(order);
      setStage("done");
    } catch (err) {
      if (err instanceof WebApiError && err.status === 401) {
        setStage("verify");
        setError("Enter the last 4 digits of your phone number to continue.");
        return;
      }
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not send order. Please try again.",
      );
    }
  }

  async function handleContinueFromBrowse() {
    if (selectedLines.length === 0 || exceedsCredit) return;
    if (actionPass) {
      await submitOrder(actionPass);
    } else {
      setStage("verify");
    }
  }

  async function handleVerifyAndSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(lastFour)) {
      setError("Enter the last 4 digits of your phone number.");
      return;
    }
    setError(null);
    try {
      const res = await portalCheck.mutateAsync(lastFour);
      onActionPassIssued(res.actionPass);
      await submitOrder(res.actionPass);
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not verify your number.",
      );
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        stage === "done"
          ? "Order sent"
          : stage === "verify"
            ? "Confirm your number"
            : `Order from ${shopName}`
      }
    >
      {stage === "browse" && (
        <div className="flex flex-col gap-4">
          {creditLeftPesewas !== null && (
            <p className="rounded-[var(--radius-md)] bg-subtle px-3.5 py-2 text-[13px] font-medium text-ink-secondary">
              You can still take{" "}
              <strong className="text-ink">
                {formatGhs(creditLeftPesewas)}
              </strong>{" "}
              on credit.
            </p>
          )}

          {categories.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold ${
                    categoryFilter === cat
                      ? "bg-brand text-on-brand"
                      : "border border-line bg-surface text-ink-secondary"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {isLoading ? (
            <div className="h-40 animate-pulse rounded-[var(--radius-md)] bg-subtle" />
          ) : filteredProducts.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-ink-secondary">
              No items listed yet. Call {shopName} directly to order.
            </p>
          ) : (
            <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const qty = quantities[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-bold text-ink">
                        {p.name}
                      </p>
                      <p className="text-[12px] text-ink-secondary">
                        {formatGhs(p.pricePesewas)} · {p.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        disabled={qty === 0}
                        onClick={() => adjustQty(p.id, -1)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line bg-canvas text-[16px] font-bold disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-[14px] font-bold tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add ${p.name}`}
                        onClick={() => adjustQty(p.id, 1)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-brand text-[16px] font-bold text-on-brand"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selectedLines.length > 0 && (
            <input
              type="text"
              placeholder="Note for shop (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[44px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[14px]"
            />
          )}

          {exceedsCredit && (
            <p className="text-[13px] font-semibold text-[#B8342A]">
              Order total exceeds your credit left ({formatGhs(creditLeftPesewas ?? 0)}).
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
            >
              {error}
            </p>
          )}

          <Button
            variant="primary"
            size="large"
            fullWidth
            disabled={selectedLines.length === 0 || exceedsCredit}
            loading={createOrder.isPending}
            onClick={() => void handleContinueFromBrowse()}
          >
            {selectedLines.length > 0
              ? `Send order (${formatGhs(totalPesewas)})`
              : "Pick items to order"}
          </Button>
        </div>
      )}

      {stage === "verify" && (
        <form onSubmit={handleVerifyAndSubmit} className="flex flex-col gap-4">
          <p className="text-[15px] text-ink-secondary">
            Type the <strong>last 4 digits</strong> of your phone number to send
            your credit order ({formatGhs(totalPesewas)}).
          </p>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="••••"
            value={lastFour}
            onChange={(e) =>
              setLastFour(e.target.value.replace(/\D/g, "").slice(0, 4))
            }
            className="min-h-[54px] rounded-[var(--radius-md)] border-2 border-line-strong bg-canvas px-4 text-center text-[24px] font-extrabold tracking-[0.35em] tabular-nums"
          />
          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
            >
              {error}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            size="large"
            fullWidth
            disabled={lastFour.length !== 4}
            loading={portalCheck.isPending || createOrder.isPending}
          >
            Confirm & send order
          </Button>
        </form>
      )}

      {stage === "done" && createdOrder && (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-subtle text-ink-brand">
            <Icon name="check" size={32} />
          </span>
          <div>
            <p className="text-[20px] font-extrabold text-ink">
              Order sent to {shopName}
            </p>
            <p className="mt-1 text-[14px] text-ink-secondary">
              Status: <strong>Waiting for shop to accept</strong> (
              {formatGhs(createdOrder.totalPesewas)})
            </p>
          </div>
          <Button variant="primary" size="large" fullWidth onClick={onClose}>
            Done
          </Button>
        </div>
      )}
    </Sheet>
  );
}
