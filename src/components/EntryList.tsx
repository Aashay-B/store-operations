"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Plus } from "lucide-react";
import Shell from "./Shell";
import { listAllEntries } from "@/lib/entries";
import { parseDate } from "@/lib/expiry";
import { downloadEntries } from "@/lib/exportEntries";
import { formatDate } from "@/lib/format";
import type { EntryKind, StoreEntry } from "@/lib/types";

const matches = (entry: StoreEntry, query: string) => `${entry.item_number} ${entry.description} ${entry.aisle}`.toLowerCase().includes(query.trim().toLowerCase());

const daysUntil = (date: string) => { const today = new Date(); today.setHours(0, 0, 0, 0); return Math.round((parseDate(date).getTime() - today.getTime()) / 86400000); };
const daysLeft = (days: number) => days === 0 ? "Expires today" : days === 1 ? "Expires tomorrow" : `${days} days left`;
const tone = (days: number) => days <= 7 ? "urgent" : days <= 14 ? "soon" : "";
const EXPIRY_WINDOW = 30;
const expiresSoon = (entry: StoreEntry) => { if (!entry.best_before) return false; const days = daysUntil(entry.best_before); return days >= 0 && days <= EXPIRY_WINDOW; };

export default function EntryList({ kind }: { kind: EntryKind }) {
  const orders = kind === "order_request";
  const [entries, setEntries] = useState<StoreEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(false);
  useEffect(() => {
    listAllEntries(kind).then(setEntries)
      .catch((e) => { console.error("Loading records failed:", e); setError("Records couldn’t be loaded. Check your connection and refresh the page."); })
      .finally(() => setLoading(false));
  }, [kind]);

  const expiring = useMemo(() => orders ? [] : entries.filter(expiresSoon).sort((a, b) => a.best_before!.localeCompare(b.best_before!)), [entries, orders]);
  const shown = useMemo(() => (expiringOnly ? expiring : entries).filter((entry) => matches(entry, query)), [entries, expiring, expiringOnly, query]);
  // Every entry starts as "open", so the status is only worth showing once some have moved on.
  const showStatus = entries.some((entry) => entry.status !== "open");

  async function exportShown() {
    setExporting(true);
    try { await downloadEntries(shown, kind); }
    catch (e) { console.error("Export failed:", e); window.alert("Couldn’t export the records. Please try again."); }
    finally { setExporting(false); }
  }

  return (
    <Shell>
      <div className="page-head">
        <h1>{orders ? "Order requests" : "Inventory counts"}</h1>
        <Link className="submit" href={orders ? "/store-ops/new?type=order" : "/store-ops/new?type=count"}><Plus size={18} /> {orders ? "Request stock" : "Count inventory"}</Link>
      </div>
      {!orders && (
        <div className="tabs" role="group" aria-label="Show">
          <button aria-pressed={!expiringOnly} onClick={() => setExpiringOnly(false)}>All counts</button>
          <button aria-pressed={expiringOnly} onClick={() => setExpiringOnly(true)}>Expiring within {EXPIRY_WINDOW} days{!loading && !error && ` (${expiring.length})`}</button>
        </div>
      )}
      <div className="panel">
        <div className="toolbar">
          <input type="search" aria-label="Search records" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search item, description or aisle" />
          <button className="secondary" onClick={exportShown} disabled={exporting || loading || !shown.length}><Download size={16} /> {exporting ? "Exporting…" : "Export to Excel"}</button>
          {!loading && !error && <span className="count">{shown.length.toLocaleString()} record{shown.length === 1 ? "" : "s"}</span>}
        </div>
        {error ? <p className="empty">{error}</p> : loading ? <p className="empty">Loading…</p> : !shown.length ? (
          <p className="empty">{query.trim() ? "Nothing matches your search." : expiringOnly ? `Nothing expires in the next ${EXPIRY_WINDOW} days.` : orders ? "No order requests yet." : "No inventory counts yet."}</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr>
                <th>Product</th><th>{orders ? "Aisle" : "Location"}</th><th className="num">{orders ? "Quantity" : "On hand"}</th>
                {!orders && <th>Best before</th>}{showStatus && <th>Status</th>}<th>{orders ? "Requested" : "Counted"}</th>
              </tr></thead>
              <tbody>{shown.map((entry) => (
                <tr key={entry.id}>
                  <td><b>{entry.description}</b><small>#{entry.item_number}{entry.department ? ` · ${entry.department}` : ""}</small></td>
                  <td data-label={orders ? "Aisle" : "Location"}><div>{entry.aisle}{entry.location && <small>{entry.location === "shelf" ? "Shelf" : "Bin"}</small>}</div></td>
                  <td data-label={orders ? "Quantity" : "On hand"} className="num">{orders ? entry.quantity_required : entry.on_hand}</td>
                  {!orders && <td data-label="Best before" className="nowrap"><div>{entry.best_before ? formatDate(entry.best_before) : "Not set"}{expiresSoon(entry) && <small className={`days-left ${tone(daysUntil(entry.best_before!))}`}>{daysLeft(daysUntil(entry.best_before!))}</small>}</div></td>}
                  {showStatus && <td data-label="Status">{entry.status[0].toUpperCase() + entry.status.slice(1)}</td>}
                  <td data-label={orders ? "Requested" : "Counted"} className="nowrap">{formatDate(entry.created_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </Shell>
  );
}
