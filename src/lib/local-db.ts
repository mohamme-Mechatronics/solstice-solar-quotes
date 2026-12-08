// All app data lives on this device (IndexedDB). No server, no internet needed.
// Functions keep the old `({ data })` call shape so screens did not need rewriting.
import { get, set } from "idb-keyval";
import seed from "@/data/seed-catalog.json";
import type { AutoRule } from "@/lib/auto-rules";

export type CatalogRow = {
  key: string; kind: string; category: string; category_title: string | null; name: string;
  unit: string | null; price: number | null; label: string | null; pdf_url: string | null;
  specs: unknown; active: boolean; sort: number; updated_at: string; auto_rules: unknown;
};
export type Customer = { id: string; phone: string; name: string | null; city: string | null; last_message: string | null; last_at: string; created_at: string };
export type QuoteItem = { key: string; name: string; unit: string | null; price: number; qty: number; specs: string[] };
export type Quote = { id: string; quote_no: string; customer_id: string | null; customer_name: string | null; phone: string | null; city: string | null; notes: string | null; items: QuoteItem[]; total: number; created_at: string };

const K = { cat: "rafal:catalog", cu: "rafal:customers", q: "rafal:quotes", kwh: "rafal:kwh", del: "rafal:catalog-deleted" };
const now = () => new Date().toISOString();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const seedRows = () => seed as unknown as CatalogRow[];

// Products renamed after a device had already saved the catalog. The stored row is
// rewritten only while it still carries the old name, so a name typed by the user
// by hand is never overwritten.
const RENAMES: { key: string; from: string; to: string }[] = [
  { key: "RACK_EVE_HV_51V_314AH", from: "بطارية راك EVE عالية الجهد 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة", to: "بطارية رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 51.2 فولت 314 أمبير — 16.076 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_6_MODULES", from: "مجموعة راكات EVE عالية الجهد 6 بطاريات — 96.46 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 6 بطاريات — 96.46 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_8_MODULES", from: "مجموعة راكات EVE عالية الجهد 8 بطاريات — 128.61 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 8 بطاريات — 128.61 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_9_MODULES", from: "مجموعة راكات EVE عالية الجهد 9 بطاريات — 144.7 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 9 بطاريات — 144.7 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_10_MODULES", from: "مجموعة راكات EVE عالية الجهد 10 بطاريات — 160.77 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 10 بطاريات — 160.77 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_13_MODULES", from: "مجموعة راكات EVE عالية الجهد 13 بطاريات — 209 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 13 بطاريات — 209 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_14_MODULES", from: "مجموعة راكات EVE عالية الجهد 14 بطاريات — 225 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 14 بطاريات — 225 كيلوواط ساعة" },
  { key: "RACK_EVE_HV_15_MODULES", from: "مجموعة راكات EVE عالية الجهد 15 بطاريات — 241 كيلوواط ساعة", to: "مجموعة راكات رافال عالية الجهد Rack-mounted high-voltage Energy storage battery 15 بطاريات — 241 كيلوواط ساعة" },
];

const applyRenames = (rows: CatalogRow[]) =>
  rows.map((r) => {
    const fix = RENAMES.find((x) => x.key === r.key);
    return fix && r.name === fix.from ? { ...r, name: fix.to, updated_at: now() } : r;
  });

// Devices that already hold a catalog get any catalog item added to the seed later,
// unless the user deleted it (deleted keys are remembered and never re-added).
async function catalog(): Promise<CatalogRow[]> {
  const v = await get<CatalogRow[]>(K.cat);
  if (!v) {
    const rows = seedRows();
    await set(K.cat, rows);
    return rows;
  }
  const deleted = new Set((await get<string[]>(K.del)) ?? []);
  const have = new Set(v.map((r) => r.key));
  const missing = seedRows().filter((r) => !have.has(r.key) && !deleted.has(r.key));
  const renamed = applyRenames(v);
  const changed = renamed.some((r, i) => r !== v[i]);
  if (!missing.length && !changed) return v;
  const next = [...renamed, ...missing];
  await set(K.cat, next);
  return next;
}
const putCat = (rows: CatalogRow[]) => set(K.cat, rows);
const customers = async () => (await get<Customer[]>(K.cu)) ?? [];
const quotes = async () => (await get<Quote[]>(K.q)) ?? [];

type A<T = object> = { data: T & { pw?: string } };

