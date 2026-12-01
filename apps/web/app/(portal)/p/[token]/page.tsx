interface PortalPageProps {
  params: Promise<{ token: string }>;
}

export default async function CustomerPortalPage({ params }: PortalPageProps) {
  const { token } = await params;

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-xl font-bold">Customer Portal</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Portal token: <code>{token}</code>
      </p>
    </main>
  );
}
