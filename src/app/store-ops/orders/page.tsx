import type { Metadata } from "next";
import EntryList from "@/components/EntryList";
export const metadata: Metadata = { title: "Order requests" };
export default function OrderRequestsPage() { return <EntryList kind="order_request" />; }
