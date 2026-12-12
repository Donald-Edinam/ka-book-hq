"use client";

import {
  normalizeGhanaPhone,
  type Language,
  type MomoNetwork,
} from "@ka-book/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import {
  useCheckMomoName,
  useCloseShop,
  useLogout,
  useLogoutAll,
  useOwnerMe,
  useRequestOtp,
  useSaveMomo,
  useUpdateShop,
} from "@/hooks/useOwnerAuth";
import { getApiBaseUrl, WebApiError } from "@/lib/api/axios";

const MOMO_NETWORKS: Array<{ id: MomoNetwork; label: string }> = [
  { id: "MTN", label: "MTN MoMo" },
  { id: "TELECEL", label: "Telecel Cash" },
  { id: "AT", label: "AT Money" },
];

export default function SettingsPage() {
  const router = useRouter();
  const { data: me, isLoading, error } = useOwnerMe();
  const updateShop = useUpdateShop();
  const checkMomo = useCheckMomoName();
  const saveMomo = useSaveMomo();
  const logout = useLogout();
  const logoutAll = useLogoutAll();
  const requestOtp = useRequestOtp();
  const closeShop = useCloseShop();

  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [kind, setKind] = useState("");
  const [creditTermsDays, setCreditTermsDays] = useState(30);
  const [language, setLanguage] = useState<Language>("en");
  const [voiceGuide, setVoiceGuide] = useState(true);

  const [momoNetwork, setMomoNetwork] = useState<MomoNetwork>("MTN");
  const [momoNumber, setMomoNumber] = useState("");
  const [checkedMomoName, setCheckedMomoName] = useState<string | null>(null);

  const [closeSheetOpen, setCloseSheetOpen] = useState(false);
  const [closeCode, setCloseCode] = useState("");
  const [otpSentForClose, setOtpSentForClose] = useState(false);

  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (error instanceof WebApiError && error.status === 401) {
      router.replace("/unlock");
    }
  }, [error, router]);

  useEffect(() => {
    if (!me) return;
    setName(me.shop.name || "");
    setArea(me.shop.area || "");
    setKind(me.shop.kind || "");
    setCreditTermsDays(me.shop.creditTermsDays || 30);
    setLanguage(me.shop.language);
    setVoiceGuide(me.shop.voiceGuide);
    if (me.shop.momoNetwork) setMomoNetwork(me.shop.momoNetwork);
    if (me.shop.momoNumber) setMomoNumber(me.shop.momoNumber);
  }, [me]);

  async function handleSaveShop(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await updateShop.mutateAsync({
        name: name.trim(),
        area: area.trim() || null,
        kind: kind.trim() || null,
        creditTermsDays,
        language,
        voiceGuide,
      });
      setBanner({ tone: "ok", text: "Shop settings saved." });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError ? err.message : "Could not save settings.",
      });
    }
  }

  async function handleCheckMomo() {
    const normalized = normalizeGhanaPhone(momoNumber);
    if (!normalized) {
      setBanner({
        tone: "error",
        text: "Enter a valid Ghana Mobile Money number.",
      });
      return;
    }
    try {
      const res = await checkMomo.mutateAsync({
        momoNumber: normalized,
        momoNetwork,
      });
      setCheckedMomoName(res.accountName);
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not check MoMo name.",
      });
    }
  }

  async function handleSaveMomo() {
    const normalized = normalizeGhanaPhone(momoNumber);
    if (!normalized) return;
    try {
      await saveMomo.mutateAsync({
        momoNumber: normalized,
        momoNetwork,
      });
      setCheckedMomoName(null);
      setBanner({ tone: "ok", text: "MoMo number updated." });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not save MoMo number.",
      });
    }
  }

  if (isLoading) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
        <div className="h-8 w-36 animate-pulse rounded bg-surface" />
        <div className="h-64 animate-pulse rounded-[22px] bg-surface" />
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-5">
      <div>
        <p className="type-overline text-ink-brand">SETTINGS</p>
        <h1 className="type-h1 mt-1 text-ink">Shop & account</h1>
      </div>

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

      {/* Shop Profile & Preferences */}
      <form
        onSubmit={handleSaveShop}
        className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5"
      >
        <h2 className="type-h3 text-ink">Shop details</h2>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="set-name" className="text-[14px] font-semibold">
            Shop name *
          </label>
          <input
            id="set-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-area" className="text-[14px] font-semibold">
              Area or market
            </label>
            <input
              id="set-area"
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-kind" className="text-[14px] font-semibold">
              Shop type
            </label>
            <input
              id="set-kind"
              type="text"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-terms" className="text-[14px] font-semibold">
              Credit terms (days before overdue)
            </label>
            <input
              id="set-terms"
              type="number"
              min={1}
              max={365}
              value={creditTermsDays}
              onChange={(e) => setCreditTermsDays(Number(e.target.value) || 30)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px] tabular-nums"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[14px] font-semibold">Language</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "en", label: "English" },
                  { id: "tw", label: "Twi" },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setLanguage(lang.id)}
                  className={`min-h-[48px] rounded-[var(--radius-md)] border-2 text-[14px] font-bold ${
                    language === lang.id
                      ? "border-brand bg-brand-subtle text-ink"
                      : "border-line bg-canvas text-ink-secondary"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-canvas px-4 py-2.5">
          <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <Icon name="volume" size={18} className="text-ink-brand" />
            <span>Voice guide enabled</span>
          </span>
          <input
            type="checkbox"
            checked={voiceGuide}
            onChange={(e) => setVoiceGuide(e.target.checked)}
            className="h-5 w-5 accent-[#1F6B4A]"
          />
        </label>

        <Button
          type="submit"
          variant="primary"
          size="large"
          fullWidth
          loading={updateShop.isPending}
        >
          Save shop details
        </Button>
      </form>

      {/* MoMo Settlement Account */}
      <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5">
        <h2 className="type-h3 text-ink">Mobile Money number</h2>

        <div className="grid grid-cols-3 gap-2">
          {MOMO_NETWORKS.map((net) => (
            <button
              key={net.id}
              type="button"
              onClick={() => {
                setMomoNetwork(net.id);
                setCheckedMomoName(null);
              }}
              className={`min-h-[48px] rounded-[var(--radius-md)] border-2 px-2 text-[13px] font-bold ${
                momoNetwork === net.id
                  ? "border-brand bg-brand-subtle text-ink"
                  : "border-line bg-canvas text-ink-secondary"
              }`}
            >
              {net.label}
            </button>
          ))}
        </div>

        <input
          type="tel"
          inputMode="tel"
          placeholder="024 555 0199"
          value={momoNumber}
          onChange={(e) => {
            setMomoNumber(e.target.value);
            setCheckedMomoName(null);
          }}
          aria-label="Mobile Money number"
          className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[16px] font-semibold"
        />

        {checkedMomoName ? (
          <div className="rounded-[var(--radius-md)] border-2 border-brand bg-brand-subtle p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-ink-brand">
              IS THIS YOU?
            </p>
            <p className="mt-1 text-[17px] font-extrabold text-ink">
              {checkedMomoName}
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                variant="accent"
                size="medium"
                fullWidth
                loading={saveMomo.isPending}
                onClick={() => void handleSaveMomo()}
              >
                Yes, save MoMo
              </Button>
              <Button
                variant="secondary"
                size="medium"
                onClick={() => setCheckedMomoName(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="secondary"
            size="medium"
            fullWidth
            loading={checkMomo.isPending}
            onClick={() => void handleCheckMomo()}
          >
            Verify & update MoMo number
          </Button>
        )}
      </section>

      {/* Book Export & Security Actions */}
      <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-5">
        <h2 className="type-h3 text-ink">Your book & security</h2>

        <a
          href={`${getApiBaseUrl()}/shop/export`}
          download="ka-book-export.csv"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] border border-line bg-canvas px-5 text-[15px] font-semibold text-ink hover:bg-subtle"
        >
          <Icon name="book" size={18} />
          <span>Download CSV book backup</span>
        </a>

        <Button
          variant="secondary"
          size="medium"
          fullWidth
          loading={logout.isPending}
          onClick={async () => {
            await logout.mutateAsync();
            router.replace("/unlock");
          }}
        >
          Sign out on this phone
        </Button>

        <Button
          variant="secondary"
          size="medium"
          fullWidth
          loading={logoutAll.isPending}
          onClick={async () => {
            await logoutAll.mutateAsync();
            router.replace("/unlock");
          }}
        >
          Sign out all devices
        </Button>

        <Button
          variant="danger"
          size="medium"
          fullWidth
          onClick={() => {
            setCloseCode("");
            setOtpSentForClose(false);
            setCloseSheetOpen(true);
          }}
        >
          Close shop account
        </Button>
      </section>

      {/* Close Account Sheet */}
      <Sheet
        open={closeSheetOpen}
        onClose={() => setCloseSheetOpen(false)}
        title="Close shop account"
        description="Closes your shop and signs out all phones. We’ll send a 6-number SMS code to confirm."
      >
        <div className="flex flex-col gap-4">
          {!otpSentForClose ? (
            <Button
              variant="danger"
              size="large"
              fullWidth
              loading={requestOtp.isPending}
              onClick={async () => {
                if (!me?.owner.phone) return;
                await requestOtp.mutateAsync(me.owner.phone);
                setOtpSentForClose(true);
              }}
            >
              Send SMS code to confirm
            </Button>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await closeShop.mutateAsync(closeCode);
                router.replace("/");
              }}
              className="flex flex-col gap-4"
            >
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-number SMS code"
                value={closeCode}
                onChange={(e) =>
                  setCloseCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-4 text-center text-[20px] font-bold tracking-[0.2em]"
              />
              <Button
                type="submit"
                variant="danger"
                size="large"
                fullWidth
                disabled={closeCode.length !== 6}
                loading={closeShop.isPending}
              >
                Permanently close shop
              </Button>
            </form>
          )}
        </div>
      </Sheet>
    </main>
  );
}
