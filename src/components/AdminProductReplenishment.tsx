import { useCallback, useEffect, useMemo, useState } from "react";
import {
  listProductReplenishment, listReplenishmentSuppliers, saveProductReplenishment,
  type ProductReplenishmentRow, type ReplenishmentSettings, type ReplenishmentSupplier
} from "../lib/adminProductReplenishment";

const numberFa = (value: number) => Math.round(Number(value || 0)).toLocaleString("fa-IR");
const money = (value: number | null) => value === null ? "ثبت نشده" : numberFa(value) + " تومان";
const priorityLabels: Record<ProductReplenishmentRow["priority"], string> = {
  OUT_OF_STOCK: "اتمام موجودی", LEAD_TIME_MISSING: "زمان تأمین نامشخص",
  REORDER_NOW: "زمان سفارش", LOW_STOCK: "موجودی کم",
  DEMAND_GROWING: "تقاضای رو به رشد", DEMAND_DECLINING: "تقاضای کاهشی",
  NO_DEMAND: "بدون فروش اخیر", HEALTHY: "وضعیت عادی"
};
const initialSettings = (row: ProductReplenishmentRow): ReplenishmentSettings => ({
  preferred_supplier_id: row.preferred_supplier_id || "",
  lead_time_days: row.lead_time_days === null ? "" : String(row.lead_time_days),
  safety_stock_days: String(row.safety_stock_days),
  target_cover_days: String(row.target_cover_days),
  minimum_order_quantity: String(row.minimum_order_quantity),
  order_multiple: String(row.order_multiple)
});

