import { useCallback, useEffect, useState } from "react";
import { listSalesProfitReport, type SalesProfitRow } from "../lib/adminProfit";

const money = (value: number) => Math.round(value).toLocaleString("fa-IR") + " تومان";

export default function AdminSalesProfitReport() {
  const [rows, setRows] = useState<SalesProfitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await listSalesProfitReport());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "دریافت گزارش سود فروش ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const complete = rows.filter(row => row.gross_profit_toman !== null);
  const revenue = rows.reduce((sum, row) => sum + Number(row.gross_revenue_toman || 0), 0);
  const cogs = complete.reduce((sum, row) => sum + Number(row.cost_of_goods_toman || 0), 0);
  const profit = complete.reduce((sum, row) => sum + Number(row.gross_profit_toman || 0), 0);
  const missingLines = rows.reduce((sum, row) => sum + Number(row.uncosted_line_count || 0), 0);

  return <section className="admin-sales-profit-report">
    <div className="admin-insights-heading">
      <div><h4>بهای تمام‌شده فروش و سود ناخالص سفارش‌ها</h4>
        <p>فقط سفارش‌های تحویل‌شده؛ بهای کالا در لحظه خروج از انبار ثبت می‌شود تا خریدهای بعدی سود تاریخی را تغییر ندهند.</p>
      </div>
      <button className="admin-secondary" type="button" onClick={() => void load()} disabled={loading}>به‌روزرسانی</button>
    </div>
    {loading ? <p className="admin-save-note">در حال محاسبه بهای تمام‌شده و سود سفارش‌ها…</p>
      : error ? <div className="admin-sales-profit-error" role="alert"><p>گزارش سود فروش دریافت نشد؛ برای جلوگیری از نمایش سود اشتباه، داده‌ای جایگزین نشده است.</p><small>{error}</small><button className="admin-secondary" type="button" onClick={() => void load()}>تلاش دوباره</button></div>
      : <>
        <div className="admin-metric-grid">
          <article className="admin-metric-card"><span>فروش کالاها</span><b>{money(revenue)}</b><small>{rows.length.toLocaleString("fa-IR")} سفارش تحویل‌شده · بدون هزینه ارسال</small></article>
          <article className="admin-metric-card"><span>بهای تمام‌شده سفارش‌های کامل</span><b>{money(cogs)}</b><small>{complete.length.toLocaleString("fa-IR")} سفارش با پوشش کامل هزینه</small></article>
          <article className="admin-metric-card"><span>سود ناخالص قابل محاسبه</span><b>{money(profit)}</b><small>فقط سفارش‌هایی که تمام اقلامشان بهای ثبت‌شده دارند</small></article>
          <article className="admin-metric-card"><span>ردیف‌های فاقد بهای خرید</span><b>{missingLines.toLocaleString("fa-IR")}</b><small>نیازمند تکمیل سابقه هزینه کالا</small></article>
        </div>
        {rows.length === 0 ? <p className="admin-save-note">هنوز سفارش تحویل‌شده‌ای برای گزارش سود وجود ندارد. پس از ثبت رسید خرید و تحویل سفارش، سود ناخالص در این بخش محاسبه می‌شود.</p>
          : <div className="admin-sales-profit-list">{rows.map(row => <article className="admin-sales-profit-row" key={row.order_id}>
            <div className="admin-sales-profit-order"><b>سفارش #{Number(row.order_number).toLocaleString("fa-IR")}</b><small>{row.customer_name || "مشتری ثبت‌نشده"} · {new Date(row.order_date).toLocaleDateString("fa-IR")} · {row.item_count.toLocaleString("fa-IR")} ردیف کالا</small></div>
            <div><span>فروش کالا</span><strong>{money(row.gross_revenue_toman)}</strong></div>
            <div><span>بهای تمام‌شده</span><strong>{row.cost_of_goods_toman === null ? "نامشخص" : money(row.cost_of_goods_toman)}</strong></div>
            <div><span>سود ناخالص</span><strong className={row.gross_profit_toman === null ? "is-unknown" : row.gross_profit_toman >= 0 ? "is-profit" : "is-loss"}>{row.gross_profit_toman === null ? "قابل محاسبه نیست" : money(row.gross_profit_toman)}</strong></div>
            <div className="admin-sales-profit-coverage"><span>پوشش بهای خرید</span><b>{Number(row.cost_coverage_percent).toLocaleString("fa-IR")}%</b>{row.uncosted_line_count > 0 && <small>{row.uncosted_line_count.toLocaleString("fa-IR")} ردیف فاقد سابقه خرید</small>}</div>
          </article>)}</div>}
      </>}
    <p className="admin-save-note">سود نمایش‌داده‌شده «سود ناخالص کالا» است؛ هزینه ارسال دریافتی، هزینه بسته‌بندی، تخفیف‌های خارج از قیمت ردیف، مرجوعی‌ها، کارمزد و هزینه‌های عملیاتی در آن منظور نشده‌اند. برای سفارش‌های قدیمی یا کالاهای بدون رسید خرید، سود به‌جای حدس‌زدن نامشخص نمایش داده می‌شود.</p>
  </section>;
}
