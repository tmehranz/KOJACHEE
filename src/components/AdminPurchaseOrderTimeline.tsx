import {useEffect,useState} from "react";
import {getPurchaseOrderTimeline,type PurchaseOrderEvent} from "../lib/adminProcurement";
const labels:Record<string,string>={draft:"پیش‌نویس",sent:"ارسال‌شده",partially_received:"دریافت جزئی",received:"دریافت کامل",cancelled:"لغوشده"};
export default function AdminPurchaseOrderTimeline({orderId}:{orderId:string}){
 const [events,setEvents]=useState<PurchaseOrderEvent[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{let live=true;getPurchaseOrderTimeline(orderId).then(rows=>{if(live)setEvents(rows);}).catch(e=>{if(live)setError(e instanceof Error?e.message:"خطا در دریافت تاریخچه سفارش");}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[orderId]);
 return <details className="admin-purchase-timeline"><summary>تاریخچه و پیگیری سفارش</summary>{loading?<small>در حال دریافت تاریخچه…</small>:error?<small role="alert">{error}</small>:events.length===0?<small>رویدادی ثبت نشده است.</small>:<ol>{events.map(e=><li key={e.id}><b>{e.event_type==="created"?"ایجاد سفارش":e.to_status?((e.from_status?labels[e.from_status]||e.from_status+" ← ":"")+ (labels[e.to_status]||e.to_status)):"رویداد سفارش"}</b><span>{e.note||""}</span><time>{new Date(e.created_at).toLocaleString("fa-IR")}</time></li>)}</ol>}</details>;
}
