import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { X } from "lucide-react";
import { cancelPendingOrder, getMyOrders } from "../lib/adminData";
import { supabase } from "../lib/supabase";

export function CustomerAccountModal({close}:{close:()=>void}) {
  const [session,setSession]=useState<Session|null>(null);
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [fullName,setFullName]=useState("");
  const [mode,setMode]=useState<"signin"|"signup">("signin");
  const [orders,setOrders]=useState<Array<Record<string,any>>>([]);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(false);
  const [message,setMessage]=useState("");
  const dialogRef=useRef<HTMLElement|null>(null);
  const closeRef=useRef(close);
  closeRef.current=close;
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const focusable=()=>Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex='-1'])")||[]).filter(element=>element.offsetParent!==null);
    const items=focusable();
    (items.find(element=>element instanceof HTMLInputElement)||items[0])?.focus();
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){event.preventDefault();closeRef.current();return;}
      if(event.key!=="Tab")return;
      const current=focusable();if(!current.length)return;
      const first=current[0],last=current[current.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    };
    document.addEventListener("keydown",onKeyDown);
    return()=>{document.removeEventListener("keydown",onKeyDown);previous?.focus();};
  },[]);
  useEffect(()=>{
    if(!supabase){setMessage("اتصال امن حساب کاربری هنوز پیکربندی نشده است؛ فرم در دسترس است اما ورود تا اتصال سرویس فعال نمی‌شود.");return;}
    let active=true;
    void supabase.auth.getSession().then(({data,error})=>{
      if(!active)return;
      if(error)setMessage("بازیابی نشست ناموفق بود: "+error.message);
      setSession(data.session);
    }).catch(error=>{if(active)setMessage(error instanceof Error?error.message:"بازیابی نشست ناموفق بود.");});
    const {data:listener}=supabase.auth.onAuthStateChange((_event,next)=>{if(active)setSession(next);});
    return()=>{active=false;listener.subscription.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(!session){setOrders([]);return;}
    let active=true;setLoading(true);
    void getMyOrders().then(rows=>{if(active)setOrders(rows as Array<Record<string,any>>);})
      .catch(error=>{if(active)setMessage(error instanceof Error?error.message:"بارگذاری سفارش‌ها ناموفق بود.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[session]);
  const authenticate=async()=>{
    if(busy)return;
    if(!supabase){setMessage("سرویس ورود هنوز پیکربندی نشده است. بازشدن پنجره حساب مستقل از این اتصال است.");return;}
    if(!email.trim()||!password||(mode==="signup"&&password.length<10)){setMessage(mode==="signup"?"ایمیل معتبر و رمز عبور حداقل ۱۰ نویسه‌ای وارد کن.":"ایمیل و رمز عبور را وارد کن.");return;}
    if(mode==="signup"&&fullName.trim().length<2){setMessage("نام و نام خانوادگی را وارد کن.");return;}
    setBusy(true);setMessage("");
    try{
      const result=mode==="signup"
        ? await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:fullName.trim()}}})
        : await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(result.error){setMessage("ورود یا ساخت حساب ناموفق بود: "+result.error.message);return;}
      if(mode==="signup"&&!result.data.session){setMessage("حساب ایجاد شد؛ ایمیل را تأیید کن و سپس وارد شو.");setMode("signin");return;}
      setSession(result.data.session);setPassword("");setMessage("با موفقیت وارد شدی.");
    }catch(error){setMessage("ارتباط با سرویس حساب ناموفق بود: "+(error instanceof Error?error.message:"خطای ناشناخته"));}
    finally{setBusy(false);}
  };
  const resetPassword=async()=>{
    if(busy)return;
    if(!supabase||!email.trim()){setMessage("ابتدا ایمیل حساب را وارد کن.");return;}
    setBusy(true);setMessage("");
    try{
      const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+window.location.pathname});
      setMessage(error?"ارسال لینک بازیابی ناموفق بود: "+error.message:"اگر این ایمیل حساب داشته باشد، لینک بازیابی برای آن ارسال می‌شود.");
    }catch(error){setMessage("ارتباط برای بازیابی رمز برقرار نشد: "+(error instanceof Error?error.message:"خطای ناشناخته"));}
    finally{setBusy(false);}
  };
  const logout=async()=>{
    if(!supabase||busy)return;
    setBusy(true);setMessage("");
    try{
      const {error}=await supabase.auth.signOut();
      if(error){setMessage("خروج از حساب ناموفق بود: "+error.message);return;}
      setSession(null);setOrders([]);setPassword("");setMessage("از حساب خارج شدی.");
    }catch(error){setMessage("ارتباط برای خروج از حساب برقرار نشد: "+(error instanceof Error?error.message:"خطای ناشناخته"));}
    finally{setBusy(false);}
  };
  const cancelOrder=async(id:string)=>{
    if(!window.confirm("این سفارش لغو شود و موجودی کالاها به انبار بازگردد؟"))return;
    setBusy(true);setMessage("");
    try{await cancelPendingOrder(id);setMessage("سفارش لغو شد و موجودی کالاها بازگردانده شد.");setOrders(await getMyOrders() as Array<Record<string,any>>);}
    catch(error){setMessage(error instanceof Error?error.message:"لغو سفارش ناموفق بود.");}
    finally{setBusy(false);}
  };
  const statusLabels:Record<string,string>={pending:"در انتظار بررسی",confirmed:"تأییدشده",processing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده",cancelled:"لغوشده",refunded:"مرجوع‌شده"};
  return <div className="modalback" role="presentation" onClick={close}>
    <section ref={dialogRef} id="kojachee-customer-account" className="cartmodal accountmodal" role="dialog" aria-modal="true" aria-labelledby="kojachee-account-title" onClick={event=>event.stopPropagation()}>
      <div className="cartmodalhead"><div><span className="eyebrow">حساب کاربری</span><h2 id="kojachee-account-title">{session?"سفارش‌های من":"ورود یا ساخت حساب"}</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
      {!session?<form className="checkout-form" onSubmit={event=>{event.preventDefault();void authenticate();}}>
        <div className="auth-mode-tabs"><button type="button" className={mode==="signin"?"active":""} onClick={()=>setMode("signin")}>ورود</button><button type="button" className={mode==="signup"?"active":""} onClick={()=>setMode("signup")}>ساخت حساب</button></div>
        {mode==="signup"&&<label>نام و نام خانوادگی<input value={fullName} onChange={event=>setFullName(event.target.value)} minLength={2} maxLength={100} required/></label>}
        <label>ایمیل<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
        <label>رمز عبور<input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} minLength={mode==="signup"?10:undefined} value={password} onChange={event=>setPassword(event.target.value)} required/></label>
        <button className="primary" type="submit" disabled={busy}>{busy?"در حال بررسی…":mode==="signup"?"ساخت حساب":"ورود"}</button>
        {mode==="signin"&&<button className="textbtn" type="button" onClick={()=>void resetPassword()} disabled={busy}>فراموشی رمز عبور</button>}
      </form>:<>
        <div className="account-session"><span>{session.user.email}</span><button className="admin-secondary" type="button" onClick={()=>void logout()} disabled={busy}>خروج از حساب</button></div>
        {loading?<div className="empty">در حال دریافت سفارش‌ها…</div>:orders.length===0?<div className="empty">هنوز سفارشی برای این حساب ثبت نشده است.</div>:<div className="account-orders">{orders.map(order=><article className="account-order" key={order.id}>
          <div className="account-order-head"><b>سفارش #{new Intl.NumberFormat("fa-IR").format(order.order_number)}</b><span>{statusLabels[order.status]||order.status}</span></div>
          <small>{new Date(order.created_at).toLocaleString("fa-IR")}</small>
          <div className="account-order-items">{(order.order_items||[]).map((item:any)=><span key={item.id}>{item.product_name_snapshot} × {new Intl.NumberFormat("fa-IR").format(item.quantity)}</span>)}</div>
          <strong>{new Intl.NumberFormat("fa-IR").format(order.total_toman)} تومان</strong>
          {order.status==="pending"&&<button className="admin-secondary" type="button" disabled={busy} onClick={()=>void cancelOrder(order.id)}>لغو سفارش</button>}
        </article>)}</div>}
      </>}
      {message&&<p className="auth-message" role="alert">{message}</p>}
    </section>
  </div>;
}
