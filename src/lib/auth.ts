import { supabase } from "./supabase";

// People log in with their email address or a plain username. Supabase only knows emails,
// so plain usernames map to an address on this placeholder domain.
export const LOGIN_DOMAIN = "cioffis.local";
export const toEmail = (username: string) => username.includes("@") ? username.trim() : `${username.trim().toLowerCase()}@${LOGIN_DOMAIN}`;

// Rules for new accounts, shared by the Add user form and the server route.
export const MIN_PASSWORD_LENGTH = 8;
export const LOGIN_NAME_HELP = "Enter a valid email address, or a username of up to 32 letters and numbers (single dots, dashes or underscores can go between them).";

// Tidies an email address or username for a new account; null if it's neither.
export function parseLoginName(input: string): string | null {
  const name = input.trim().toLowerCase().replace(/@cioffis\.local$/, "");
  if (name.includes("@")) return name.length <= 254 && /^[a-z0-9_%+'-]+(?:\.[a-z0-9_%+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(name) ? name : null;
  return name.length <= 32 && /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(name) ? name : null;
}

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
