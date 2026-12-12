"use client";

import { ROLE_KEYS, ROLES, type AdminRoleKey } from "@ka-book/shared";
import { useMemo, useState } from "react";
import { PermissionGate } from "@/components/admin/PermissionGate";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { useAdminMe } from "@/hooks/useAdminAuth";
import {
  useAdminTeam,
  useChangeAdminRole,
  useCreateAdminInvite,
  useDisableAdminUser,
  useResendAdminInvite,
  type AdminTeamMember,
} from "@/hooks/useAdminTeam";
import { WebApiError } from "@/lib/api/axios";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "KA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminTeamPage() {
  const { data: me } = useAdminMe();
  const { data: team, isLoading } = useAdminTeam();
  const createInvite = useCreateAdminInvite();
  const resendInvite = useResendAdminInvite();
  const changeRole = useChangeAdminRole();
  const disableUser = useDisableAdminUser();

  const [search, setSearch] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AdminRoleKey>("support");

  const [roleTarget, setRoleTarget] = useState<AdminTeamMember | null>(null);
  const [nextRole, setNextRole] = useState<AdminRoleKey>("support");
  const [roleReason, setRoleReason] = useState("");

  const [disableTarget, setDisableTarget] = useState<AdminTeamMember | null>(
    null,
  );
  const [disableReason, setDisableReason] = useState("");

  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const filteredUsers = useMemo(() => {
    const list = team?.users ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (ROLES[u.roleKey]?.name ?? u.roleKey).toLowerCase().includes(q),
    );
  }, [team?.users, search]);

  const firstPendingInvite = team?.pendingInvites?.[0];

  async function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createInvite.mutateAsync({
        email: inviteEmail.trim(),
        roleKey: inviteRole,
      });
      setInviteOpen(false);
      setInviteEmail("");
      setBanner({
        tone: "ok",
        text: `Invite sent to ${inviteEmail.trim()}.`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError ? err.message : "Could not send invite.",
      });
    }
  }

  async function handleRoleChangeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!roleTarget || !roleReason.trim()) return;
    try {
      await changeRole.mutateAsync({
        userId: roleTarget.id,
        roleKey: nextRole,
        reason: roleReason.trim(),
      });
      setRoleTarget(null);
      setRoleReason("");
      setBanner({
        tone: "ok",
        text: `Updated ${roleTarget.name}’s role to ${ROLES[nextRole].name}.`,
      });
    } catch (err) {
      setRoleTarget(null);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError ? err.message : "Could not change role.",
      });
    }
  }

  async function handleDisableSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!disableTarget) return;
    try {
      await disableUser.mutateAsync({
        userId: disableTarget.id,
        reason: disableReason.trim() || undefined,
      });
      setDisableTarget(null);
      setDisableReason("");
      setBanner({
        tone: "ok",
        text: `${disableTarget.name} has been disabled.`,
      });
    } catch (err) {
      setDisableTarget(null);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError ? err.message : "Could not disable user.",
      });
    }
  }

  const totalStaff =
    (team?.users?.length ?? 0) + (team?.pendingInvites?.length ?? 0);

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 97:433 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            Team and roles
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            {totalStaff} staff · Everyone must use two-step check to sign in
          </p>
        </div>

        <PermissionGate role={me?.role} permission="team.manage">
          <Button
            variant="primary"
            size="medium"
            onClick={() => setInviteOpen(true)}
          >
            <Icon name="plus" size={18} />
            <span>Invite staff</span>
          </Button>
        </PermissionGate>
      </div>

      {/* Pending invite alert banner — Figma 97:1033 */}
      {firstPendingInvite && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#FEF5E4] px-4 py-3 text-[14.5px] text-[#14201A]">
          <div className="flex items-center gap-3">
            <Icon name="clock" size={18} className="shrink-0 text-[#8A6D2F]" />
            <span>
              <strong>{firstPendingInvite.email}</strong> has not completed
              setup yet. They cannot sign in until they accept their invite and
              enroll two-step check.
            </span>
          </div>
          <PermissionGate role={me?.role} permission="team.manage">
            <button
              type="button"
              disabled={resendInvite.isPending}
              onClick={async () => {
                await resendInvite.mutateAsync(firstPendingInvite.id);
                setBanner({
                  tone: "ok",
                  text: `Resent invite to ${firstPendingInvite.email}.`,
                });
              }}
              className="text-[14px] font-bold text-[#1F6B4A] hover:underline disabled:opacity-50"
            >
              Send invite again
            </button>
          </PermissionGate>
        </div>
      )}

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

      {/* People head + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <h2 className="text-[18px] font-semibold tracking-[-0.005em] text-[#14201A]">
          People
        </h2>
        <div className="flex items-center gap-2 rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3 py-2">
          <Icon name="search" size={16} className="text-[#A39C8C]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a person"
            className="w-44 bg-transparent text-[13px] font-medium text-[#14201A] placeholder:text-[#A39C8C] focus:outline-none sm:w-56"
          />
        </div>
      </div>

      {/* People Table — Figma 97:1052 */}
      <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
        {isLoading ? (
          <div className="h-44 animate-pulse bg-[#FFFBF3]" />
        ) : filteredUsers.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-[#56625B]">
            No team members match your search.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="bg-[#ECE4D3] text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                <tr>
                  <th className="px-5 py-2.5">Person</th>
                  <th className="px-5 py-2.5">Role</th>
                  <th className="px-5 py-2.5">Two-step check</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D7C2]">
                {filteredUsers.map((user) => {
                  const isMe = user.id === me?.id;
                  return (
                    <tr
                      key={user.id}
                      className="transition-colors hover:bg-[#FAF3E6]"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold ${
                              isMe
                                ? "bg-[#FEF5E4] text-[#7A4F0E]"
                                : "bg-[#EAF3EE] text-[#1F6B4A]"
                            }`}
                          >
                            {getInitials(user.name)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#14201A]">
                                {user.name}
                              </span>
                              {isMe && (
                                <span className="rounded-full bg-[#ECE4D3] px-2 py-0.5 text-[11px] font-semibold text-[#56625B]">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="text-[12.5px] font-medium text-[#56625B]">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant="current">
                          {ROLES[user.roleKey]?.name ?? user.roleKey}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-[13px] font-medium text-[#56625B]">
                        {(user.mfaFactors?.length ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-[#1F6B4A]">
                            <Icon name="check" size={14} />
                            <span>Enrolled</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[#7A4F0E]">
                            <Icon name="clock" size={14} />
                            <span>Pending</span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant={
                            user.status === "ACTIVE" ? "paid" : "paused"
                          }
                        >
                          {user.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <PermissionGate
                          role={me?.role}
                          permission="team.manage"
                        >
                          <div className="inline-flex items-center gap-2">
                            <Button
                              variant="secondary"
                              size="medium"
                              onClick={() => {
                                setRoleTarget(user);
                                setNextRole(user.roleKey);
                                setRoleReason("");
                              }}
                            >
                              Role
                            </Button>
                            {user.status === "ACTIVE" && !isMe && (
                              <Button
                                variant="ghost"
                                size="medium"
                                onClick={() => {
                                  setDisableTarget(user);
                                  setDisableReason("");
                                }}
                              >
                                Disable
                              </Button>
                            )}
                          </div>
                        </PermissionGate>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pending Invites */}
      {team && team.pendingInvites.length > 0 && (
        <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
          <div className="bg-[#ECE4D3] px-5 py-2.5">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
              Pending invites ({team.pendingInvites.length})
            </h2>
          </div>
          <div className="divide-y divide-[#E2D7C2]">
            {team.pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div>
                  <p className="font-semibold text-[#14201A]">{inv.email}</p>
                  <p className="text-[12.5px] text-[#56625B]">
                    Role: {ROLES[inv.roleKey]?.name ?? inv.roleKey}
                  </p>
                </div>
                <PermissionGate role={me?.role} permission="team.manage">
                  <Button
                    variant="secondary"
                    size="medium"
                    loading={resendInvite.isPending}
                    onClick={async () => {
                      await resendInvite.mutateAsync(inv.id);
                      setBanner({
                        tone: "ok",
                        text: `Resent invite to ${inv.email}.`,
                      });
                    }}
                  >
                    Resend invite
                  </Button>
                </PermissionGate>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Invite Sheet */}
      <Sheet
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite staff"
      >
        <form onSubmit={handleInviteSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-email" className="text-[14px] font-semibold">
              Work email *
            </label>
            <input
              id="inv-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@kabook.app"
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-role" className="text-[14px] font-semibold">
              Role *
            </label>
            <select
              id="inv-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as AdminRoleKey)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            >
              {ROLE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {ROLES[key].name} — {ROLES[key].description}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="submit"
            variant="primary"
            size="large"
            fullWidth
            loading={createInvite.isPending}
          >
            Send invite
          </Button>
        </form>
      </Sheet>

      {/* Change Role Sheet */}
      <Sheet
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title={`Change role for ${roleTarget?.name ?? ""}`}
      >
        <form
          onSubmit={handleRoleChangeSubmit}
          className="flex flex-col gap-4"
        >
          <select
            value={nextRole}
            onChange={(e) => setNextRole(e.target.value as AdminRoleKey)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          >
            {ROLE_KEYS.map((key) => (
              <option key={key} value={key}>
                {ROLES[key].name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Reason for role change *"
            value={roleReason}
            onChange={(e) => setRoleReason(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          />
          <Button
            type="submit"
            variant="primary"
            size="large"
            fullWidth
            loading={changeRole.isPending}
          >
            Save role change
          </Button>
        </form>
      </Sheet>

      {/* Disable Admin Sheet */}
      <Sheet
        open={Boolean(disableTarget)}
        onClose={() => setDisableTarget(null)}
        title={`Disable ${disableTarget?.name ?? ""}?`}
        description="Immediately revokes their active admin sessions."
      >
        <form onSubmit={handleDisableSubmit} className="flex flex-col gap-4">
          <input
            type="text"
            placeholder="Reason (optional)"
            value={disableReason}
            onChange={(e) => setDisableReason(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
          />
          <Button
            type="submit"
            variant="danger"
            size="large"
            fullWidth
            loading={disableUser.isPending}
          >
            Confirm disable
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
