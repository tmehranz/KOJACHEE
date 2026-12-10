import {useCallback,useEffect,useState} from "react";
import {getProcurementAlerts,type ProcurementAlert} from "../lib/adminProcurement";
const money=(v:number|null)=>v===null?"—":Math.round(v).toLocaleString("fa-IR")+" تومان";
const date=(v:string|null)=>v?new Date(v+"T00:00:00").toLocaleDateString("fa-IR"):"—";
const labels:Record<string,string>={supplier_price_increase:"افزایش قیمت پیشنهادی",overdue_delivery:"تأخیر در تحویل سفارش",purchase_price_above_last_cost:"قیمت پیشنهادی بالاتر از آخرین خرید"};
export default function AdminProcurementAlerts(){
 const [rows,setRows]=useState<ProcurementAlert[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const refresh=useCallback(async()=>{setLoading(true);setError("");try{setRows(await getProcurementAlerts());}catch(e){setError(e instanceof Error?e.message:"دریافت هشدارهای خرید ناموفق بود.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 const critical=rows.filter(x=>x.severity==="critical").length;
 return <section className="admin-procurement-alerts">
  <div className="admin-insights-heading"><div><span className="eyebrow">کنترل ریسک خرید</span><h4>هشدارهای عملیاتی تأمین</h4><p>هشدارها فقط از قیمت‌های ثبت‌شده، سوابق رسید انبار و موعد سفارش‌های واقعی استخراج می‌شوند.</p></div><button type="button" className="admin-secondary" onClick={()=>void refresh()} disabled={loading}>به‌روزرسانی</button></div>
  {error?<p className="admin-procurement-message is-error" role="alert">{error}</p>:<div className="admin-procurement-alert-summary"><span>کل هشدارها <b>{rows.length.toLocaleString("fa-IR")}</b></span><span>نیازمند اقدام فوری <b>{critical.toLocaleString("fa-IR")}</b></span><span>افزایش قیمت <b>{rows.filter(x=>x.alert_type!=="overdue_delivery").length.toLocaleString("fa-IR")}</b></span><span>تحویل عقب‌افتاده <b>{rows.filter(x=>x.alert_type==="overdue_delivery").length.toLocaleString("fa-IR")}</b></span></div>}
  {loading?<p className="admin-save-note">در حال بررسی سوابق خرید…</p>:!error&&rows.length===0?<p className="admin-save-note">در داده‌های فعلی هشدار قابل اثباتی وجود ندارد. با ثبت پیشنهادهای قیمت و رسیدهای واقعی، هشدارها به‌صورت خودکار فعال می‌شوند.</p>:!error&&<div className="admin-procurement-alert-list">{rows.map((row,i)=><article className={"admin-procurement-alert "+(row.severity==="critical"?"is-critical":"is-warning")} key={row.alert_type+row.entity_id+String(row.product_id)+i}>
   <div className="admin-procurement-alert-heading"><b>{labels[row.alert_type]||"هشدار خرید"}</b><span>{row.severity==="critical"?"فوری":"نیازمند بررسی"}</span></div>
   <p>{row.message}</p><div className="admin-procurement-alert-meta"><span><small>تأمین‌کننده</small><b>{row.supplier_name}</b></span>{row.product_name&&<span><small>کالا</small><b>{row.product_name}</b></span>}{row.change_percent!==null&&<span><small>تغییر قیمت</small><b>{row.change_percent>0?"+":""}{Number(row.change_percent).toLocaleString("fa-IR")}٪</b></span>}{row.days_overdue!==null&&<span><small>مدت تأخیر</small><b>{row.days_overdue.toLocaleString("fa-IR")} روز</b></span>}{row.amount_toman!==null&&<span><small>مبلغ / قیمت</small><b>{money(row.amount_toman)}</b></span>}{row.expected_at&&<span><small>موعد تحویل</small><b>{date(row.expected_at)}</b></span>}</div>
  </article>)}</div>}
  <p className="admin-save-note">آستانه هشدار افزایش قیمت در این نسخه ۱۰٪ نسبت به ثبت قبلی یا آخرین بهای خریدِ دریافت‌شده است؛ این هشدار پیشنهاد تصمیم خودکار نیست و نیازمند بررسی مدیر است.</p>
 </section>;
}
