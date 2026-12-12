import { Suspense } from "react";
import { LedgerEntryFlow } from "@/components/LedgerEntryFlow";

export default function GotPaidPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-10 text-center text-[14px] text-ink-secondary">
          Loading...
        </div>
      }
    >
      <LedgerEntryFlow mode="PAYMENT_CASH" />
    </Suspense>
  );
}
