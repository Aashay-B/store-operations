"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardCheck, PackagePlus } from "lucide-react";
import Shell from "./Shell";
import { listEntries } from "@/lib/entries";
import { formatDate } from "@/lib/format";
import type { StoreEntry } from "@/lib/types";

const RECENT = 8;

export default function StoreDashboard() {
  const [entries, setEntries] = useState<StoreEntry[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { listEntries().then(setEntries).catch((e) => { console.error("Loading entries failed:", e); setError("Recent entries couldn’t be loaded. Check your connection and refresh the page."); }); }, []);

  return (
    <Shell>
      <div className="page-head"><h1>What would you like to do?</h1></div>
      <div className="tasks">
        <Link className="task" href="/store-ops/new?type=order"><PackagePlus size={28} /><span><b>Request stock</b><span>Ask for an item that’s low or out</span></span><ChevronRight size={20} /></Link>
        <Link className="task" href="/store-ops/new?type=count"><ClipboardCheck size={28} /><span><b>Count inventory</b><span>Record quantity and best-before date</span></span><ChevronRight size={20} /></Link>
      </div>

      <h2 className="section-title">Recent entries</h2>
      <div className="panel">
        {error ? <p className="empty">{error}</p> : !entries ? <p className="empty">Loading…</p> : !entries.length ? <p className="empty">Nothing has been recorded yet.</p> : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Product</th><th>Type</th><th>Aisle</th><th className="num">Quantity</th><th>Added</th></tr></thead>
              <tbody>{entries.slice(0, RECENT).map((entry) => {
                const order = entry.kind === "order_request";
                return (
                  <tr key={entry.id}>
                    <td><b>{entry.description}</b><small>#{entry.item_number}</small></td>
                    <td className="nowrap">{order ? "Order request" : "Inventory count"}</td>
                    <td data-label="Aisle">{entry.aisle}</td>
                    <td data-label="Quantity" className="num">{order ? entry.quantity_required : entry.on_hand}</td>
                    <td data-label="Added" className="nowrap">{formatDate(entry.created_at)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </div>
    </Shell>
  );
}
