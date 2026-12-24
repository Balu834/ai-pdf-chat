"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Users, UserPlus, CheckCircle2, Trash2, X,
  Link2, Crown, Shield, AlertCircle, Plus, Clock, ChevronDown, ChevronUp,
  FileText, Share2,
} from "lucide-react";
import { TEAM_SEATS } from "@/lib/team-seats";

interface Workspace {
  id: string;
  name: string;
  owner_id: string;
  created_at: string;
  role: "owner" | "admin" | "member";
  joinedAt: string;
  /** The owner's Team plan covers this workspace, so everyone in it has Pro. */
  teamActive?: boolean;
}

interface Member {
  id: string;
  user_id: string;
  email: string;
  role: "owner" | "admin" | "member";
  joined_at: string;
}

interface Invite {
  id: string;
  email: string | null;
  role: "member" | "admin";
  token: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  url?: string;
}

interface AuditEntry {
  id: string;
  action: string;
  actor_id: string | null;
  actor_email: string | null;
  target_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

/** A PDF shared with the workspace. */
interface SharedDoc {
  id: string;
  file_name: string;
  file_url: string;
  created_at: string;
  user_id: string;
  mine: boolean;
}

interface WorkspaceTabProps {
  userId: string;
  /** Starts the Team plan payment. */
  onUpgrade?: () => void;
  /** The signed-in user's own PDFs, to pick one to share. */
  docs?: { id: string; file_name: string }[];
  /** Opens a PDF in the reading screen. */
  onOpenDoc?: (fileUrl: string) => void;
}

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://intellixy.com";

function RolePill({ role }: { role: string }) {
  const icon =
    role === "owner" ? <Crown size={10} /> :
    role === "admin" ? <Shield size={10} /> : null;
  return (
    <span className={`ix-ws-role-pill ${role}`}>
      {icon}{role}
    </span>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86400000);
  if (d < 1) return "Today";
  if (d === 1) return "Yesterday";
  if (d < 30) return `${d}d ago`;
  return `${Math.floor(d / 30)}mo ago`;
}

function auditLabel(entry: AuditEntry): string {
  const actor = entry.actor_email ? entry.actor_email.split("@")[0] : "Someone";
  switch (entry.action) {
    case "workspace_created": return `${actor} created the workspace`;
    case "workspace_rename":  return `${actor} renamed the workspace to "${entry.meta.name}"`;
    case "invite_sent":       return entry.meta.email ? `${actor} invited ${entry.meta.email}` : `${actor} created an invite link`;
    case "invite_revoked":    return `${actor} revoked an invite`;
    case "invite_accepted":   return `${actor} joined the workspace`;
    case "member_join":       return `${actor} joined the workspace`;
    case "role_change":       return `${actor} changed a member's role to ${entry.meta.role}`;
    case "member_remove":     return `${actor} removed a member`;
    case "document_shared":   return `${actor} shared "${entry.meta.name}"`;
    case "document_unshared": return `${actor} stopped sharing "${entry.meta.name}"`;
    default:                  return `${actor} performed: ${entry.action}`;
  }
}

function daysUntil(iso: string) {
  const diff = new Date(iso).getTime() - Date.now();
  const d = Math.ceil(diff / 86400000);
  if (d <= 0) return "Expired";
  if (d === 1) return "Expires tomorrow";
  return `Expires in ${d}d`;
}

export default function WorkspaceTab({ userId, onUpgrade, docs = [], onOpenDoc }: WorkspaceTabProps) {
  const [workspaces,  setWorkspaces]  = useState<Workspace[] | null>(null);
  const [members,     setMembers]     = useState<Member[]>([]);
  const [invites,     setInvites]     = useState<Invite[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [creating,    setCreating]    = useState(false);
  const [wsName,      setWsName]      = useState("");
  const [createErr,   setCreateErr]   = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole,  setInviteRole]  = useState<"member" | "admin">("member");
  const [sending,     setSending]     = useState(false);
  const [sendErr,     setSendErr]     = useState<string | null>(null);
  const [sendOk,      setSendOk]      = useState<string | null>(null);
  const [copied,      setCopied]      = useState(false);
  const [removing,    setRemoving]    = useState<string | null>(null);
  const [revoking,    setRevoking]    = useState<string | null>(null);
  const [auditLog,    setAuditLog]    = useState<AuditEntry[]>([]);
  const [auditLoad,   setAuditLoad]   = useState(false);
  const [showAudit,   setShowAudit]   = useState(false);
  const [sharedDocs,  setSharedDocs]  = useState<SharedDoc[]>([]);
  const [shareId,     setShareId]     = useState("");
  const [sharing,     setSharing]     = useState(false);
  const [shareErr,    setShareErr]    = useState<string | null>(null);
  const [unsharing,   setUnsharing]   = useState<string | null>(null);

  const ws        = workspaces?.[0] ?? null;
  const myRole    = ws?.role ?? "member";
  const canManage = myRole === "owner" || myRole === "admin";
  const isFull    = members.length >= TEAM_SEATS;
  const shareable = docs.filter(d => !sharedDocs.some(s => s.id === d.id));

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await fetch("/api/workspaces", { credentials: "include" });
      const data = await res.json();
      setWorkspaces(Array.isArray(data) ? data : []);
    } catch {
      setWorkspaces([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetails = useCallback(async (wsId: string, isManager: boolean) => {
    const [mRes, iRes, dRes] = await Promise.all([
      fetch(`/api/workspaces/${wsId}/members`, { credentials: "include" }),
      isManager
        ? fetch(`/api/workspaces/${wsId}/invite`, { credentials: "include" })
        : Promise.resolve(null),
      fetch(`/api/workspaces/${wsId}/documents`, { credentials: "include" }),
    ]);
    const dData = await dRes.json();
    setSharedDocs(Array.isArray(dData) ? dData : []);
    const mData = await mRes.json();
    setMembers(Array.isArray(mData) ? mData : []);
    if (iRes) {
      const iData = await iRes.json();
      setInvites(Array.isArray(iData) ? iData.filter((i: Invite) => !i.accepted_at) : []);
    }
  }, []);

  useEffect(() => { loadWorkspaces(); }, [loadWorkspaces]);

  useEffect(() => {
    if (!ws) return;
    loadDetails(ws.id, canManage);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws?.id, canManage]);

  async function handleCreate() {
    if (!wsName.trim()) { setCreateErr("Please enter a workspace name."); return; }
    setCreating(true); setCreateErr(null);
    try {
      const res  = await fetch("/api/workspaces", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: wsName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setCreateErr(data.error || "Failed to create workspace"); return; }
      setWorkspaces([data]);
    } catch {
      setCreateErr("Network error — please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSendInvite() {
    if (!ws) return;
    setSending(true); setSendErr(null); setSendOk(null);
    try {
      const res  = await fetch(`/api/workspaces/${ws.id}/invite`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim() || null, role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) { setSendErr(data.error || "Failed to create invite"); return; }
      setInvites(prev => [data, ...prev]);
      const url = data.url || `${APP_URL}/invite/${data.token}`;
      navigator.clipboard.writeText(url).catch(() => {});
      const to = inviteEmail.trim();
      setSendOk(
        !to ? "Invite link copied!"
          : data.emailSent ? `Invite emailed to ${to}. The link is copied too.`
          : `Invite link copied. Send it to ${to}.`
      );
      setInviteEmail("");
      setTimeout(() => setSendOk(null), 3500);
    } catch {
      setSendErr("Network error — please try again.");
    } finally {
      setSending(false);
    }
  }

  async function handleCopyLink() {
    if (!ws) return;
    try {
      const res  = await fetch(`/api/workspaces/${ws.id}/invite`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) { setSendErr(data.error || "Failed to create invite"); return; }
      setInvites(prev => [data, ...prev]);
      const url = data.url || `${APP_URL}/invite/${data.token}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  }

  async function handleRemoveMember(memberId: string) {
    if (!ws || !confirm("Remove this member from the workspace?")) return;
    setRemoving(memberId);
    try {
      const res = await fetch(
        `/api/workspaces/${ws.id}/members?memberId=${memberId}`,
        { method: "DELETE", credentials: "include" },
      );
      if (res.ok) setMembers(prev => prev.filter(m => m.id !== memberId));
    } catch {}
    finally { setRemoving(null); }
  }

  async function handleRevokeInvite(inviteId: string) {
    if (!ws) return;
    setRevoking(inviteId);
    try {
      const res = await fetch(
        `/api/workspaces/${ws.id}/invite?inviteId=${inviteId}`,
        { method: "DELETE", credentials: "include" },
      );
      if (res.ok) setInvites(prev => prev.filter(i => i.id !== inviteId));
    } catch {}
    finally { setRevoking(null); }
  }

  async function handleShareDoc() {
    if (!ws || !shareId) return;
    setSharing(true); setShareErr(null);
    try {
      const res  = await fetch(`/api/workspaces/${ws.id}/documents`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: shareId }),
      });
      const data = await res.json();
      if (!res.ok) { setShareErr(data.error || "Could not share this PDF."); return; }
      setSharedDocs(prev => [data, ...prev.filter(d => d.id !== data.id)]);
      setShareId("");
    } catch {
      setShareErr("Network error. Please try again.");
    } finally {
      setSharing(false);
    }
  }

  async function handleUnshareDoc(docId: string) {
    if (!ws || !confirm("Stop sharing this PDF with the workspace?")) return;
    setUnsharing(docId); setShareErr(null);
    try {
      const res = await fetch(
        `/api/workspaces/${ws.id}/documents?documentId=${docId}`,
        { method: "DELETE", credentials: "include" },
      );
      if (res.ok) setSharedDocs(prev => prev.filter(d => d.id !== docId));
      else setShareErr((await res.json().catch(() => ({}))).error || "Could not stop sharing.");
    } catch {
      setShareErr("Network error. Please try again.");
    } finally {
      setUnsharing(null);
    }
  }

  async function handleToggleAudit() {
    if (!ws) return;
    setShowAudit(prev => !prev);
    if (!showAudit && auditLog.length === 0) {
      setAuditLoad(true);
      try {
        const res = await fetch(`/api/workspaces/${ws.id}/audit`, { credentials: "include" });
        const data = await res.json();
        setAuditLog(Array.isArray(data) ? data : []);
      } catch {}
      finally { setAuditLoad(false); }
    }
  }

  /* ── Loading ──────────────────────────────────────────────────────────── */
  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "60px 0" }}>
        <div style={{
          width: 24, height: 24,
          border: "3px solid var(--border)", borderTopColor: "var(--purple)",
          borderRadius: "50%", animation: "ix-spin .7s linear infinite",
        }} />
      </div>
    );
  }

  /* ── Render ───────────────────────────────────────────────────────────── */
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      {/* Section header */}
      <div className="ix-doc-section-head">
        <div className="ix-section-title"><Users size={16} /> Team Workspace</div>
      </div>

      {/* What the Team plan does for this workspace */}
      <div className="ix-ws-notice">
        <AlertCircle size={15} style={{ color: "var(--orange)", flexShrink: 0, marginTop: 1 }} />
        <div>
          <p>
            {ws?.teamActive ? (
              <><strong>Team plan is on.</strong> Everyone in this workspace has unlimited PDFs and questions, and can share PDFs with the team.</>
            ) : ws ? (
              <><strong>This workspace is not on the Team plan yet.</strong> When {myRole === "owner" ? "you upgrade" : "the owner upgrades"} to Team, everyone here gets unlimited PDFs and questions, and can share PDFs with the team.</>
            ) : (
              <><strong>Team plan.</strong> One plan covers up to {TEAM_SEATS} people: you and everyone you invite get unlimited PDFs and questions.</>
            )}
            {" "}A workspace holds up to {TEAM_SEATS} people.
          </p>
          {ws && !ws.teamActive && myRole === "owner" && onUpgrade && (
            <button className="ix-ws-invite-btn" onClick={onUpgrade} style={{ marginTop: 10 }}>
              <Users size={13} /> Upgrade to Team
            </button>
          )}
        </div>
      </div>

      {/* ── No workspace yet ── */}
      {!ws ? (
        <div className="ix-card">
          <div className="ix-ws-empty">
            <div className="ix-ws-empty-icon">
              <Users size={32} style={{ color: "var(--purple)" }} />
            </div>
            <div>
              <p style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700, color: "var(--text)" }}>
                Create your team workspace
              </p>
              <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6, maxWidth: 320 }}>
                Invite up to {TEAM_SEATS - 1} people and manage who is in. On the Team plan, everyone in the workspace gets unlimited PDFs and questions.
              </p>
            </div>
            <div className="ix-ws-create-form">
              <div className="ix-ws-field">
                <label className="ix-ws-label">Workspace name</label>
                <input
                  className="ix-ws-name-input"
                  value={wsName}
                  onChange={e => setWsName(e.target.value)}
                  placeholder="e.g. Legal Team, Acme Corp"
                  onKeyDown={e => e.key === "Enter" && handleCreate()}
                />
              </div>
              {createErr && (
                <p style={{ fontSize: 12, color: "var(--red)", margin: 0 }}>{createErr}</p>
              )}
              <button
                className="ix-ws-invite-btn"
                onClick={handleCreate}
                disabled={creating}
                style={{ alignSelf: "flex-start" }}
              >
                <Plus size={13} />
                {creating ? "Creating…" : "Create workspace"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* ── Workspace header ── */}
          <div className="ix-ws-header">
            <div className="ix-ws-header-icon"><Users size={22} /></div>
            <div style={{ flex: 1 }}>
              <div className="ix-ws-name">{ws.name}</div>
              <div className="ix-ws-meta">
                {members.length} of {TEAM_SEATS} people · Created {timeAgo(ws.created_at)}
              </div>
            </div>
            <RolePill role={myRole} />
          </div>

          {/* ── Members list ── */}
          <div className="ix-ws-members">
            <div className="ix-ws-members-head">
              <span className="ix-section-title" style={{ fontSize: 13 }}>
                <Users size={14} /> Members
              </span>
              <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                {members.length} of {TEAM_SEATS}
              </span>
            </div>

            {members.length === 0 ? (
              <div style={{ padding: "28px 18px", textAlign: "center", color: "var(--text-tertiary)", fontSize: 13 }}>
                No members yet. Invite your first colleague below.
              </div>
            ) : (
              members.map(m => {
                const initial  = m.email?.[0]?.toUpperCase() ?? "?";
                const isSelf   = m.user_id === userId;
                const canRemove =
                  (canManage && m.role !== "owner") ||
                  (isSelf   && m.role !== "owner");

                return (
                  <div key={m.id} className="ix-ws-member-row">
                    <div className="ix-ws-member-av">{initial}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ix-ws-member-email">
                        {m.email}
                        {isSelf && (
                          <span style={{ fontSize: 11, color: "var(--text-tertiary)", marginLeft: 6 }}>
                            (you)
                          </span>
                        )}
                      </div>
                      <div className="ix-ws-member-joined">Joined {timeAgo(m.joined_at)}</div>
                    </div>
                    <RolePill role={m.role} />
                    {canRemove && (
                      <button
                        className="ix-ws-remove-btn"
                        onClick={() => handleRemoveMember(m.id)}
                        disabled={removing === m.id}
                        title={isSelf ? "Leave workspace" : "Remove member"}
                      >
                        {removing === m.id ? "…" : <Trash2 size={13} />}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* ── Shared PDFs (Team plan) ── */}
          {ws.teamActive && (
            <div className="ix-ws-members">
              <div className="ix-ws-members-head">
                <span className="ix-section-title" style={{ fontSize: 13 }}>
                  <FileText size={14} /> Shared PDFs
                </span>
                <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                  {sharedDocs.length}
                </span>
              </div>

              {sharedDocs.length === 0 ? (
                <div style={{ padding: "22px 18px", textAlign: "center", color: "var(--text-tertiary)", fontSize: 13, lineHeight: 1.6 }}>
                  No shared PDFs yet. Share one and everyone in this workspace can read it and ask questions.
                  {docs.length === 0 && " Upload a PDF in Documents first."}
                </div>
              ) : (
                sharedDocs.map(d => {
                  const sharer = d.mine
                    ? "you"
                    : members.find(m => m.user_id === d.user_id)?.email?.split("@")[0] ?? "a teammate";
                  return (
                    <div key={d.id} className="ix-ws-member-row">
                      <div className="ix-ws-member-av"><FileText size={14} /></div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="ix-ws-member-email ix-ws-doc-name" title={d.file_name}>
                          {d.file_name.replace(/\.pdf$/i, "")}
                        </div>
                        <div className="ix-ws-member-joined">Shared by {sharer}</div>
                      </div>
                      <button className="ix-ws-copy-btn" onClick={() => onOpenDoc?.(d.file_url)}>
                        Open
                      </button>
                      {(d.mine || canManage) && (
                        <button
                          className="ix-ws-remove-btn"
                          onClick={() => handleUnshareDoc(d.id)}
                          disabled={unsharing === d.id}
                          title="Stop sharing"
                        >
                          {unsharing === d.id ? "…" : <X size={13} />}
                        </button>
                      )}
                    </div>
                  );
                })
              )}

              {shareable.length > 0 && (
                <div className="ix-ws-share-row">
                  <select
                    className="ix-ws-role-select"
                    value={shareId}
                    onChange={e => setShareId(e.target.value)}
                    aria-label="Choose one of your PDFs to share"
                  >
                    <option value="">Choose one of your PDFs</option>
                    {shareable.map(d => (
                      <option key={d.id} value={d.id}>{d.file_name.replace(/\.pdf$/i, "")}</option>
                    ))}
                  </select>
                  <button
                    className="ix-ws-invite-btn"
                    onClick={handleShareDoc}
                    disabled={!shareId || sharing}
                  >
                    <Share2 size={13} />
                    {sharing ? "Sharing…" : "Share with team"}
                  </button>
                </div>
              )}
              {shareErr && (
                <p style={{ fontSize: 12, color: "var(--red)", margin: 0, padding: "0 18px 12px" }}>{shareErr}</p>
              )}
            </div>
          )}

          {/* ── Invite section (owners & admins only) ── */}
          {canManage && (
            <div className="ix-ws-invite-section">
              <div className="ix-section-title" style={{ fontSize: 13, marginBottom: 4 }}>
                <UserPlus size={14} /> Invite member
              </div>

              {isFull && (
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0 }}>
                  This workspace is full ({TEAM_SEATS} of {TEAM_SEATS} people). Remove someone to invite another.
                </p>
              )}
              <div className="ix-ws-invite-row" style={isFull ? { display: "none" } : undefined}>
                <input
                  className="ix-ws-email-input"
                  type="email"
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  placeholder="colleague@company.com (optional)"
                  onKeyDown={e => e.key === "Enter" && handleSendInvite()}
                />
                <select
                  className="ix-ws-role-select"
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value as "member" | "admin")}
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  className="ix-ws-invite-btn"
                  onClick={handleSendInvite}
                  disabled={sending}
                >
                  <UserPlus size={13} />
                  {sending ? "Sending…" : "Send invite"}
                </button>
                <button
                  className={`ix-ws-copy-btn${copied ? " copied" : ""}`}
                  onClick={handleCopyLink}
                >
                  {copied
                    ? <><CheckCircle2 size={13} /> Copied!</>
                    : <><Link2 size={13} /> Copy link</>
                  }
                </button>
              </div>

              {sendErr && (
                <p style={{ fontSize: 12, color: "var(--red)", margin: 0 }}>{sendErr}</p>
              )}
              {sendOk && (
                <p style={{ fontSize: 12, color: "var(--green)", margin: 0, display: "flex", alignItems: "center", gap: 5 }}>
                  <CheckCircle2 size={12} />{sendOk}
                </p>
              )}

              {/* Pending invites */}
              {invites.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                  <div className="ix-ws-pending-head">
                    Pending invites ({invites.length})
                  </div>
                  {invites.map(inv => (
                    <div key={inv.id} className="ix-ws-pending-item">
                      <Link2 size={13} style={{ color: "var(--text-tertiary)", flexShrink: 0 }} />
                      <span className="ix-ws-pending-email">
                        {inv.email || "Anyone with the link"}
                      </span>
                      <RolePill role={inv.role} />
                      <span className="ix-ws-pending-exp">{daysUntil(inv.expires_at)}</span>
                      <button
                        className="ix-ws-revoke-btn"
                        onClick={() => handleRevokeInvite(inv.id)}
                        disabled={revoking === inv.id}
                        title="Revoke invite"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* ── Audit log ── */}
          <div className="ix-ws-audit">
            <button
              className="ix-ws-audit-toggle"
              onClick={handleToggleAudit}
              style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", padding: "4px 0", color: "var(--text-secondary)", fontSize: 13 }}
            >
              <Clock size={13} />
              Activity log
              {showAudit ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>

            {showAudit && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 0 }}>
                {auditLoad && (
                  <div style={{ padding: "16px 0", color: "var(--text-tertiary)", fontSize: 12 }}>Loading…</div>
                )}
                {!auditLoad && auditLog.length === 0 && (
                  <div style={{ padding: "16px 0", color: "var(--text-tertiary)", fontSize: 12 }}>No activity yet.</div>
                )}
                {!auditLoad && auditLog.map((entry, i) => (
                  <div
                    key={entry.id}
                    style={{
                      display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 0",
                      borderTop: i === 0 ? "none" : "1px solid var(--border)",
                    }}
                  >
                    <div style={{
                      width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                      background: "var(--bg-secondary)", display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 11, fontWeight: 700, color: "var(--text-secondary)", marginTop: 1,
                    }}>
                      {(entry.actor_email?.[0] ?? "?").toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, color: "var(--text)", lineHeight: 1.4 }}>
                        {auditLabel(entry)}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-tertiary)", marginTop: 2 }}>
                        {timeAgo(entry.created_at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
}
