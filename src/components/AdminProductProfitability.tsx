import { useCallback, useEffect, useMemo, useState } from "react";
import { listProductProfitability, type ProductProfitabilityRow } from "../lib/adminProductProfitability";

const money = (value: number) => Math.round(Number(value || 0)).toLocaleString("fa-IR") + " تومان";
const count = (value: number) => Number(value || 0).toLocaleString("fa-IR");
const classLabel: Record<ProductProfitabilityRow["abc_class"], string> = {
  A: "A · حیاتی", B: "B · مهم", C: "C · عادی", LOSS: "زیان‌ده", UNCOSTED: "بهای ناقص", NO_SALES: "بدون فروش"
};
const nextAction = (row: ProductProfitabilityRow) => {
  if (row.abc_class === "A") return row.reorder_threshold > 0 && row.stock_quantity <= row.reorder_threshold ? "اولویت فوری خرید؛ موجودی به حد سفارش رسیده" : "پایش موجودی و تثبیت تأمین‌کننده";
  if (row.abc_class === "B") return "حفظ سطح موجودی و بهبود حاشیه سود";
  if (row.abc_class === "LOSS") return "بازبینی قیمت، تخفیف و بهای تأمین پیش از فروش بیشتر";
  if (row.abc_class === "UNCOSTED") return "تکمیل سوابق بهای خرید؛ فعلاً تصمیم سودآوری نگیرید";
  if (row.abc_class === "NO_SALES" && row.stock_quantity > 0) return "بررسی قیمت، نمایش محصول و خواب موجودی";
  if (row.abc_class === "NO_SALES") return "بازبینی تقاضا پیش از سفارش مجدد";
  return "بررسی نقش کالا در سبد و امکان فروش ترکیبی";
};

