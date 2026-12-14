import type { Metadata } from "next";
import EntryList from "@/components/EntryList";
export const metadata: Metadata = { title: "Inventory counts" };
export default function ReceivedInventoryPage() { return <EntryList kind="inventory_cycle" />; }
