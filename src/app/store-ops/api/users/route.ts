import { createClient } from "@supabase/supabase-js";
import { LOGIN_NAME_HELP, MIN_PASSWORD_LENGTH, parseLoginName, toEmail } from "@/lib/auth";

const fail = (status: number, error: string) => Response.json({ error }, { status });

// Creates a login. This needs the service role key, which bypasses all row-level security,
// so it runs only on the server and checks that the caller is an admin first.
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return fail(500, "Adding users isn’t set up yet. SUPABASE_SERVICE_ROLE_KEY is missing on the server.");

  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return fail(401, "Please sign in again.");

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: caller, error: callerError } = await admin.auth.getUser(token);
  if (callerError || !caller.user) return fail(401, "Please sign in again.");

  const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", caller.user.id).maybeSingle();
  if (profileError) { console.error("Checking the caller's role failed:", profileError); return fail(500, "Couldn’t check your permissions. Please try again."); }
  if (profile?.role !== "admin") return fail(403, "Only admins can add users.");

  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? parseLoginName(body.username) : null;
  const password = typeof body?.password === "string" ? body.password : "";
  const role = body?.role;
  if (!username) return fail(400, LOGIN_NAME_HELP);
  if (password.length < MIN_PASSWORD_LENGTH) return fail(400, `Passwords need at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (role !== "admin" && role !== "staff") return fail(400, "Choose a role.");

  // No confirmation email is sent: plain usernames have no inbox, and the admin vouches for real addresses.
  const { data: created, error: createError } = await admin.auth.admin.createUser({ email: toEmail(username), password, email_confirm: true });
  if (createError) {
    if (createError.code === "email_exists") return fail(409, "Someone already has an account with that email or username.");
    if (createError.code === "weak_password") return fail(400, createError.message);
    console.error("Creating user failed:", createError);
    return fail(500, "The user couldn’t be created. Please try again.");
  }

  // A database trigger has already added a staff profile; this sets the chosen role.
  const { error: roleError } = await admin.from("profiles").upsert({ id: created.user.id, username, role });
  if (roleError) {
    console.error("Setting the new user's role failed:", roleError);
    const { error: cleanupError } = await admin.auth.admin.deleteUser(created.user.id);
    if (cleanupError) console.error("Removing the half-created user failed:", cleanupError);
    return fail(500, "The user couldn’t be created. Please try again.");
  }
  return Response.json({ id: created.user.id }, { status: 201 });
}
