"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import Shell from "./Shell";
import { useProfile } from "./AuthGate";
import { LOGIN_NAME_HELP, MIN_PASSWORD_LENGTH, parseLoginName } from "@/lib/auth";
import { isConfigured } from "@/lib/entries";
import { createUser, listUsers, setUserRole } from "@/lib/users";
import type { Profile, UserRole } from "@/lib/types";

const errorText = (e: unknown) => (e as { message?: string } | null)?.message || "Something went wrong. Please try again.";

export default function UserManager() {
  const me = useProfile();
  const isAdmin = me?.role === "admin";
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setLoading(true);
    listUsers()
      .then((rows) => { if (!cancelled) { setUsers(rows); setError(""); } })
      .catch((e) => { console.error("Loading users failed:", e); if (!cancelled) setError("Users could not be loaded. Check the Supabase connection."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isAdmin, reloadKey]);

  async function changeRole(user: Profile, role: UserRole) {
    const question = role === "admin" ? `Make ${user.username} an admin? They’ll be able to open the expiry dashboard, delete products, add users and change roles.` : `Change ${user.username} to staff? They’ll no longer be able to open the expiry dashboard, delete products or manage users.`;
    if (!window.confirm(question)) return;
    setSavingId(user.id);
    try { await setUserRole(user.id, role); setNotice(`${user.username} is now ${role === "admin" ? "an admin" : "staff"}.`); setReloadKey((k) => k + 1); }
    catch (e) { console.error("Changing role failed:", e); window.alert(errorText(e)); }
    finally { setSavingId(null); }
  }

  return (
    <Shell>
      <section className="page-head">
        <div><p className="eyebrow">ACCOUNTS</p><h1>Users</h1></div>
        {isAdmin && <button className="hero-action" onClick={() => setAdding(true)}><Plus size={18} /> Add user</button>}
      </section>
      {notice && <div className="notice" role="status">{notice}</div>}
      <section className="content">
        <div className="panel">
          {!isConfigured() ? <p className="empty">Demo mode is on. Managing users needs your Supabase keys in <code>.env.local</code>.</p>
            : me === undefined ? <p className="empty">Loading…</p>
            : !isAdmin ? <p className="empty">Only admins can manage users.</p>
            : error ? <p className="empty">{error}</p>
            : <>
              <div className="panel-head"><p className="panel-count">{loading ? "Loading…" : `${users.length} user${users.length === 1 ? "" : "s"}`}</p></div>
              {users.map((user) => (
                <article className="product-row" key={user.id}>
                  <div className="product-main"><b>{user.username}</b>{user.id === me.id && <p>You</p>}</div>
                  <select className="role-select" aria-label={`Role for ${user.username}`} value={user.role} disabled={user.id === me.id || savingId === user.id} title={user.id === me.id ? "Another admin has to change your role" : undefined} onChange={(e) => changeRole(user, e.target.value as UserRole)}>
                    <option value="staff">Staff</option>
                    <option value="admin">Admin</option>
                  </select>
                </article>
              ))}
            </>}
        </div>
      </section>
      {adding && <AddUser onClose={() => setAdding(false)} onSaved={(message) => { setAdding(false); setNotice(message); setReloadKey((k) => k + 1); }} />}
    </Shell>
  );
}

function AddUser({ onClose, onSaved }: { onClose: () => void; onSaved: (message: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault();
    const name = parseLoginName(username);
    if (!name) { setError(LOGIN_NAME_HELP); return; }
    setBusy(true); setError("");
    try { await createUser({ username: name, password, role }); onSaved(`${name} was added. Give them their password so they can log in.`); }
    catch (err) { console.error("Adding user failed:", err); setError(errorText(err)); setBusy(false); }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-user-title">
      <form className="modal" onSubmit={save} autoComplete="off">
        <div className="modal-head">
          <h2 id="add-user-title">Add user</h2>
          <button type="button" className="scanner-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="fields">
          <label><span>Email or username <em>*</em></span><input required autoFocus maxLength={254} inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. maria@example.com" /></label>
          <label><span>Role <em>*</em></span>
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <small className="field-hint">{role === "admin" ? "Can also open the expiry dashboard, delete products, add users and change roles." : "Can use everything except the expiry dashboard, deleting products and user management."}</small>
          </label>
          {/* Shown as plain text because the admin has to pass it on to the new user. */}
          <label><span>Password <em>*</em></span><input required minLength={MIN_PASSWORD_LENGTH} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} /><small className="field-hint">At least {MIN_PASSWORD_LENGTH} characters.</small></label>
        </div>
        <div className="form-foot">
          <p className="form-error" role="alert">{error}</p>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={onClose}>Cancel</button>
            <button className="submit" disabled={busy}>{busy ? "Adding…" : <><Check size={17} /> Add user</>}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
