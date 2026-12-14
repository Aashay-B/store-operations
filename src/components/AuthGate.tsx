"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";
import { getMyProfile } from "@/lib/users";

export const LOGIN_PATH = "/store-ops/login";

// The signed-in user's profile: undefined while loading, null if there isn't one. Use it only to
// decide what to show; the database policies and the users API route enforce the actual permissions.
const ProfileContext = createContext<Profile | null | undefined>(undefined);
export const useProfile = () => useContext(ProfileContext);
// The expiry dashboard is for admins. Demo mode has no roles, so it stays visible there.
export const useCanSeeExpiry = () => useProfile()?.role === "admin" || !supabase;

// Keeps signed-out visitors on the login page. Without Supabase keys (demo mode) everything stays open.
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const open = !supabase || pathname === LOGIN_PATH;
  const [ready, setReady] = useState(open);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);

  useEffect(() => {
    if (!supabase || open) { setReady(true); return; }
    setReady(false);
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); else router.replace(LOGIN_PATH); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { if (!session) router.replace(LOGIN_PATH); });
    return () => data.subscription.unsubscribe();
  }, [open, router]);

  useEffect(() => {
    setProfile(undefined);
    if (open) return;
    let cancelled = false;
    getMyProfile()
      .then((p) => { if (!cancelled) setProfile(p); })
      .catch((e) => { console.error("Loading your profile failed:", e); if (!cancelled) setProfile(null); });
    return () => { cancelled = true; };
  }, [open]);

  return <ProfileContext.Provider value={profile}>{ready ? children : null}</ProfileContext.Provider>;
}
