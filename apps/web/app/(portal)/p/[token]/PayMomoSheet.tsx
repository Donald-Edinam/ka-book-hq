"use client";

import {
  formatGhs,
  MIN_MOMO_PAYMENT_PESEWAS,
  normalizeGhanaPhone,
  type MomoNetwork,
} from "@ka-book/shared";
import { useEffect, useState } from "react";
import { AmountField } from "@/components/AmountField";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Keypad } from "@/components/Keypad";
import { Sheet } from "@/components/Sheet";
import {
  useInitiatePortalPayment,
  usePortalCheck,
  usePortalPaymentStatus,
} from "@/hooks/usePortal";
import { WebApiError } from "@/lib/api/axios";

export interface PayMomoSheetProps {
  open: boolean;
  onClose: () => void;
  token: string;
  shopName: string;
  balancePesewas: number;
  actionPass: string | null;
  onActionPassIssued: (pass: string) => void;
}

type Stage = "amount" | "verify" | "polling" | "done";

const NETWORKS: Array<{ id: MomoNetwork; label: string }> = [
  { id: "MTN", label: "MTN" },
  { id: "TELECEL", label: "Telecel" },
  { id: "AT", label: "AT" },
];

export function PayMomoSheet({
  open,
  onClose,
  token,
  shopName,
  balancePesewas,
  actionPass,
  onActionPassIssued,
}: PayMomoSheetProps) {
  const portalCheck = usePortalCheck(token);
  const initiatePayment = useInitiatePortalPayment(token);

  const [stage, setStage] = useState<Stage>("amount");
  const [rawAmount, setRawAmount] = useState("");
  const [pesewas, setPesewas] = useState(0);
  const [network, setNetwork] = useState<MomoNetwork>("MTN");
  const [momoNumber, setMomoNumber] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const paymentQuery = usePortalPaymentStatus(
    token,
    stage === "polling" ? paymentId : null,
  );
  const livePayment = paymentQuery.data;

  useEffect(() => {
    if (!open) {
      setStage("amount");
      setError(null);
      setPaymentId(null);
      setLastFour("");
    }
  }, [open]);

  useEffect(() => {
    if (livePayment?.status === "SUCCESS") {
      setStage("done");
    }
  }, [livePayment?.status]);

  const amountValid =
    pesewas >= MIN_MOMO_PAYMENT_PESEWAS && pesewas <= balancePesewas;

  async function startCharge(passToUse: string) {
    setError(null);
    const normalizedPhone = momoNumber.trim()
      ? normalizeGhanaPhone(momoNumber)
      : undefined;
    if (momoNumber.trim() && !normalizedPhone) {
      setError("Enter a valid Ghana MoMo number (e.g. 024 123 4567).");
      return;
    }

    try {
      const payment = await initiatePayment.mutateAsync({
        actionPass: passToUse,
        amountPesewas: pesewas,
        momoNumber: normalizedPhone ?? undefined,
        momoNetwork: normalizedPhone ? network : undefined,
      });
      setPaymentId(payment.id);
      setStage("polling");
    } catch (err) {
      if (err instanceof WebApiError && err.status === 401) {
        setStage("verify");
        setError("Enter the last 4 digits of your phone number to continue.");
        return;
      }
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not start MoMo payment. Please try again.",
      );
    }
  }

  async function handleAmountContinue() {
    if (!amountValid) return;
    setError(null);
    if (actionPass) {
      await startCharge(actionPass);
    } else {
      setStage("verify");
    }
  }

  async function handleVerifyAndCharge(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(lastFour)) {
      setError("Enter the last 4 digits of your phone number.");
      return;
    }
    setError(null);
    try {
      const res = await portalCheck.mutateAsync(lastFour);
      onActionPassIssued(res.actionPass);
      await startCharge(res.actionPass);
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not verify your number.",
      );
    }
  }

  const isFailed =
    livePayment?.status === "FAILED" || livePayment?.status === "EXPIRED";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        stage === "done"
          ? "Payment received"
          : stage === "polling"
            ? "Check your phone"
            : stage === "verify"
              ? "Confirm your number"
              : `Pay ${shopName}`
      }
    >
      {stage === "amount" && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between text-[13px] text-ink-secondary">
            <span>You owe: {formatGhs(balancePesewas)}</span>
            <button
              type="button"
              onClick={() => {
                setRawAmount((balancePesewas / 100).toFixed(2));
                setPesewas(balancePesewas);
              }}
              className="font-bold text-ink-brand hover:underline"
            >
              Pay full balance
            </button>
          </div>

          <AmountField
            pesewas={pesewas}
            rawInput={rawAmount}
            label="Amount to pay"
            tone="brand"
            errorText={
              pesewas > balancePesewas
                ? `Cannot exceed ${formatGhs(balancePesewas)}`
                : undefined
            }
          />

          <Keypad
            value={rawAmount}
            onChange={(nextRaw, nextPesewas) => {
              setRawAmount(nextRaw);
              setPesewas(nextPesewas);
            }}
          />

          {/* Optional MoMo network & number */}
          <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-line bg-canvas p-3">
            <div className="grid grid-cols-3 gap-1.5">
              {NETWORKS.map((net) => (
                <button
                  key={net.id}
                  type="button"
                  onClick={() => setNetwork(net.id)}
                  className={`min-h-[38px] rounded-[var(--radius-sm)] border text-[13px] font-bold ${
                    network === net.id
                      ? "border-brand bg-brand-subtle text-ink"
                      : "border-line bg-surface text-ink-secondary"
                  }`}
                >
                  {net.label}
                </button>
              ))}
            </div>
            <input
              type="tel"
              inputMode="tel"
              placeholder="MoMo number (optional if same phone)"
              value={momoNumber}
              onChange={(e) => setMomoNumber(e.target.value)}
              className="min-h-[44px] rounded-[var(--radius-sm)] border border-line-strong bg-surface px-3 text-[14px]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
            >
              {error}
            </p>
          )}

          <Button
            variant="accent"
            size="large"
            fullWidth
            disabled={!amountValid}
            loading={initiatePayment.isPending}
            onClick={() => void handleAmountContinue()}
          >
            Continue to pay {pesewas > 0 ? formatGhs(pesewas) : ""}
          </Button>
        </div>
      )}

      {stage === "verify" && (
        <form onSubmit={handleVerifyAndCharge} className="flex flex-col gap-4">
          <p className="text-[15px] text-ink-secondary">
            Type the <strong>last 4 digits</strong> of your phone number to
            confirm this payment of{" "}
            <strong className="text-ink">{formatGhs(pesewas)}</strong>.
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
            variant="accent"
            size="large"
            fullWidth
            disabled={lastFour.length !== 4}
            loading={portalCheck.isPending || initiatePayment.isPending}
          >
            Pay {formatGhs(pesewas)} by MoMo
          </Button>
        </form>
      )}

      {stage === "polling" && (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          {isFailed ? (
            <>
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-danger-subtle text-[#B8342A]">
                <Icon name="x" size={28} />
              </span>
              <div>
                <p className="text-[18px] font-bold text-ink">
                  MoMo payment did not complete
                </p>
                <p className="mt-1 text-[14px] text-ink-secondary">
                  No money was taken if you cancelled or timed out. You can try
                  again.
                </p>
              </div>
              <Button
                variant="accent"
                size="large"
                fullWidth
                onClick={() => {
                  setPaymentId(null);
                  setStage("amount");
                }}
              >
                Try again
              </Button>
            </>
          ) : (
            <>
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-line border-t-brand" />
              <div>
                <p className="text-[18px] font-bold text-ink">
                  Check your phone and enter your MoMo PIN
                </p>
                <p className="mt-1 text-[14px] text-ink-secondary">
                  Waiting for confirmation for{" "}
                  <strong className="text-ink">{formatGhs(pesewas)}</strong>...
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {stage === "done" && (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-subtle text-ink-brand">
            <Icon name="check" size={32} />
          </span>
          <div>
            <p className="text-[20px] font-extrabold text-ink">
              {formatGhs(pesewas)} received!
            </p>
            <p className="mt-1 text-[14px] text-ink-secondary">
              Thank you. Your balance with {shopName} has been updated.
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
