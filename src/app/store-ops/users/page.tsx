import type { Metadata } from "next";
import UserManager from "@/components/UserManager";
export const metadata: Metadata = { title: "Users" };
export default function UsersPage() { return <UserManager />; }
