import { useEffect, useState } from "react";
import { clearRuntimeIssues, readRuntimeIssues, type RuntimeIssue } from "../lib/runtime-monitor";
export default function RuntimeErrorMonitor() {
  const [issues, setIssues] = useState<RuntimeIssue[]>([]);
  const refresh = () => setIssues(readRuntimeIssues());
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 5000); return () => window.clearInterval(timer); }, []);
  const clear = () => { if (window.confirm("گزارش‌های ذخیره‌شده روی همین دستگاه پاک شوند؟")) { clearRuntimeIssues(); refresh(); } };
  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(issues, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "kojachee-runtime-diagnostics.json"; link.click(); URL.revokeObjectURL(url);
  };
  const errors = issues.filter(item => item.kind === "error" || item.kind === "unhandledrejection");
  return <section className="admin-audit-center">
    <div className="admin-insights-heading"><div><span className="eyebrow">پایش مرورگر</span><h3>خطاها و سلامت اجرای برنامه</h3><p>گزارش‌های این بخش فعلاً به‌صورت محلی و روی همین مرورگر نگهداری می‌شوند؛ هیچ اطلاعات شخصی یا متن فرم‌ها عمداً جمع‌آوری نمی‌شود.</p></div><div className="admin-bulk-media-actions"><button className="admin-secondary" type="button" onClick={refresh}>به‌روزرسانی</button><button className="admin-secondary" type="button" onClick={exportLogs} disabled={!issues.length}>خروجی JSON</button><button className="admin-secondary danger" type="button" onClick={clear} disabled={!issues.length}>پاک‌سازی</button></div></div>
    <div className="admin-metric-grid"><article className="admin-metric-card"><span>کل رخدادهای ثبت‌شده</span><b>{issues.length.toLocaleString("fa-IR")}</b><small>حداکثر ۱۰۰ مورد اخیر</small></article><article className="admin-metric-card"><span>خطاهای JavaScript</span><b>{errors.length.toLocaleString("fa-IR")}</b><small>خطا و Promise مدیریت‌نشده</small></article><article className="admin-metric-card"><span>رخدادهای عملکرد/شبکه</span><b>{issues.length-errors.length}</b><small>LCP، جابه‌جایی چیدمان و اتصال</small></article></div>
    <div className="admin-product-list">{issues.length ? issues.map(item=><article className="admin-audit-row" key={item.id}><div><b>{item.kind} · {item.message}</b><small>{new Date(item.at).toLocaleString("fa-IR")} · مسیر: {item.route}</small>{item.source&&<small>{item.source}:{item.line}:{item.column}</small>}<small>{item.userAgent}</small></div></article>) : <p className="admin-save-note">هنوز رخدادی در این مرورگر ثبت نشده است. پس از وقوع خطا یا رخداد عملکردی، گزارش در این بخش ظاهر می‌شود.</p>}</div>
  </section>;
}
