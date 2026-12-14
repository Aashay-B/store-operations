"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useProfile } from "./AuthGate";
import { batchKey, latestCounts, locationLabel, NO_DEPARTMENT, parseDate, toDateInput, type Lot } from "@/lib/expiry";
import { formatDate } from "@/lib/format";
import { findPrices } from "@/lib/products";
import { canEdit, clearanceDates, KITCHEN, listStockUpdates, outcomeText, recordStockUpdate, updateErrorText } from "@/lib/stockUpdates";
import type { StockUpdate, StoreEntry } from "@/lib/types";

// Update a batch on the expiry lists, or edit an update made earlier.
type Target = { lot: Lot } | { edit: StockUpdate };

// Everything a page needs to update stock: the saved updates, clearance dates, and the open dialog.
export function useStockUpdates(entries: StoreEntry[], reloadEntries: () => void) {
  const [updates, setUpdates] = useState<StockUpdate[]>([]);
  const [target, setTarget] = useState<Target | null>(null);
  const [notice, setNotice] = useState("");
  // The lists still work without these, so a failure here isn't shown as a page error.
  const load = useCallback(() => listStockUpdates().then(setUpdates).catch((e) => console.error("Loading stock updates failed:", e)), []);
  useEffect(() => { load(); }, [load]);
  const clearance = useMemo(() => clearanceDates(updates), [updates]);

  function onSaved(message: string) { setTarget(null); setNotice(message); load(); reloadEntries(); }
  const dialog = target && <StockUpdateDialog target={target} entries={entries} clearance={clearance} onClose={() => setTarget(null)} onSaved={onSaved} />;
  return { updates, clearance, notice, dialog, update: (lot: Lot) => setTarget({ lot }), edit: (edit: StockUpdate) => setTarget({ edit }) };
}

