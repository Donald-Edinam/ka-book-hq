import Link from "next/link";

export default function AdminHomePage() {
  return (
    <div className="flex flex-col gap-4">
      <p className="type-overline text-ink-brand">ADMIN OVERVIEW</p>
      <h1 className="type-h1 text-ink">Welcome to Ka Book Ops</h1>
      <p className="text-[15px] text-ink-secondary">
        Use the sidebar to manage your Admin team & roles or inspect the
        compliance audit log. Overview metrics and Shop/Customer operations are
        coming next in M51.
      </p>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link
          href="/admin/team"
          className="inline-flex h-11 items-center justify-center rounded-[var(--radius-md)] bg-brand px-5 text-[14px] font-bold text-on-brand"
        >
          Manage Team & Roles
        </Link>
        <Link
          href="/admin/audit"
          className="inline-flex h-11 items-center justify-center rounded-[var(--radius-md)] border border-line bg-surface px-5 text-[14px] font-bold text-ink"
        >
          View Audit Log
        </Link>
      </div>
    </div>
  );
}