export const listCatalog = async (_?: A) => [...(await catalog())].sort((a, b) => a.sort - b.sort);

export const listCustomers = async (_?: A) => [...(await customers())].sort((a, b) => b.last_at.localeCompare(a.last_at));

async function upsertCustomer(phone: string, name?: string | null, city?: string | null, last_message?: string) {
  const all = await customers();
  const ex = all.find((c) => c.phone === phone);
  if (ex) {
    if (name) ex.name = name;
    if (city) ex.city = city;
    ex.last_at = now();
    await set(K.cu, all);
    return ex.id;
  }
  const c: Customer = { id: uid(), phone, name: name || null, city: city || null, last_message: last_message ?? null, last_at: now(), created_at: now() };
  await set(K.cu, [c, ...all]);
  return c.id;
}

export const ensureCustomerByPhone = async ({ data }: A<{ phone: string; name?: string | undefined; city?: string | undefined }>) => ({ id: await upsertCustomer(data.phone, data.name, data.city) });

export const sendAttachment = async (_: A<{ id: string; text: string; file_name: string; mime: string; b64: string }>): Promise<{ ok: true }> => {
  throw new Error("الإرسال المباشر غير متاح — استخدم زر واتساب");
};

export const saveCatalogItem = async ({ data }: A<{ key: string; name: string; price: number | null; unit: string | null; pdf_url: string | null; active: boolean; specs?: string[] }>) => {
  const rows = await catalog();
  const r = rows.find((x) => x.key === data.key);
  if (!r) throw new Error("الصنف غير موجود");
  Object.assign(r, { name: data.name, price: data.price, unit: data.unit, pdf_url: data.pdf_url || null, active: data.active, updated_at: now() }, data.specs ? { specs: data.specs } : {});
  await putCat(rows);
  return { ok: true };
};

export const createCatalogItem = async ({ data }: A<{ name: string; price: number; unit: string | null; category: string; category_title: string | null; specs: string[] }>) => {
  const rows = await catalog();
  const key = "ITEM_" + Date.now().toString(36).toUpperCase();
  const sort = rows.reduce((m, r) => Math.max(m, r.sort), 0) + 1;
  rows.push({ key, kind: "item", category: data.category, category_title: data.category_title, name: data.name, unit: data.unit, price: data.price, label: null, pdf_url: null, specs: data.specs, active: true, sort, updated_at: now(), auto_rules: [] });
  await putCat(rows);
  return { key };
};

export const deleteCatalogItem = async ({ data }: A<{ key: string }>) => {
  await putCat((await catalog()).filter((r) => r.key !== data.key));
  const deleted = (await get<string[]>(K.del)) ?? [];
  if (!deleted.includes(data.key)) await set(K.del, [...deleted, data.key]);
  return { ok: true };
};

export const saveAutoRules = async ({ data }: A<{ key: string; rules: AutoRule[] }>) => {
  const rows = await catalog();
  const r = rows.find((x) => x.key === data.key);
  if (r) { r.auto_rules = data.rules; r.updated_at = now(); await putCat(rows); }
  return { ok: true };
};

export const saveQuote = async ({ data }: A<{ customer_id: string | null; customer_name: string | null; phone: string | null; city: string | null; notes: string | null; items: QuoteItem[] }>) => {
  let customer_id = data.customer_id;
  const name = data.customer_name?.trim() || null;
  if (!customer_id && (name || data.phone?.trim())) customer_id = await upsertCustomer(data.phone?.trim() || `q-${Date.now()}`, name, data.city, "عرض سعر");
  const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
  const quote_no = `RAFAL-Q-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const q: Quote = { id: uid(), quote_no, customer_id, customer_name: data.customer_name, phone: data.phone, city: data.city, notes: data.notes, items: data.items, total: data.items.reduce((s, i) => s + i.price * i.qty, 0), created_at: now() };
  await set(K.q, [q, ...(await quotes())].slice(0, 500));
  return { id: q.id, quote_no };
};

export const listQuotes = async (_?: A) => (await quotes()).slice(0, 100);

export const getKwhPrice = async (_?: A) => ({ kwh_price: (await get<number>(K.kwh)) ?? 290 });

export const setKwhPrice = async ({ data }: A<{ price: number }>) => {
  if (!(data.price > 0)) throw new Error("سعر غير صحيح");
  await set(K.kwh, data.price);
  return { kwh_price: data.price };
};
