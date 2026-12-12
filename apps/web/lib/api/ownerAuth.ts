import type { Language, MomoNetwork } from "@ka-book/shared";
import { apiFetch } from "./client";

export interface OtpRequestResponse {
  sent: boolean;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

export interface VerifyOtpResponse {
  isNewOwner: boolean;
  needsPinSetup: boolean;
  owner: {
    id: string;
    phone: string;
    shopId: string;
  };
  shop: {
    id: string;
    name: string;
    language: Language;
    voiceGuide: boolean;
  };
}

export interface OwnerMeResponse {
  owner: {
    id: string;
    phone: string;
    shopId: string;
    hasPin: boolean;
    pinUnlocked: boolean;
  };
  shop: {
    id: string;
    name: string;
    area: string | null;
    kind: string | null;
    momoNumber: string | null;
    momoNetwork: MomoNetwork | null;
    language: Language;
    voiceGuide: boolean;
    creditTermsDays: number;
  };
}

export interface MomoNameCheckResponse {
  accountName: string;
  verified: boolean;
  provider?: string;
}

export function requestOtp(phone: string) {
  return apiFetch<OtpRequestResponse>("/auth/otp", {
    method: "POST",
    body: { phone },
  });
}

export function requestOtpCall(phone: string) {
  return apiFetch<OtpRequestResponse>("/auth/otp/call", {
    method: "POST",
    body: { phone },
  });
}

export function verifyOtp(phone: string, code: string) {
  return apiFetch<VerifyOtpResponse>("/auth/verify", {
    method: "POST",
    body: { phone, code },
  });
}

export function setInitialPin(pin: string) {
  return apiFetch<{ pinSet: boolean }>("/auth/pin", {
    method: "POST",
    body: { pin },
  });
}

export function unlockWithPin(pin: string) {
  return apiFetch<{ unlocked: boolean }>("/auth/pin/unlock", {
    method: "POST",
    body: { pin },
  });
}

export function resetPinWithOtp(phone: string, code: string, newPin: string) {
  return apiFetch<{ pinReset: boolean }>("/auth/pin/reset", {
    method: "POST",
    body: { phone, code, newPin },
  });
}

export function fetchOwnerMe() {
  return apiFetch<OwnerMeResponse>("/auth/me");
}

export function updateShop(payload: {
  name?: string;
  area?: string | null;
  kind?: string | null;
  language?: Language;
  voiceGuide?: boolean;
  creditTermsDays?: number;
}) {
  return apiFetch<{ shop: OwnerMeResponse["shop"] }>("/shop", {
    method: "PATCH",
    body: payload,
  });
}

export function checkMomoName(momoNumber: string, momoNetwork: MomoNetwork) {
  return apiFetch<MomoNameCheckResponse>("/shop/momo/name-check", {
    method: "POST",
    body: { momoNumber, momoNetwork },
  });
}

export function saveMomo(momoNumber: string, momoNetwork: MomoNetwork) {
  return apiFetch<{ shop: OwnerMeResponse["shop"] }>("/shop/momo", {
    method: "PUT",
    body: { momoNumber, momoNetwork },
  });
}

export function createCustomer(payload: {
  name: string;
  phone: string;
  openingBalancePesewas?: number;
}) {
  return apiFetch<{
    customer: { id: string; name: string; phone: string };
  }>("/customers", {
    method: "POST",
    body: payload,
  });
}
