import { supabase } from "./supabase";

// Supabase signs people in by email, so plain usernames map to an address on this placeholder domain.
// The Users page adds people this way; a full email address also works here.
export const LOGIN_DOMAIN = "cioffis.local";
export const toEmail = (username: string) => username.includes("@") ? username.trim() : `${username.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

// Rules for new accounts, shared by the Add user form and the server route.
export const USERNAME_PATTERN = "[a-zA-Z0-9]+(?:[._\\-][a-zA-Z0-9]+)*";
export const MIN_PASSWORD_LENGTH = 8;

export async function signIn(username: string, password: string, captchaToken: string) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.auth.signInWithPassword({
    email: toEmail(username),
    password,
    options: { captchaToken },
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase?.auth.signOut();
}
