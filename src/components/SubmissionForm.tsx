"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera } from "lucide-react";
import Shell from "./Shell";
import BarcodeScanner from "./BarcodeScanner";
import { createEntry, listAisles, listDepartments } from "@/lib/entries";
import { findProduct } from "@/lib/products";
import type { Aisle, Department, EntryKind, StockLocation } from "@/lib/types";

const initial = { item_number: "", description: "", aisle: "", quantity_required: "", department: "", on_hand: "", best_before: "", location: "" };

export default function SubmissionForm({ initialKind }: { initialKind: EntryKind }) {
  const [kind, setKind] = useState<EntryKind>(initialKind);
  const orders = kind === "order_request";
  const [form, setForm] = useState(initial);
  const set = (field: keyof typeof initial, value: string) => setForm((x) => ({ ...x, [field]: value }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ kind: EntryKind; description: string } | null>(null);
  const [scanning, setScanning] = useState(false);

  const [lookup, setLookup] = useState<{ tone: "info" | "warn"; text: string } | null>(null);
  const lookupId = useRef(0);
  const lookedUp = useRef("");
  const lookUp = useCallback((raw: string) => {
    const code = raw.trim();
    if (!code || code === lookedUp.current) return;
    lookedUp.current = code;
    const id = ++lookupId.current;
    setLookup({ tone: "info", text: "Looking up product…" });
    findProduct(code).then((p) => {
      if (id !== lookupId.current) return;
      if (p) { setForm((x) => ({ ...x, description: p.description })); setLookup({ tone: "info", text: "Description filled from the product list." }); }
      else setLookup({ tone: "warn", text: "No product found for this barcode. Enter the description yourself." });
    }).catch((e) => {
      if (id !== lookupId.current) return;
      console.error("Product lookup failed:", e);
      setLookup({ tone: "warn", text: "Couldn’t look up the product. Enter the description yourself." });
    });
  }, []);
  const onScan = useCallback((code: string) => { setForm((x) => ({ ...x, item_number: code })); setScanning(false); lookUp(code); }, [lookUp]);
  const closeScanner = useCallback(() => setScanning(false), []);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [deptError, setDeptError] = useState(false);
  useEffect(() => { listDepartments().then(setDepartments).catch((e) => { console.error("Loading departments failed:", e); setDeptError(true); }); }, []);
  const [aisles, setAisles] = useState<Aisle[]>([]);
  const [aisleError, setAisleError] = useState(false);
  useEffect(() => { listAisles().then(setAisles).catch((e) => { console.error("Loading aisles failed:", e); setAisleError(true); }); }, []);

  function switchTo(next: EntryKind) { setKind(next); setSaved(null); setError(""); }

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setSaved(null);
    try {
      await createEntry({
        kind, item_number: form.item_number, description: form.description, aisle: form.aisle,
        quantity_required: orders ? Number(form.quantity_required) : null,
        department: orders ? null : form.department,
        on_hand: orders ? null : Number(form.on_hand),
        best_before: orders ? null : form.best_before,
        location: orders ? null : form.location as StockLocation,
      });
      setSaved({ kind, description: form.description });
      setForm(initial); setLookup(null); lookedUp.current = ""; lookupId.current++;
      window.scrollTo({ top: 0 });
    } catch (err) {
      console.error("Saving entry failed:", err);
      setError("Couldn’t save. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return (
    <Shell narrow>
      <div className="page-head"><h1>{orders ? "Request stock" : "Count inventory"}</h1></div>
      <div role="status">{saved && (
        <p className="notice">
          Saved {saved.description}. You can add another below, or <Link href={saved.kind === "order_request" ? "/store-ops/orders" : "/store-ops/inventory"}>{saved.kind === "order_request" ? "view all order requests" : "view all inventory counts"}</Link>.
        </p>
      )}</div>
      <div className="choice" role="group" aria-label="Type of entry">
        <button type="button" aria-pressed={orders} onClick={() => switchTo("order_request")}>Request stock</button>
        <button type="button" aria-pressed={!orders} onClick={() => switchTo("inventory_cycle")}>Count inventory</button>
      </div>
      <form className="panel" onSubmit={submit}>
        <div className="fields">
          <label className="wide"><span>Item number</span>
            <div className="input-with-action">
              <input required value={form.item_number} inputMode="numeric" autoComplete="off" placeholder="Scan or type the barcode"
                onChange={(e) => { set("item_number", e.target.value); lookupId.current++; lookedUp.current = ""; setLookup(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookUp(e.currentTarget.value); } }}
                onBlur={(e) => lookUp(e.target.value)} />
              <button type="button" className="scan-btn" onClick={() => setScanning(true)} aria-label="Scan barcode with camera"><Camera size={18} /> Scan</button>
            </div>
            {lookup && <small className={`field-hint ${lookup.tone}`} aria-live="polite">{lookup.text}</small>}
          </label>
          <label className="wide"><span>Description</span><input required autoComplete="off" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Fills in when the item number is found" /></label>
          <label><span>Aisle</span>
            <select required value={form.aisle} onChange={(e) => set("aisle", e.target.value)}>
              <option value="" disabled>{aisleError ? "Couldn’t load aisles" : aisles.length ? "Select an aisle" : "Loading…"}</option>
              {aisles.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
            </select>
          </label>
          {orders ? (
            <label><span>Quantity needed</span><input required min="1" type="number" inputMode="numeric" value={form.quantity_required} onChange={(e) => set("quantity_required", e.target.value)} /></label>
          ) : <>
            <label><span>Shelf or bin</span>
              <select required value={form.location} onChange={(e) => set("location", e.target.value)}>
                <option value="" disabled>Where is this stock?</option>
                <option value="shelf">Shelf (sales floor)</option>
                <option value="bin">Bin (back room)</option>
              </select>
            </label>
            <label className="wide"><span>Department</span>
              <select required value={form.department} onChange={(e) => set("department", e.target.value)}>
                <option value="" disabled>{deptError ? "Couldn’t load departments" : departments.length ? "Select a department" : "Loading…"}</option>
                {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </label>
            <label><span>Quantity on hand</span><input required min="0" type="number" inputMode="numeric" value={form.on_hand} onChange={(e) => set("on_hand", e.target.value)} /></label>
            <label><span>Best-before date</span><input required type="date" value={form.best_before} onChange={(e) => set("best_before", e.target.value)} /></label>
          </>}
        </div>
        <div className="form-foot">
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="submit" disabled={busy}>{busy ? "Saving…" : orders ? "Save request" : "Save count"}</button>
        </div>
      </form>
      {scanning && <BarcodeScanner onDetected={onScan} onClose={closeScanner} />}
    </Shell>
  );
}