export default function AdminProductReplenishment() {
  const [days, setDays] = useState(90);
  const [rows, setRows] = useState<ProductReplenishmentRow[]>([]);
  const [suppliers, setSuppliers] = useState<ReplenishmentSupplier[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ReplenishmentSettings>>({});
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ACTION");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [report, supplierRows] = await Promise.all([listProductReplenishment(days), listReplenishmentSuppliers()]);
      setRows(report); setSuppliers(supplierRows);
      setDrafts(Object.fromEntries(report.map(row => [row.product_id, initialSettings(row)])));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "دریافت برنامه تأمین ناموفق بود.");
    } finally { setLoading(false); }
  }, [days]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => rows.filter(row => {
    const matchesText = [row.product_name, row.sku || "", row.category_name || "", row.preferred_supplier_name || ""]
      .some(value => value.toLocaleLowerCase("fa-IR").includes(search.trim().toLocaleLowerCase("fa-IR")));
    const actionable = ["OUT_OF_STOCK", "LEAD_TIME_MISSING", "REORDER_NOW", "LOW_STOCK", "DEMAND_GROWING"].includes(row.priority);
    return matchesText && (priorityFilter === "ALL" || (priorityFilter === "ACTION" ? actionable : row.priority === priorityFilter));
  }), [rows, search, priorityFilter]);

  const counts = useMemo(() => ({
    urgent: rows.filter(row => ["OUT_OF_STOCK", "REORDER_NOW"].includes(row.priority)).length,
    missingLead: rows.filter(row => row.priority === "LEAD_TIME_MISSING").length,
    growing: rows.filter(row => row.priority === "DEMAND_GROWING").length,
    noDemand: rows.filter(row => row.priority === "NO_DEMAND").length
  }), [rows]);

  const updateDraft = (id: string, key: keyof ReplenishmentSettings, value: string) => {
    setDrafts(current => ({ ...current, [id]: { ...current[id], [key]: value } }));
  };

  const save = async (row: ProductReplenishmentRow) => {
    const draft = drafts[row.product_id] || initialSettings(row);
    setSavingId(row.product_id); setError(""); setNotice("");
    try {
      await saveProductReplenishment(row.product_id, draft);
      setNotice("پارامترهای تأمین «" + row.product_name + "» در پایگاه داده ذخیره شد.");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ذخیره تنظیمات تأمین ناموفق بود.");
    } finally { setSavingId(""); }
  };

  return <section className="admin-product-replenishment">
    <div className="admin-replenishment-head">
      <div><span className="eyebrow">برنامه‌ریزی موجودی و خرید</span><h4>سیستم هوشمند تأمین و سفارش مجدد</h4>
        <p>تقاضا از سفارش‌های تحویل‌شده، خرید باز از سفارش‌های ارسال‌شده و پارامترها از تنظیمات واقعی هر کالا محاسبه می‌شوند.</p></div>
      <button type="button" className="admin-secondary" onClick={() => void load()} disabled={loading || !!savingId}>بازخوانی</button>
    </div>
    <div className="admin-replenishment-toolbar">
      <div className="admin-profitability-period">{[30, 90, 180].map(value =>
        <button type="button" key={value} className={days === value ? "is-active" : ""} onClick={() => setDays(value)}>{numberFa(value)} روز</button>)}</div>
      <input value={search} onChange={event => setSearch(event.target.value)} placeholder="جست‌وجوی کالا، SKU یا تأمین‌کننده…" aria-label="جست‌وجوی برنامه تأمین"/>
    </div>
    <div className="admin-replenishment-kpis">
      <article><span>فوری / نقطه سفارش</span><b>{numberFa(counts.urgent)}</b></article>
      <article><span>زمان تأمین ثبت‌نشده</span><b>{numberFa(counts.missingLead)}</b></article>
      <article><span>تقاضای رو به رشد</span><b>{numberFa(counts.growing)}</b></article>
      <article><span>بدون فروش در دوره</span><b>{numberFa(counts.noDemand)}</b></article>
    </div>
    <div className="admin-replenishment-filters">
      {[["ACTION", "نیازمند اقدام"], ["ALL", "همه کالاها"], ["OUT_OF_STOCK", "اتمام موجودی"], ["REORDER_NOW", "زمان سفارش"], ["LEAD_TIME_MISSING", "زمان تأمین نامشخص"], ["DEMAND_GROWING", "تقاضای رو به رشد"], ["NO_DEMAND", "بدون فروش"]].map(([value, label]) =>
        <button type="button" key={value} className={priorityFilter === value ? "is-active" : ""} onClick={() => setPriorityFilter(value)}>{label}</button>)}
    </div>
    {error && <div className="admin-replenishment-message is-error" role="alert">{error}</div>}
    {notice && <div className="admin-replenishment-message" role="status">{notice}</div>}
    {loading ? <p className="admin-save-note">در حال محاسبه تقاضا و موجودی…</p> :
      rows.length === 0 ? <p className="admin-save-note">هنوز کالای واقعی در کاتالوگ ثبت نشده است؛ پس از ثبت کالا و سفارش‌های واقعی، پیشنهادهای تأمین در این بخش ظاهر می‌شوند.</p> :
      filtered.length === 0 ? <p className="admin-save-note">کالایی با این فیلتر پیدا نشد.</p> :
      <div className="admin-replenishment-list">{filtered.map(row => {
        const draft = drafts[row.product_id] || initialSettings(row);
        return <article className="admin-replenishment-card" key={row.product_id}>
          <div className="admin-replenishment-product">
            <div><b>{row.product_name}</b><small>{row.sku || "بدون SKU"}{row.category_name ? " · " + row.category_name : ""}</small></div>
            <span className={"admin-replenishment-badge priority-" + row.priority.toLowerCase()}>{priorityLabels[row.priority]}</span>
          </div>
          <div className="admin-replenishment-metrics">
            <div><span>موجودی فعلی</span><b>{numberFa(row.stock_quantity)}</b></div>
            <div><span>فروش دوره</span><b>{numberFa(row.sold_quantity)}</b></div>
            <div><span>میانگین فروش روزانه</span><b>{Number(row.average_daily_demand || 0).toLocaleString("fa-IR", { maximumFractionDigits: 2 })}</b></div>
            <div><span>پوشش موجودی</span><b>{row.stock_cover_days === null ? "نامشخص" : numberFa(row.stock_cover_days) + " روز"}</b></div>
            <div><span>خرید باز</span><b>{numberFa(row.open_purchase_quantity)}</b></div>
            <div><span>نقطه سفارش</span><b>{row.reorder_point === null ? "نامشخص" : numberFa(row.reorder_point)}</b></div>
            <div><span>پیشنهاد تعداد خرید</span><b className="is-quantity">{numberFa(row.suggested_reorder_quantity)}</b></div>
            <div><span>تغییر تقاضا</span><b>{row.demand_trend_percent === null ? "داده مقایسه‌ای ناکافی" : (row.demand_trend_percent > 0 ? "+" : "") + Number(row.demand_trend_percent).toLocaleString("fa-IR", { maximumFractionDigits: 1 }) + "%"}</b></div>
          </div>
          <div className="admin-replenishment-config">
            <strong>پارامترهای تأمین این کالا</strong>
            <label><span>تأمین‌کننده ترجیحی</span><select value={draft.preferred_supplier_id} onChange={event => updateDraft(row.product_id, "preferred_supplier_id", event.target.value)}><option value="">انتخاب نشده</option>{suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <label><span>زمان تأمین (روز) · خالی = نامشخص</span><input type="number" min="0" max="180" value={draft.lead_time_days} onChange={event => updateDraft(row.product_id, "lead_time_days", event.target.value)} placeholder="مثلاً ۷"/></label>
            <label><span>ذخیره اطمینان (روز)</span><input type="number" min="0" max="180" value={draft.safety_stock_days} onChange={event => updateDraft(row.product_id, "safety_stock_days", event.target.value)}/></label>
            <label><span>پوشش هدف (روز)</span><input type="number" min="1" max="365" value={draft.target_cover_days} onChange={event => updateDraft(row.product_id, "target_cover_days", event.target.value)}/></label>
            <label><span>حداقل مقدار سفارش</span><input type="number" min="1" max="100000" value={draft.minimum_order_quantity} onChange={event => updateDraft(row.product_id, "minimum_order_quantity", event.target.value)}/></label>
            <label><span>مضرب بسته‌بندی</span><input type="number" min="1" max="100000" value={draft.order_multiple} onChange={event => updateDraft(row.product_id, "order_multiple", event.target.value)}/></label>
            <button type="button" className="admin-action" onClick={() => void save(row)} disabled={savingId === row.product_id || !!savingId}>{savingId === row.product_id ? "در حال ذخیره…" : "ذخیره پارامترها"}</button>
          </div>
          <p className="admin-replenishment-note">{row.priority === "LEAD_TIME_MISSING" ? "برای محاسبه نقطه سفارش قابل اتکا، زمان واقعی تأمین‌کننده را ثبت کن. تعداد پیشنهادی فعلی فقط بر اساس پوشش هدف و ذخیره اطمینان است." : row.priority === "NO_DEMAND" ? "در دوره انتخابی فروش تحویل‌شده‌ای ثبت نشده؛ پیش از خرید مجدد، تقاضا و موجودی را بررسی کن." : row.data_quality !== "OK" ? "کیفیت داده: " + row.data_quality : "آخرین بهای خرید ثبت‌شده: " + money(row.last_purchase_unit_cost_toman) + (row.preferred_supplier_name ? " · تأمین‌کننده: " + row.preferred_supplier_name : " · تأمین‌کننده ترجیحی ثبت نشده")}</p>
        </article>;
      })}</div>}
    <p className="admin-save-note">روش محاسبه: میانگین فروش روزانه از سفارش‌های تحویل‌شده در دوره انتخابی؛ خرید باز فقط از سفارش‌های تأمین «ارسال‌شده» یا «دریافت ناقص»؛ مقدار سفارش با حداقل سفارش و مضرب بسته‌بندی گرد می‌شود. سفارش‌های پیش‌نویس به‌عنوان موجودی در راه شمرده نمی‌شوند. این گزارش پیشنهاد مدیریتی است، نه سفارش قطعی.</p>
  </section>;
}
