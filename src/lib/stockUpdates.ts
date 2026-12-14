import { batchKey } from "./expiry";
import { supabase } from "./supabase";
import type { Profile, StockUpdate } from "./types";

export const KITCHEN = "Cucina/Catering";

// The current version of every update, newest first. A correction is a new row that replaces the one it points at.
export async function listStockUpdates(): Promise<StockUpdate[]> {
  if (!supabase) return [];
  const all: StockUpdate[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("stock_updates").select("*").order("happened_at", { ascending: false }).order("id").range(from, from + 999);
    if (error) throw error;
    all.push(...(data as StockUpdate[]));
    if (data.length < 1000) break;
  }
  const replaced = new Set(all.map((u) => u.corrects));
  return all.filter((u) => !replaced.has(u.id));
}

export type StockUpdateInput = {
  onHand: number; thrownOut: number; usedByKitchen: number; onClearance: boolean;
  countId?: string; // a new update: the batch's latest count
  corrects?: string; // a correction: the update being replaced
};

export async function recordStockUpdate(input: StockUpdateInput) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase.rpc("record_stock_update", {
    p_on_hand: input.onHand, p_thrown_out: input.thrownOut, p_used_by_kitchen: input.usedByKitchen, p_on_clearance: input.onClearance,
    p_count_id: input.countId ?? null, p_corrects: input.corrects ?? null,
  });
  if (error) throw error;
}

export function updateErrorText(e: unknown) {
  const err = e as { code?: string; message?: string } | null;
  if (err?.code === "P0001" && err.message) return err.message; // raised by record_stock_update for the user to read
  if (err?.code === "PGRST202") return "Stock updates aren’t set up in the database yet. Ask an admin to run the latest migration.";
  return "Couldn’t save. Check your connection and try again.";
}

// When each batch on clearance was first marked down, from its latest update.
export function clearanceDates(updates: StockUpdate[]): Map<string, string> {
  const latest = new Map<string, StockUpdate>();
  for (const u of updates) if (!latest.has(batchKey(u))) latest.set(batchKey(u), u);
  return new Map([...latest].flatMap(([key, u]) => u.clearance_since ? [[key, u.clearance_since] as const] : []));
}

// Staff can edit their own updates, unless an admin has since corrected them. The database enforces this.
export const canEdit = (update: StockUpdate, me: Profile | null | undefined) =>
  !!me && (me.role === "admin" || (update.corrected_by ?? update.recorded_by) === me.id);

// "5 thrown out, 3 sold"
export function outcomeText(u: StockUpdate) {
  const parts = [[u.thrown_out, "thrown out"], [u.used_by_kitchen, `used by ${KITCHEN}`], [u.sold, "sold"]] as const;
  const text = parts.filter(([n]) => n > 0).map(([n, what]) => `${n.toLocaleString()} ${what}`).join(", ");
  return text || (u.on_hand > u.previous_on_hand ? "Recounted" : "No change in stock");
}
