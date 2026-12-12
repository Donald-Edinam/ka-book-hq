import { Suspense } from "react";
import type { PortalOverviewResponse } from "@/hooks/usePortal";
import { getApiBaseUrl } from "@/lib/api/axios";
import { PortalClient } from "./PortalClient";

interface PortalPageProps {
  params: Promise<{ token: string }>;
}

async function fetchInitialPortalData(
  token: string,
): Promise<PortalOverviewResponse | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/portal/${token}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PortalOverviewResponse;
  } catch {
    return null;
  }
}

async function PortalContent({ params }: PortalPageProps) {
  const { token } = await params;
  const initialData = await fetchInitialPortalData(token);
  return <PortalClient token={token} initialData={initialData} />;
}

export default function CustomerPortalPage({ params }: PortalPageProps) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6">
          <div className="h-14 animate-pulse rounded-[var(--radius-md)] bg-surface" />
          <div className="h-44 animate-pulse rounded-[22px] bg-brand-strong/80" />
          <div className="h-56 animate-pulse rounded-[var(--radius-lg)] bg-surface" />
        </main>
      }
    >
      <PortalContent params={params} />
    </Suspense>
  );
}
