"use client";

import { useEffect, useState } from "react";
import { PermissionGate } from "@/components/admin/PermissionGate";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { useAdminMe } from "@/hooks/useAdminAuth";
import {
  type AdminPrivacyRequestItem,
  useAdminPrivacyRequests,
  useAdminSettings,
  useCompleteAdminPrivacyRequest,
  useUpdateAdminSecuritySettings,
} from "@/hooks/useAdminOps";
import { WebApiError } from "@/lib/api/axios";

type SettingsSection = "providers" | "security" | "privacy";

export default function AdminSettingsPage() {
  const { data: me } = useAdminMe();
  const [section, setSection] = useState<SettingsSection>("providers");
  const [privacyStatus, setPrivacyStatus] = useState<
    "all" | "open" | "completed"
  >("all");
  const [completeTarget, setCompleteTarget] =
    useState<AdminPrivacyRequestItem | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const { data: settings, isLoading } = useAdminSettings();
  const updateSecurity = useUpdateAdminSecuritySettings();
  const { data: privacyItems, isLoading: loadingPrivacy } =
    useAdminPrivacyRequests(
      privacyStatus === "all" ? undefined : privacyStatus,
    );
  const completePrivacy = useCompleteAdminPrivacyRequest();

  const [requireWebAuthn, setRequireWebAuthn] = useState(false);
  const [sessionTtlHours, setSessionTtlHours] = useState(12);
  const [stepUpMinutes, setStepUpMinutes] = useState(15);

  useEffect(() => {
    if (!settings?.security) return;
    setRequireWebAuthn(settings.security.requireWebAuthnForAdmins);
    setSessionTtlHours(settings.security.sessionTtlHours);
    setStepUpMinutes(settings.security.stepUpWindowMinutes);
  }, [settings?.security]);

  async function handleSaveSecurity(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    try {
      await updateSecurity.mutateAsync({
        requireWebAuthnForAdmins: requireWebAuthn,
        sessionTtlHours,
        stepUpWindowMinutes: stepUpMinutes,
      });
      setBanner({
        tone: "ok",
        text: "Security policy updated and recorded in audit log.",
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not update security settings.",
      });
    }
  }

  async function handleCompletePrivacy(e: React.FormEvent) {
    e.preventDefault();
    if (!completeTarget) return;
    setBanner(null);
    try {
      await completePrivacy.mutateAsync({
        id: completeTarget.id,
        resolutionNote: resolutionNote.trim() || undefined,
      });
      setCompleteTarget(null);
      setResolutionNote("");
      setBanner({
        tone: "ok",
        text: "Privacy request marked as completed.",
      });
    } catch (err) {
      setCompleteTarget(null);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not complete privacy request.",
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 126:1062 */}
      <div>
        <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
          Settings
        </h1>
        <p className="mt-1 text-[15px] text-[#56625B]">
          Rules, provider connections, security policies, and data privacy
          requests.
        </p>
      </div>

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

      {/* Two-column Settings layout — Figma 126:1065 */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <nav
          aria-label="Settings sections"
          className="flex gap-1.5 overflow-x-auto lg:w-[220px] lg:shrink-0 lg:flex-col"
        >
          {(
            [
              { key: "providers", label: "Providers & storage" },
              { key: "security", label: "Sign-in and security" },
              { key: "privacy", label: "Data and privacy" },
            ] as const
          ).map((item) => {
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`rounded-[10px] px-3.5 py-2.5 text-left text-[14.5px] whitespace-nowrap transition-colors ${
                  active
                    ? "border border-[#E2D7C2] bg-[#FFFBF3] font-semibold text-[#14201A]"
                    : "font-normal text-[#56625B] hover:bg-[#ECE4D3]/50 hover:text-[#14201A]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 flex-1">
          {section === "providers" && (
            <div className="flex flex-col gap-4">
              {isLoading || !settings ? (
                <div className="h-48 animate-pulse rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]" />
              ) : (
                <>
                  <section className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-5">
                    <h2 className="text-[17px] font-semibold text-[#14201A]">
                      Payment gateway
                    </h2>
                    <p className="mt-1 text-[13px] text-[#56625B]">
                      Masked credentials from server environment variables.
                    </p>
                    <div className="mt-4 divide-y divide-[#E2D7C2] text-[14px]">
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Provider</span>
                        <span className="font-semibold uppercase text-[#14201A]">
                          {settings.providers.payment.provider}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Secret key</span>
                        <span className="font-mono text-[#14201A]">
                          {settings.providers.payment.secretMasked ?? "Not set"}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Webhook secret</span>
                        <span className="font-mono text-[#14201A]">
                          {settings.providers.payment.webhookSecretMasked ??
                            "Not set"}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-5">
                    <h2 className="text-[17px] font-semibold text-[#14201A]">
                      SMS provider
                    </h2>
                    <div className="mt-4 divide-y divide-[#E2D7C2] text-[14px]">
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Provider</span>
                        <span className="font-semibold uppercase text-[#14201A]">
                          {settings.providers.sms.provider}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">API key</span>
                        <span className="font-mono text-[#14201A]">
                          {settings.providers.sms.apiKeyMasked ?? "Not set"}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Webhook secret</span>
                        <span className="font-mono text-[#14201A]">
                          {settings.providers.sms.webhookSecretMasked ??
                            "Not set"}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-5">
                    <h2 className="text-[17px] font-semibold text-[#14201A]">
                      Object storage (Cloudflare R2)
                    </h2>
                    <div className="mt-4 divide-y divide-[#E2D7C2] text-[14px]">
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Bucket</span>
                        <span className="font-mono text-[#14201A]">
                          {settings.providers.storage.bucket ?? "Not configured"}
                        </span>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <span className="text-[#56625B]">Access key ID</span>
                        <span className="font-mono text-[#14201A]">
                          {settings.providers.storage.accessKeyMasked ??
                            "Not set"}
                        </span>
                      </div>
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {section === "security" && (
            <section className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] p-5">
              <h2 className="text-[17px] font-semibold text-[#14201A]">
                Sign-in and security policy
              </h2>
              <p className="mt-1 text-[13px] text-[#56625B]">
                Requires recent 2FA verification (step-up) and is logged as a
                sensitive audit event.
              </p>

              <form
                onSubmit={handleSaveSecurity}
                className="mt-5 flex flex-col gap-4"
              >
                <label className="flex items-center justify-between gap-4 rounded-[12px] border border-[#E2D7C2] bg-white px-4 py-3">
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#14201A]">
                      Require hardware security key (WebAuthn)
                    </p>
                    <p className="text-[12.5px] text-[#56625B]">
                      Enforce WebAuthn in addition to TOTP for admin logins
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={requireWebAuthn}
                    onChange={(e) => setRequireWebAuthn(e.target.checked)}
                    className="h-5 w-5 accent-[#1F6B4A]"
                  />
                </label>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="sec-ttl"
                      className="text-[13px] font-semibold text-[#14201A]"
                    >
                      Admin session length (hours)
                    </label>
                    <input
                      id="sec-ttl"
                      type="number"
                      min={1}
                      max={72}
                      value={sessionTtlHours}
                      onChange={(e) =>
                        setSessionTtlHours(Number(e.target.value))
                      }
                      className="min-h-[44px] rounded-[10px] border border-[#D8D0C2] bg-white px-3.5 text-[15px]"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="sec-stepup"
                      className="text-[13px] font-semibold text-[#14201A]"
                    >
                      Step-up verification window (minutes)
                    </label>
                    <input
                      id="sec-stepup"
                      type="number"
                      min={5}
                      max={60}
                      value={stepUpMinutes}
                      onChange={(e) => setStepUpMinutes(Number(e.target.value))}
                      className="min-h-[44px] rounded-[10px] border border-[#D8D0C2] bg-white px-3.5 text-[15px]"
                    />
                  </div>
                </div>

                <PermissionGate
                  role={me?.role}
                  permission="settings.security.manage"
                >
                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      size="medium"
                      loading={updateSecurity.isPending}
                    >
                      Save security policy
                    </Button>
                  </div>
                </PermissionGate>
              </form>
            </section>
          )}

          {section === "privacy" && (
            <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2D7C2] px-5 py-3.5">
                <div>
                  <h2 className="text-[17px] font-semibold text-[#14201A]">
                    Data and privacy requests
                  </h2>
                  <p className="text-[13px] text-[#56625B]">
                    Deletion requests anonymise customer records upon
                    completion.
                  </p>
                </div>

                <div className="flex gap-1 rounded-[10px] bg-[#ECE4D3] p-1 text-[13px]">
                  {(["all", "open", "completed"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPrivacyStatus(s)}
                      className={`rounded-[8px] px-3 py-1 capitalize ${
                        privacyStatus === s
                          ? "bg-[#FFFBF3] font-semibold text-[#14201A]"
                          : "text-[#56625B]"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {loadingPrivacy ? (
                <div className="h-40 animate-pulse bg-[#FFFBF3]" />
              ) : !privacyItems?.length ? (
                <p className="p-6 text-center text-[14px] text-[#56625B]">
                  No privacy requests found.
                </p>
              ) : (
                <div className="divide-y divide-[#E2D7C2]">
                  {privacyItems.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[14px]"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[13px] font-bold uppercase text-[#14201A]">
                            {req.kind} · {req.subjectType}
                          </span>
                          <Badge
                            variant={
                              req.status === "completed" ? "paid" : "overdue"
                            }
                          >
                            {req.status}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-[#56625B]">
                          Subject {req.subjectId.slice(0, 10)}… · Received via{" "}
                          {req.receivedVia} ·{" "}
                          {new Date(req.createdAt).toLocaleDateString("en-GH")}
                        </p>
                      </div>

                      {req.status !== "completed" && (
                        <PermissionGate
                          role={me?.role}
                          permission="privacy_requests.manage"
                        >
                          <Button
                            variant="secondary"
                            size="medium"
                            onClick={() => {
                              setResolutionNote("");
                              setCompleteTarget(req);
                            }}
                          >
                            Complete request
                          </Button>
                        </PermissionGate>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Complete Privacy Request Sheet */}
      <Sheet
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title="Complete privacy request?"
        description={
          completeTarget?.kind === "delete"
            ? "This will permanently anonymise the customer's name and phone number."
            : "Mark this data privacy request as fulfilled."
        }
      >
        <form
          onSubmit={handleCompletePrivacy}
          className="flex flex-col gap-4"
        >
          <input
            type="text"
            placeholder="Resolution note (optional)"
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          />
          <Button
            type="submit"
            variant={completeTarget?.kind === "delete" ? "danger" : "primary"}
            size="large"
            fullWidth
            loading={completePrivacy.isPending}
          >
            Confirm completion
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