function StockUpdateDialog({ target, entries, clearance, onClose, onSaved }: { target: Target; entries: StoreEntry[]; clearance: Map<string, string>; onClose: () => void; onSaved: (message: string) => void }) {
  const edit = "edit" in target ? target.edit : null;
  const batch = "edit" in target ? target.edit : target.lot;
  const previous = "edit" in target ? target.edit.previous_on_hand : target.lot.on_hand;
  // Once a batch has been counted again, an older update can't change how many are on hand.
  const locked = !!edit && latestCounts(entries).get(batchKey(edit))?.id !== edit.count_id;
  const expired = "edit" in target ? false : target.lot.days < 0;

  const [onHand, setOnHand] = useState(String(edit ? edit.on_hand : previous));
  // null until someone types a number, so the app can keep it up to date.
  const [thrownOut, setThrownOut] = useState<string | null>(edit ? String(edit.thrown_out) : null);
  const [kitchen, setKitchen] = useState(edit ? String(edit.used_by_kitchen) : "0");
  const [onClearance, setOnClearance] = useState(edit ? !!edit.clearance_since : clearance.has(batchKey(batch)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const missing = onHand === "" ? 0 : Math.max(0, previous - Number(onHand));
  // Stock missing after its best-before date was most likely thrown out; before it, sold.
  const thrown = thrownOut === null ? (expired ? Math.max(0, missing - Number(kitchen)) : 0) : Number(thrownOut);
  const used = missing ? Number(kitchen) : 0;
  const sold = missing - (missing ? thrown : 0) - used;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (sold < 0) { setError(`Thrown out and ${KITCHEN} add up to more than the ${missing.toLocaleString()} missing.`); return; }
    setBusy(true); setError("");
    try {
      await recordStockUpdate({
        onHand: Number(onHand), thrownOut: missing ? thrown : 0, usedByKitchen: used, onClearance: onClearance && Number(onHand) > 0,
        ...(edit ? { corrects: edit.id } : { countId: (target as { lot: Lot }).lot.entry.id }),
      });
      onSaved(edit ? `${batch.description}: update corrected.` : Number(onHand) === 0 ? `${batch.description} is cleared from the expiry lists.` : `${batch.description} updated: ${Number(onHand).toLocaleString()} on hand.`);
    } catch (err) { console.error("Saving stock update failed:", err); setError(updateErrorText(err)); setBusy(false); }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="stock-update-title">
      <form className="modal small" onSubmit={save}>
        <div className="modal-head">
          <h2 id="stock-update-title">{edit ? "Edit update" : "Update stock"}</h2>
          <button type="button" className="scanner-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="fields">
          <div className="wide batch"><b>{batch.description}</b><p>{locationLabel(batch.location ?? "unspecified")}, {batch.aisle}. Best before {formatDate(batch.best_before)}.</p></div>
          <label className="wide"><span>How many {edit ? "were" : "are"} still on hand?</span>
            <input required autoFocus={!locked} disabled={locked} type="number" inputMode="numeric" min="0" step="1" value={onHand} onFocus={(e) => e.target.select()} onChange={(e) => { setOnHand(e.target.value); setError(""); }} />
            <small className="field-hint">{locked ? "This product has been counted again since, so only what happened to it can be changed." : Number(onHand) > previous ? `That’s more than the last count of ${previous.toLocaleString()}, so it will be saved as a recount.` : `${edit ? "The count before this was" : "Last count:"} ${previous.toLocaleString()}. Enter 0 if none are left.`}</small>
          </label>
          {missing > 0 && (
            <fieldset className="wide outcomes">
              <legend>What happened to the {Number(onHand) > 0 ? "other " : ""}{missing.toLocaleString()}?</legend>
              {expired && thrownOut === null && thrown > 0 && <p className="field-hint">This product is past its best-before date, so we’ve assumed it was thrown out. Change it if not.</p>}
              <label><span>Thrown out</span><input required type="number" inputMode="numeric" min="0" step="1" value={thrownOut ?? String(thrown)} onFocus={(e) => e.target.select()} onChange={(e) => { setThrownOut(e.target.value); setError(""); }} /></label>
              <label><span>Used by {KITCHEN}</span><input required type="number" inputMode="numeric" min="0" step="1" value={kitchen} onFocus={(e) => e.target.select()} onChange={(e) => { setKitchen(e.target.value); setError(""); }} /></label>
              <div className="sold" aria-live="polite"><span>Sold (worked out for you)</span><b>{sold < 0 ? "–" : sold.toLocaleString()}</b></div>
            </fieldset>
          )}
          {onHand !== "" && Number(onHand) > 0 && <label className="wide check"><input type="checkbox" checked={onClearance} onChange={(e) => setOnClearance(e.target.checked)} /><span>On clearance</span></label>}
        </div>
        <div className="form-foot">
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={onClose}>Cancel</button>
            <button className="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function ClearanceLabel({ since }: { since: string | undefined }) {
  return since ? <small className="clearance">On clearance since {formatDate(since)}</small> : null;
}

const PAGE = 10;

export function RecentUpdates({ updates, onEdit }: { updates: StockUpdate[]; onEdit: (update: StockUpdate) => void }) {
  const me = useProfile();
  const [limit, setLimit] = useState(PAGE);
  return (
    <section className="table-card">
      <div className="table-head"><h2>Recent updates</h2><p>What happened to stock on the expiry lists. Use Edit to fix a mistake.</p></div>
      {!updates.length ? <p className="empty">No updates yet.</p> : (
        <div className="table-scroll">
          <table className="data-table has-actions">
            <thead><tr><th>Product</th><th>What happened</th><th className="num">On hand</th><th>By</th><th>Date</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{updates.slice(0, limit).map((u) => (
              <tr key={u.id}>
                <td><b>{u.description}</b><small>{locationLabel(u.location ?? "unspecified")} · Best before {formatDate(u.best_before)}</small></td>
                <td><div>{outcomeText(u)}{u.clearance_since && <small className="clearance">On clearance</small>}</div></td>
                <td data-label="On hand" className="num">{u.on_hand.toLocaleString()}</td>
                <td data-label="By"><div className="name">{u.recorded_by_name}{u.corrected_by_name && <small>Edited{u.corrected_by_name === u.recorded_by_name ? "" : ` by ${u.corrected_by_name}`}</small>}</div></td>
                <td data-label="Date" className="nowrap">{formatDate(u.happened_at)}</td>
                <td className="actions">{canEdit(u, me) && <button className="secondary" onClick={() => onEdit(u)} aria-label={`Edit update for ${u.description}`}>Edit</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {updates.length > limit && <div className="pager"><span>Showing {limit} of {updates.length.toLocaleString()}</span><button className="secondary" onClick={() => setLimit(limit + PAGE * 2)}>Show more</button></div>}
    </section>
  );
}

const MONTHS = 6;
const monthOf = (d: Date) => toDateInput(d).slice(0, 7);
const money = (value: number) => `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
type Totals = { thrown: number; thrownValue: number; kitchen: number; kitchenValue: number; sold: number };

// Monthly totals by department, for admins.
export function MonthlySummary({ updates }: { updates: StockUpdate[] }) {
  const months = useMemo(() => { const now = new Date(); return Array.from({ length: MONTHS }, (_, i) => monthOf(new Date(now.getFullYear(), now.getMonth() - i, 1))); }, []);
  const [month, setMonth] = useState(months[0]);
  const [prices, setPrices] = useState<Map<string, number>>(new Map());
  const rows = useMemo(() => updates.filter((u) => monthOf(new Date(u.happened_at)) === month && u.thrown_out + u.used_by_kitchen + u.sold > 0), [updates, month]);
  const itemKey = useMemo(() => [...new Set(rows.map((u) => u.item_number))].sort().join(","), [rows]);
  useEffect(() => {
    if (!itemKey) return;
    let cancelled = false;
    findPrices(itemKey.split(",")).then((p) => { if (!cancelled) setPrices(p); }).catch((e) => console.error("Loading prices failed:", e));
    return () => { cancelled = true; };
  }, [itemKey]);

  const { departments, total } = useMemo(() => {
    const empty = (): Totals => ({ thrown: 0, thrownValue: 0, kitchen: 0, kitchenValue: 0, sold: 0 });
    const byName = new Map<string, Totals>(); const total = empty();
    for (const u of rows) {
      const name = u.department || NO_DEPARTMENT; const price = prices.get(u.item_number) ?? 0;
      if (!byName.has(name)) byName.set(name, empty());
      for (const t of [byName.get(name)!, total]) { t.thrown += u.thrown_out; t.thrownValue += u.thrown_out * price; t.kitchen += u.used_by_kitchen; t.kitchenValue += u.used_by_kitchen * price; t.sold += u.sold; }
    }
    return { departments: [...byName].sort((a, b) => b[1].thrownValue - a[1].thrownValue || b[1].thrown - a[1].thrown || a[0].localeCompare(b[0])), total };
  }, [rows, prices]);
  const unpriced = new Set(rows.filter((u) => u.thrown_out + u.used_by_kitchen > 0 && !prices.has(u.item_number)).map((u) => u.item_number)).size;
  const row = (name: string, t: Totals) => (
    <tr key={name}>
      <td><b>{name}</b></td>
      <td data-label="Thrown out" className="num"><div>{t.thrown.toLocaleString()}<small>{money(t.thrownValue)}</small></div></td>
      <td data-label={KITCHEN} className="num"><div>{t.kitchen.toLocaleString()}<small>{money(t.kitchenValue)}</small></div></td>
      <td data-label="Sold" className="num">{t.sold.toLocaleString()}</td>
    </tr>
  );

  return (
    <section className="table-card">
      <div className="table-head with-control">
        <div><h2>Where expiring stock went</h2><p>Units by department, from stock updates. Values use the regular price.</p></div>
        <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{parseDate(`${m}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</option>)}</select>
      </div>
      {!rows.length ? <p className="empty">Nothing was recorded this month.</p> : (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Department</th><th className="num">Thrown out</th><th className="num">{KITCHEN}</th><th className="num">Sold</th></tr></thead>
            <tbody>{departments.map(([name, t]) => row(name, t))}{departments.length > 1 && row("Total", total)}</tbody>
          </table>
        </div>
      )}
      <p className="table-note">Sold has no value because clearance prices aren’t recorded.{unpriced > 0 && ` ${unpriced} product${unpriced === 1 ? " has" : "s have"} no price in the products list, so ${unpriced === 1 ? "it isn’t" : "they aren’t"} in the values.`}</p>
    </section>
  );
}
