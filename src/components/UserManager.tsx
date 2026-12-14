"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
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
      .catch((e) => { console.error("Loading users failed:", e); if (!cancelled) setError("Users could not be loaded. Check your connection and refresh the page."); })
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
      <div className="page-head">
        <h1>Users</h1>
        {isAdmin && <button className="submit" onClick={() => setAdding(true)}><Plus size={18} /> Add user</button>}
      </div>
      {notice && <div className="notice" role="status">{notice}</div>}
      <div className="panel">
        {!isConfigured() ? <p className="empty">Users aren’t available in demo mode.</p>
          : me === undefined || (isAdmin && loading && !users.length) ? <p className="empty">Loading…</p>
          : !isAdmin ? <p className="empty">Only admins can manage users.</p>
          : error ? <p className="empty">{error}</p>
          : <div className="table-scroll">
            <table className="data-table has-select">
              <thead><tr><th>Email or username</th><th>Role</th></tr></thead>
              <tbody>{users.map((user) => (
                <tr key={user.id}>
                  <td><b>{user.username}</b>{user.id === me.id && <small>You. Another admin has to change your role.</small>}</td>
                  <td className="actions"><select aria-label={`Role for ${user.username}`} value={user.role} disabled={user.id === me.id || savingId === user.id} onChange={(e) => changeRole(user, e.target.value as UserRole)}>
                    <option value="staff">Staff</option>
                    <option value="admin">Admin</option>
                  </select></td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
      </div>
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
          <label className="wide"><span>Email or username</span><input required autoFocus maxLength={254} inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. maria@example.com" /></label>
          <label><span>Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <small className="field-hint">{role === "admin" ? "Can also open the expiry dashboard, delete products, add users and change roles." : "Can use everything except the expiry dashboard, deleting products and user management."}</small>
          </label>
          {/* Shown as plain text because the admin has to pass it on to the new user. */}
          <label><span>Password</span><input required minLength={MIN_PASSWORD_LENGTH} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} /><small className="field-hint">At least {MIN_PASSWORD_LENGTH} characters.</small></label>
        </div>
        <div className="form-foot">
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={onClose}>Cancel</button>
            <button className="submit" disabled={busy}>{busy ? "Adding…" : "Add user"}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
