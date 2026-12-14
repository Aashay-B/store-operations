import { supabase } from "./supabase";
import type { Profile, UserRole } from "./types";

const columns = "id, username, role";

function db() {
  if (!supabase) throw new Error("Supabase is not configured.");
  return supabase;
}

export async function getMyProfile(): Promise<Profile | null> {
  const { data: { session } } = await db().auth.getSession();
  if (!session) return null;
  const { data, error } = await db().from("profiles").select(columns).eq("id", session.user.id).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function listUsers(): Promise<Profile[]> {
  const { data, error } = await db().from("profiles").select(columns).order("username");
  if (error) throw error;
  return data as Profile[];
}

// Row-level security silently skips rows it doesn't allow, so check that a row was actually changed.
export async function setUserRole(id: string, role: UserRole) {
  const { data, error } = await db().from("profiles").update({ role }).eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("You don’t have permission to change this user’s role.");
}

export async function createUser(input: { username: string; password: string; role: UserRole }) {
  const { data: { session } } = await db().auth.getSession();
  if (!session) throw new Error("Please sign in again.");
  const response = await fetch("/store-ops/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "The user couldn’t be created. Please try again.");
  }
}
