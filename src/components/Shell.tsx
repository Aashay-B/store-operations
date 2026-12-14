"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { signOut } from "@/lib/auth";
import { isConfigured } from "@/lib/entries";
import { LOGIN_PATH, useCanSeeExpiry, useProfile } from "./AuthGate";

export default function Shell({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const profile = useProfile();
  const canSeeExpiry = useCanSeeExpiry();
  const [menuOpen, setMenuOpen] = useState(false);

  const pages = [
    { href: "/store-ops", label: "Home" },
    { href: "/store-ops/orders", label: "Order requests" },
    { href: "/store-ops/inventory", label: "Inventory counts" },
    { href: "/store-ops/products", label: "Products" },
    ...(canSeeExpiry ? [{ href: "/store-ops/expiry", label: "Expiry" }] : []),
    ...(profile?.role === "admin" ? [{ href: "/store-ops/users", label: "Users" }] : []),
  ];
  const links = pages.map(({ href, label }) => {
    const active = pathname === href;
    return <Link key={href} href={href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)}>{label}</Link>;
  });

  async function logOut() { setMenuOpen(false); await signOut(); router.replace(LOGIN_PATH); }

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <Link className="brand" href="/store-ops"><img src="/logo.png" alt="Cioffi's Meat Market & Deli" />Store Operations</Link>
          <nav className="topnav" aria-label="Main">{links}</nav>
          {isConfigured() && <div className="account">{profile && <span title={profile.username}>{profile.username}</span>}<button onClick={logOut}>Sign out</button></div>}
          <button className="menu-btn" onClick={() => setMenuOpen(true)} aria-expanded={menuOpen}><Menu size={18} /> Menu</button>
        </div>
      </header>
      {menuOpen && (
        <div className="drawer-backdrop" onClick={() => setMenuOpen(false)}>
          <aside className="drawer" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head"><b>{profile?.username ?? "Menu"}</b><button className="icon-btn" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={20} /></button></div>
            <nav className="drawer-links" aria-label="Main">{links}</nav>
            {isConfigured() && <button className="secondary" onClick={logOut}>Sign out</button>}
          </aside>
        </div>
      )}
      {!isConfigured() && <div className="demo-bar">Demo mode: you’re seeing sample data, and nothing is saved to the store’s records.</div>}
      <main className={`page${narrow ? " narrow" : ""}`}>{children}</main>
    </>
  );
}
