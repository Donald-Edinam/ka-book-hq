"use client";

import { normalizeGhanaPhone } from "@ka-book/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { WebApiError } from "@/lib/api/client";
import {
  checkMomoName,
  createCustomer,
  requestOtp,
  requestOtpCall,
  saveMomo,
  setInitialPin,
  updateShop,
  verifyOtp,
} from "@/lib/api/ownerAuth";
import {
  StepCreatePin,
  StepFirstCustomers,
  StepLanguage,
  StepMomo,
  StepOtp,
  StepPhone,
  StepReady,
  StepShopDetails,
  StepWelcome,
  type OnboardingDraft,
} from "./steps";

const TOTAL_STEPS = 9;

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [calling, setCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const [draft, setDraft] = useState<OnboardingDraft>({
    language: "en",
    voiceGuide: true,
    phone: "",
    normalizedPhone: "",
    shopName: "",
    shopArea: "",
    shopKind: "Provisions",
    momoNetwork: "MTN",
    momoNumber: "",
    momoAccountName: null,
    momoSaved: false,
    addedCustomers: [],
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  function patchDraft(patch: Partial<OnboardingDraft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function formatApiError(err: unknown): string {
    if (err instanceof WebApiError) return err.message;
    return "Something went wrong. Please try again.";
  }

  async function handleSendOtp() {
    const normalized = normalizeGhanaPhone(draft.phone);
    if (!normalized) {
      setError("Enter a valid Ghana phone number (e.g. 024 123 4567).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await requestOtp(normalized);
      patchDraft({ normalizedPhone: normalized });
      setCooldown(res.cooldownSeconds || 45);
      setStep(4);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendSms() {
    if (!draft.normalizedPhone) return;
    setError(null);
    try {
      const res = await requestOtp(draft.normalizedPhone);
      setCooldown(res.cooldownSeconds || 45);
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  async function handleCallInstead() {
    if (!draft.normalizedPhone) return;
    setCalling(true);
    setError(null);
    try {
      const res = await requestOtpCall(draft.normalizedPhone);
      setCooldown(res.cooldownSeconds || 45);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setCalling(false);
    }
  }

  async function handleVerifyOtp(code: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await verifyOtp(draft.normalizedPhone, code);
      if (!res.needsPinSetup && res.shop.name) {
        // Returning owner already set up — go straight to book
        router.replace("/home");
        return;
      }
      if (!res.needsPinSetup) {
        setStep(6);
        return;
      }
      setStep(5);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCreatePin(pin: string) {
    setLoading(true);
    setError(null);
    try {
      await setInitialPin(pin);
      setStep(6);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveShop() {
    setLoading(true);
    setError(null);
    try {
      await updateShop({
        name: draft.shopName.trim(),
        area: draft.shopArea.trim() || null,
        kind: draft.shopKind || null,
        language: draft.language,
        voiceGuide: draft.voiceGuide,
      });
      setStep(7);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckMomoName() {
    const normalized = normalizeGhanaPhone(draft.momoNumber);
    if (!normalized) {
      setError("Enter a valid Ghana Mobile Money number.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await checkMomoName(normalized, draft.momoNetwork);
      patchDraft({ momoAccountName: res.accountName });
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveMomo() {
    const normalized = normalizeGhanaPhone(draft.momoNumber);
    if (!normalized) return;
    setLoading(true);
    setError(null);
    try {
      await saveMomo(normalized, draft.momoNetwork);
      patchDraft({ momoSaved: true });
      setStep(8);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleAddCustomer(payload: {
    name: string;
    phone: string;
    openingBalancePesewas?: number;
  }): Promise<boolean> {
    const normalized = normalizeGhanaPhone(payload.phone);
    if (!normalized) {
      setError("Enter a valid Ghana phone number for this customer.");
      return false;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await createCustomer({
        name: payload.name,
        phone: normalized,
        openingBalancePesewas: payload.openingBalancePesewas,
      });
      patchDraft({
        addedCustomers: [...draft.addedCustomers, res.customer],
      });
      return true;
    } catch (err) {
      setError(formatApiError(err));
      return false;
    } finally {
      setLoading(false);
    }
  }

  const progressPct = Math.round((step / TOTAL_STEPS) * 100);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col px-5 pb-10 pt-5">
      {/* Top bar with back & progress */}
      <div className="mb-6 flex items-center justify-between gap-3">
        {step > 1 && step < 9 ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setStep((s) => Math.max(1, s - 1));
            }}
            className="inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold text-ink hover:bg-subtle"
          >
            <Icon name="arrow-left" size={18} />
            <span>Back</span>
          </button>
        ) : (
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 text-[15px] font-extrabold text-ink"
          >
            <img
              src="/images/landing/app-icon-small.svg"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7"
            />
            <span>Ka Book</span>
          </Link>
        )}

        <span className="text-[12px] font-bold tracking-[0.04em] text-ink-secondary">
          {step} / {TOTAL_STEPS}
        </span>
      </div>

      {/* Progress bar */}
      <div
        aria-hidden="true"
        className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-subtle"
      >
        <div
          className="h-full rounded-full bg-brand transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Step content */}
      {step === 1 && (
        <StepLanguage
          draft={draft}
          onSelectLanguage={(language) => patchDraft({ language })}
          onToggleVoice={(voiceGuide) => patchDraft({ voiceGuide })}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && <StepWelcome draft={draft} onNext={() => setStep(3)} />}

      {step === 3 && (
        <StepPhone
          phone={draft.phone}
          loading={loading}
          error={error}
          onChangePhone={(phone) => {
            setError(null);
            patchDraft({ phone });
          }}
          onSubmit={handleSendOtp}
        />
      )}

      {step === 4 && (
        <StepOtp
          phone={draft.phone}
          loading={loading}
          calling={calling}
          error={error}
          cooldown={cooldown}
          onVerify={handleVerifyOtp}
          onResendSms={handleResendSms}
          onCallInstead={handleCallInstead}
        />
      )}

      {step === 5 && (
        <StepCreatePin
          loading={loading}
          error={error}
          onCompletePin={handleCreatePin}
        />
      )}

      {step === 6 && (
        <StepShopDetails
          draft={draft}
          loading={loading}
          error={error}
          onUpdate={patchDraft}
          onSubmit={handleSaveShop}
        />
      )}

      {step === 7 && (
        <StepMomo
          draft={draft}
          checking={loading && !draft.momoAccountName}
          saving={loading && Boolean(draft.momoAccountName)}
          error={error}
          onUpdate={patchDraft}
          onCheckName={handleCheckMomoName}
          onConfirmSave={handleSaveMomo}
          onSkip={() => {
            setError(null);
            setStep(8);
          }}
        />
      )}

      {step === 8 && (
        <StepFirstCustomers
          draft={draft}
          saving={loading}
          error={error}
          onAddCustomer={handleAddCustomer}
          onNext={() => {
            setError(null);
            setStep(9);
          }}
        />
      )}

      {step === 9 && (
        <StepReady draft={draft} onFinish={() => router.replace("/home")} />
      )}
    </main>
  );
}
