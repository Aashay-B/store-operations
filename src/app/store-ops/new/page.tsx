import type { Metadata } from "next";
import SubmissionForm from "@/components/SubmissionForm";

export const metadata: Metadata = { title: "New entry" };

// The home page and the lists link here with ?type=order or ?type=count.
export default async function NewSubmissionPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const kind = (await searchParams).type === "count" ? "inventory_cycle" : "order_request";
  return <SubmissionForm key={kind} initialKind={kind} />;
}
