import { Suspense } from "react";

interface PortalPageProps {
  params: Promise<{ token: string }>;
}

async function PortalContent({ params }: PortalPageProps) {
  const { token } = await params;

  return (
    <p className="mt-2 text-sm text-ink-secondary">
      Portal link ready (<code>{token.slice(0, 6)}…</code>)
    </p>
  );
}

export default function CustomerPortalPage({ params }: PortalPageProps) {
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="type-h1 text-ink">Customer Portal</h1>
      <Suspense
        fallback={
          <p className="mt-2 text-sm text-ink-secondary">Loading your book…</p>
        }
      >
        <PortalContent params={params} />
      </Suspense>
    </main>
  );
}