export default function AdminProductProfitability() {
  const [days, setDays] = useState(90);
  const [rows, setRows] = useState<ProductProfitabilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await listProductProfitability(days));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "دریافت تحلیل سودآوری کالاها ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fa-IR");
    return rows.filter(row => {
      const matchesSearch = !query || [row.product_name, row.sku || "", row.category_name || ""]
        .some(value => value.toLocaleLowerCase("fa-IR").includes(query));
      return matchesSearch && (classFilter === "ALL" || row.abc_class === classFilter);
    });
  }, [rows, search, classFilter]);

  const categorySummary = useMemo(() => {
    const groups = new Map<string, { name: string; revenue: number; profit: number; products: number; unknown: number }>();
    rows.forEach(row => {
      const name = row.category_name || "بدون دسته‌بندی";
      const current = groups.get(name) || { name, revenue: 0, profit: 0, products: 0, unknown: 0 };
      current.revenue += Number(row.sales_revenue_toman || 0);
      current.products += 1;
      if (row.gross_profit_toman === null) current.unknown += row.sold_quantity > 0 ? 1 : 0;
      else current.profit += Number(row.gross_profit_toman);
      groups.set(name, current);
    });
    return [...groups.values()].sort((a, b) => b.profit - a.profit || b.revenue - a.revenue).slice(0, 6);
  }, [rows]);

  const complete = rows.filter(row => row.gross_profit_toman !== null);
  const totalRevenue = rows.reduce((sum, row) => sum + Number(row.sales_revenue_toman || 0), 0);
  const grossProfit = complete.reduce((sum, row) => sum + Number(row.gross_profit_toman || 0), 0);
  const lossCount = rows.filter(row => row.abc_class === "LOSS").length;
  const noSalesStock = rows.filter(row => row.abc_class === "NO_SALES" && row.stock_quantity > 0).length;
  const aCount = rows.filter(row => row.abc_class === "A").length;
  const unknownCount = rows.filter(row => row.abc_class === "UNCOSTED").length;

  return <section className="admin-product-profitability">
    <div className="admin-insights-heading">
      <div><h4>هوشمندی سودآوری کالاها و تحلیل ABC</h4>
        <p>رتبه‌بندی بر اساس سهم هر کالا از سود ناخالص مثبت؛ فروش و بهای خرید از سفارش‌های تحویل‌شده محاسبه می‌شوند.</p>
      </div>
      <button className="admin-secondary" type="button" onClick={() => void load()} disabled={loading}>به‌روزرسانی</button>
    </div>
    <div className="admin-profitability-toolbar">
      <div className="admin-profitability-period" role="group" aria-label="بازه تحلیل">
        {[30, 90, 365].map(value => <button key={value} type="button" className={days === value ? "is-active" : ""} onClick={() => setDays(value)}>{value === 365 ? "۱۲ ماه" : value.toLocaleString("fa-IR") + " روز"}</button>)}
      </div>
      <input value={search} onChange={event => setSearch(event.target.value)} placeholder="جست‌وجوی کالا، SKU یا دسته‌بندی…" aria-label="جست‌وجوی کالا" />
    </div>
    <div className="admin-profitability-class-filters" role="group" aria-label="فیلتر کلاس کالا">
      {[["ALL","همه"],["A","A"],["B","B"],["C","C"],["LOSS","زیان‌ده"],["UNCOSTED","بهای ناقص"],["NO_SALES","بدون فروش"]].map(([value,label]) => <button key={value} type="button" className={classFilter === value ? "is-active" : ""} onClick={() => setClassFilter(value)}>{label}</button>)}
    </div>
    {loading ? <p className="admin-save-note">در حال تحلیل فروش، بهای تمام‌شده و سهم سود کالاها…</p>
      : error ? <div className="admin-sales-profit-error" role="alert"><p>تحلیل سودآوری دریافت نشد؛ برای جلوگیری از نمایش رتبه‌بندی نادرست، داده جایگزین نمایش داده نمی‌شود.</p><small>{error}</small><button className="admin-secondary" type="button" onClick={() => void load()}>تلاش دوباره</button></div>
      : <>
        <div className="admin-metric-grid">
          <article className="admin-metric-card"><span>فروش کالاها</span><b>{money(totalRevenue)}</b><small>در بازه {days === 365 ? "۱۲ ماه" : count(days) + " روز"}</small></article>
          <article className="admin-metric-card"><span>سود ناخالص قابل محاسبه</span><b>{money(grossProfit)}</b><small>{count(complete.length)} کالا با بهای کامل</small></article>
          <article className="admin-metric-card"><span>کالاهای کلاس A</span><b>{count(aCount)}</b><small>بیشترین سهم از سود مثبت</small></article>
          <article className="admin-metric-card"><span>موارد نیازمند بررسی</span><b>{count(lossCount + unknownCount + noSalesStock)}</b><small>{count(lossCount)} زیان‌ده · {count(unknownCount)} بهای ناقص · {count(noSalesStock)} موجودی بدون فروش</small></article>
        </div>
        {categorySummary.length > 0 && <div className="admin-profitability-categories"><div className="admin-insights-heading"><div><h5>عملکرد دسته‌بندی‌ها</h5><p>مقایسه بر اساس سود ناخالص قابل محاسبه؛ دسته‌های دارای بهای ناقص جداگانه علامت‌گذاری می‌شوند.</p></div></div>
          <div className="admin-profitability-category-grid">{categorySummary.map(group => <article key={group.name}><b>{group.name}</b><strong>{money(group.profit)}</strong><small>{count(group.products)} کالا · فروش {money(group.revenue)}{group.unknown ? " · " + count(group.unknown) + " کالای با بهای ناقص" : ""}</small></article>)}</div>
        </div>}
        {filtered.length === 0 ? <p className="admin-save-note">{rows.length === 0 ? "هنوز کالای واقعی در کاتالوگ ثبت نشده است." : "کالایی با این جست‌وجو و فیلتر پیدا نشد."}</p>
          : <div className="admin-profitability-table-wrap"><table className="admin-profitability-table"><thead><tr><th>کالا</th><th>کلاس</th><th>فروش / تعداد</th><th>بهای تمام‌شده</th><th>سود ناخالص</th><th>حاشیه سود</th><th>موجودی</th><th>سهم از سود</th><th>اقدام پیشنهادی</th></tr></thead>
            <tbody>{filtered.map(row => <tr key={row.product_id}>
              <td><b>{row.product_name}</b><small>{row.sku || "بدون SKU"} · {row.category_name || "بدون دسته‌بندی"}</small></td>
              <td><span className={"admin-profitability-badge class-" + row.abc_class.toLowerCase()}>{classLabel[row.abc_class]}</span></td>
              <td>{money(row.sales_revenue_toman)}<small>{count(row.sold_quantity)} عدد · {count(row.order_count)} سفارش</small></td>
              <td>{row.cost_of_goods_toman === null ? "نامشخص" : money(row.cost_of_goods_toman)}{row.uncosted_line_count > 0 && <small>{count(row.uncosted_line_count)} ردیف فاقد بهای خرید</small>}</td>
              <td className={row.gross_profit_toman === null ? "is-unknown" : row.gross_profit_toman >= 0 ? "is-profit" : "is-loss"}>{row.gross_profit_toman === null ? "قابل محاسبه نیست" : money(row.gross_profit_toman)}</td>
              <td>{row.gross_margin_percent === null ? "—" : count(row.gross_margin_percent) + "%"}</td>
              <td>{count(row.stock_quantity)} عدد<small>حد سفارش مجدد: {count(row.reorder_threshold)}</small>{row.sales_to_current_stock_ratio === null ? "" : <small>نسبت فروش به موجودی فعلی: {count(row.sales_to_current_stock_ratio)}</small>}</td>
              <td>{row.profit_contribution_percent > 0 ? count(row.profit_contribution_percent) + "%" : "—"}</td>
              <td className="admin-profitability-action">{nextAction(row)}</td>
            </tr>)}</tbody></table></div>}
      </>}
    <p className="admin-save-note">تعریف ABC: کلاس A کالاهایی هستند که تا مرز ۸۰٪ سود ناخالص مثبت تجمعی را پوشش می‌دهند؛ B تا ۹۵٪ و C بقیه. این یک ابزار اولویت‌بندی مدیریتی است، نه استاندارد قطعی حسابداری. «نسبت فروش به موجودی فعلی» فقط شاخص مقایسه‌ای است و نرخ گردش رسمی موجودی محسوب نمی‌شود. هزینه ارسال، بازاریابی، کارمزد و هزینه‌های عملیاتی در سود ناخالص لحاظ نشده‌اند. سفارش‌های فاقد بهای خرید به‌جای برآوردسازی در گروه بهای ناقص قرار می‌گیرند.</p>
  </section>;
}
