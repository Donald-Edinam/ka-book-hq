"use client";

import { ROLE_KEYS, ROLES, type AdminRoleKey } from "@ka-book/shared";
import { useState } from "react";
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

export default function AdminTeamPage() {
  const { data: me } = useAdminMe();
  const { data: team, isLoading } = useAdminTeam();
  const createInvite = useCreateAdminInvite();
  const resendInvite = useResendAdminInvite();
  const changeRole = useChangeAdminRole();
  const disableUser = useDisableAdminUser();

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="type-overline text-ink-brand">ADMIN TEAM & RBAC</p>
          <h1 className="type-h1 mt-1 text-ink">Team & Roles</h1>
        </div>

        <PermissionGate role={me?.role} permission="team.manage">
          <Button
            variant="primary"
            size="medium"
            onClick={() => setInviteOpen(true)}
          >
            <Icon name="plus" size={18} />
            <span>Invite teammate</span>
          </Button>
        </PermissionGate>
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

      {/* Active Admin Members */}
      <section className="overflow-hidden rounded-[20px] border border-line bg-surface">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="type-h3 text-ink">Team members</h2>
        </div>

        {isLoading ? (
          <div className="h-40 animate-pulse bg-surface" />
        ) : !team?.users.length ? (
          <p className="p-6 text-[14px] text-ink-secondary">No team members.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-line bg-canvas/60 text-[12px] font-bold uppercase tracking-[0.04em] text-ink-secondary">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">2FA</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {team.users.map((user) => (
                  <tr key={user.id} className="hover:bg-canvas/40">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-ink">{user.name}</p>
                      <p className="text-[12px] text-ink-secondary">
                        {user.email}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant="current">
                        {ROLES[user.roleKey]?.name ?? user.roleKey}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-[13px] text-ink-secondary">
                      {user.mfaFactors.length > 0 ? "Enrolled" : "Pending"}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge
                        variant={
                          user.status === "ACTIVE" ? "paid" : "paused"
                        }
                      >
                        {user.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <PermissionGate role={me?.role} permission="team.manage">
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
                          {user.status === "ACTIVE" && (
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pending Invites */}
      {team && team.pendingInvites.length > 0 && (
        <section className="overflow-hidden rounded-[20px] border border-line bg-surface">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="type-h3 text-ink">Pending invites</h2>
          </div>
          <div className="divide-y divide-line">
            {team.pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div>
                  <p className="font-bold text-ink">{inv.email}</p>
                  <p className="text-[12px] text-ink-secondary">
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
        title="Invite teammate"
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
