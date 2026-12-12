import { Suspense, type ReactNode } from "react";
import { OwnerShell } from "@/components/OwnerShell";

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <OwnerShell>{children}</OwnerShell>
    </Suspense>
  );
}
