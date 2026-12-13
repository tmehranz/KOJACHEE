import { useEffect, useState } from "react";
import { clearRuntimeIssues, readRuntimeIssues, type RuntimeIssue } from "../lib/runtime-monitor";
import { supabase } from "../lib/supabase";
type ServerIssue = { id:number; user_id:string; kind:string; message:string; source:string; line:number; column_number:number; route:string; user_agent:string; created_at:string };
export default function RuntimeErrorMonitor() {
  const [issues, setIssues] = useState<RuntimeIssue[]>([]);
  const [serverIssues, setServerIssues] = useState<ServerIssue[]>([]);
  const [serverNotice, setServerNotice] = useState("در حال دریافت گزارش‌های مرکزی…");
  const refresh = () => setIssues(readRuntimeIssues());
  const loadServerIssues = async () => {
    if (!supabase) { setServerNotice("اتصال پایگاه داده تنظیم نشده است."); return; }
    const { data, error } = await supabase.from("client_error_reports").select("id,user_id,kind,message,source,line,column_number,route,user_agent,created_at").order("created_at", { ascending: false }).limit(200);
    if (error) { setServerNotice("گزارش مرکزی در دسترس نیست یا سطح دسترسی مدیر تأیید نشد."); return; }
    setServerIssues((data ?? []) as ServerIssue[]);
    setServerNotice(data?.length ? "" : "هنوز گزارش خطای مرکزی ثبت نشده است.");
  };
  useEffect(() => { refresh(); void loadServerIssues(); const timer = window.setInterval(() => { refresh(); void loadServerIssues(); }, 30000); return () => window.clearInterval(timer); }, []);
  const clear = () => { if (window.confirm("گزارش‌های ذخیره‌شده روی همین دستگاه پاک شوند؟")) { clearRuntimeIssues(); refresh(); } };
  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(issues, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "kojachee-runtime-diagnostics.json"; link.click(); URL.revokeObjectURL(url);
  };
  const errors = issues.filter(item => item.kind === "error" || item.kind === "unhandledrejection");
  return <section className="admin-audit-center">
    <div className="admin-insights-heading"><div><span className="eyebrow">پایش مرورگر</span><h3>خطاها و سلامت اجرای برنامه</h3><p>گزارش‌های محلی روی همین مرورگر ذخیره می‌شوند. کاربران واردشده می‌توانند حداکثر ۲۰ رخداد در هر بار بارگذاری را به مخزن مرکزی امن ارسال کنند؛ مشاهده گزارش‌های مرکزی فقط برای مدیران مجاز است. متن فرم‌ها و داده‌های شخصی عمداً ثبت نمی‌شوند.</p></div><div className="admin-bulk-media-actions"><button className="admin-secondary" type="button" onClick={refresh}>به‌روزرسانی</button><button className="admin-secondary" type="button" onClick={exportLogs} disabled={!issues.length}>خروجی JSON</button><button className="admin-secondary danger" type="button" onClick={clear} disabled={!issues.length}>پاک‌سازی</button></div></div>
    <div className="admin-metric-grid"><article className="admin-metric-card"><span>کل رخدادهای ثبت‌شده</span><b>{issues.length.toLocaleString("fa-IR")}</b><small>حداکثر ۱۰۰ مورد اخیر</small></article><article className="admin-metric-card"><span>خطاهای JavaScript</span><b>{errors.length.toLocaleString("fa-IR")}</b><small>خطا و Promise مدیریت‌نشده</small></article><article className="admin-metric-card"><span>رخدادهای عملکرد/شبکه</span><b>{issues.length-errors.length}</b><small>LCP، جابه‌جایی چیدمان و اتصال</small></article><article className="admin-metric-card"><span>گزارش‌های مرکزی</span><b>{serverIssues.length.toLocaleString("fa-IR")}</b><small>آخرین ۲۰۰ گزارش قابل مشاهده</small></article></div>
    <div className="admin-product-list">{issues.length ? issues.map(item=><article className="admin-audit-row" key={item.id}><div><b>{item.kind} · {item.message}</b><small>{new Date(item.at).toLocaleString("fa-IR")} · مسیر: {item.route}</small>{item.source&&<small>{item.source}:{item.line}:{item.column}</small>}<small>{item.userAgent}</small></div></article>) : <p className="admin-save-note">هنوز رخدادی در این مرورگر ثبت نشده است. پس از وقوع خطا یا رخداد عملکردی، گزارش در این بخش ظاهر می‌شود.</p>}</div>
    <div className="admin-insights-heading"><div><h3>گزارش‌های مرکزی کاربران واردشده</h3><p>{serverNotice || "داده‌ها از پایگاه داده مرکزی خوانده می‌شوند."}</p></div><button className="admin-secondary" type="button" onClick={()=>void loadServerIssues()}>به‌روزرسانی مرکزی</button></div>
    <div className="admin-product-list">{serverIssues.length ? serverIssues.map(item=><article className="admin-audit-row" key={item.id}><div><b>{item.kind} · {item.message}</b><small>کاربر: {item.user_id.slice(0,8)}… · {new Date(item.created_at).toLocaleString("fa-IR")} · مسیر: {item.route}</small>{item.source&&<small>{item.source}:{item.line}:{item.column_number}</small>}<small>{item.user_agent}</small></div></article>) : <p className="admin-save-note">{serverNotice}</p>}</div>
  </section>;
}
