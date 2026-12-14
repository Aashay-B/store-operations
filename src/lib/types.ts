export type UserRole = "admin" | "staff";
export type Profile = { id: string; username: string; role: UserRole };
export type Department ={ id: number; name: string };
export type Aisle = { id: number; name: string };
export type Product = {
  id: string; item_number: string; description: string; uip: number; reg_price: number;
  department_id: number | null; begin_date: string | null; end_date: string | null;
};
export type ProductInput = Omit<Product, "id">;
export type EntryKind = "order_request" | "inventory_cycle";
// Where counted stock sits: on the sales floor (shelf) or in the back-room overstock (bin).
export type StockLocation = "shelf" | "bin";
// What happened to a batch on the expiry lists, saved together with its new count. `sold` is worked out by the database.
export type StockUpdate = {
  id: string; corrects: string | null; count_id: string | null;
  item_number: string; description: string; aisle: string; department: string | null; location: StockLocation | null; best_before: string;
  previous_on_hand: number; on_hand: number; thrown_out: number; used_by_kitchen: number; sold: number; clearance_since: string | null;
  recorded_by: string | null; recorded_by_name: string; corrected_by: string | null; corrected_by_name: string | null; happened_at: string; created_at: string;
};
export type StoreEntry = {
  id: string; kind: EntryKind; item_number: string; description: string; aisle: string;
  quantity_required?: number | null; department?: string | null; on_hand?: number | null;
  best_before?: string | null; location?: StockLocation | null; status: "open" | "reviewed" | "completed"; created_at: string;
};
