import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, CalendarDays, Heart, Minus, Mountain, Package, Plus, Route, ShoppingBag, ShieldCheck, Trash2, X } from "lucide-react";
import { destinations, products, toman } from "../data";
import { cancelPendingOrder, getMyOrders } from "../lib/adminData";
import { supabase } from "../lib/supabase";
export function DestinationModal({ destination, live, close, save, saved, plan }: { destination: typeof destinations[number]; live: boolean; close: () => void; save: () => void; saved: boolean; plan: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="destinationmodal" role="dialog" aria-modal="true" aria-label={"جزئیات " + destination.name} onClick={event => event.stopPropagation()}>
    <button className="modalclose" onClick={close} aria-label="بستن"><X/></button>
    {destination.image
      ? <img src={destination.image} alt={(destination.imageStatus === "provided" ? "چشم‌انداز " : "تصویر نمونه برای ") + destination.name} loading="lazy" decoding="async"/>
      : <div className="destination-modal-image-placeholder"><Mountain size={38}/><span>تصویر این مقصد هنوز ثبت نشده است</span></div>}
    <div className="modalcontent"><span className="eyebrow">{destination.tag} · {destination.province} · {live && destination.verificationStatus === "verified" ? "منبع بررسی‌شده" : live ? "اطلاعات منتشرشده" : "نمونه اولیه"}</span><h2>{destination.name}</h2><p>{destination.description}</p>
      <div className="destination-facts"><div><CalendarDays/><span><small>بهترین فصل پیشنهادی</small><b>{destination.bestSeason || "نیازمند بررسی"}</b></span></div><div><Route/><span><small>مدت بازدید پیشنهادی</small><b>{destination.duration || "وابسته به برنامه سفر"}</b></span></div><div><Mountain/><span><small>سطح فعالیت</small><b>{destination.difficulty || "نیازمند بررسی مسیر"}</b></span></div></div>
      {destination.verificationStatus === "verified" && <div className="destination-verification"><ShieldCheck size={16}/><span>اطلاعات این مقصد توسط کجاچی بررسی شده است.</span>{destination.sourceVerifiedAt && <small>آخرین بررسی: {new Date(destination.sourceVerifiedAt).toLocaleDateString("fa-IR")}</small>}</div>}
      {destination.officialSourceUrl && <a className="destination-source-link" href={destination.officialSourceUrl} target="_blank" rel="noopener noreferrer">مشاهده منبع رسمی اطلاعات <ArrowLeft size={14}/></a>}
      {destination.accessNotes && <div className="destination-note-card"><b>مسیر و دسترسی</b><p>{destination.accessNotes}</p></div>}
      {destination.safetyNotes && <div className="destination-note-card safety"><b>نکات ایمنی</b><p>{destination.safetyNotes}</p></div>}
      <div className="modal-actions"><button className="primary" onClick={plan}>افزودن به برنامه سفر <ArrowLeft size={16}/></button><button className="secondary-action" onClick={save}><Heart size={16} fill={saved ? "currentColor" : "none"}/>{saved ? "ذخیره شده" : "ذخیره مقصد"}</button></div>
      <small className="notice">{live ? "اطلاعات از کاتالوگ منتشرشده کجاچی دریافت شده است؛ پیش از سفر، وضعیت مسیر، دسترسی، شرایط جوی و محدودیت‌های محلی را بررسی کن." : "این مقصد از فهرست نمونه اولیه نمایش داده می‌شود و اطلاعات آن برای برنامه‌ریزی قطعی سفر تأیید نشده است."}</small>
    </div>
  </section></div>;
}

export function ProductModal({ product, live, available, close, add }: { product: typeof products[number]; live: boolean; available: boolean; close: () => void; add: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="productmodal" role="dialog" aria-modal="true" aria-label={"جزئیات " + product.name} onClick={event => event.stopPropagation()}>
    <button className="modalclose" onClick={close} aria-label="بستن"><X/></button>
    <div className="productmodal-visual">
      {product.image
        ? <img src={product.image} alt={(live ? "تصویر محصول " : "تصویر نمونه مشابه از ") + product.name} loading="lazy" decoding="async"/>
        : <div className="productmodal-image-placeholder"><Package size={38}/><span>تصویر این محصول ثبت نشده است</span></div>}
      <span className="productmodal-image-status">{live ? (product.image ? "تصویر ثبت‌شده" : "بدون تصویر") : "تصویر نمونه مشابه"}</span>
    </div>
    <div className="productmodal-content"><span className="eyebrow">{product.category} · {live ? "اطلاعات منتشرشده" : "نمونه اولیه"}</span><h2>{product.name}</h2><p>{product.description?.trim() || (live ? "توضیحات تکمیلی این کالا هنوز ثبت نشده است؛ پیش از خرید مشخصات فنی را از فروشنده استعلام کن." : "این کالا و اطلاعات آن نمونه اولیه است و برای سفارش واقعی تأیید نشده است.")}</p>
      {(product.brand || product.sku || product.barcode || product.unit) && <div className="productmodal-identifiers">{product.brand && <span><small>برند</small><b>{product.brand}</b></span>}{product.sku && <span><small>کد کالا</small><b>{product.sku}</b></span>}{product.barcode && <span><small>بارکد</small><b>{product.barcode}</b></span>}{product.unit && <span><small>واحد فروش</small><b>{product.unit}</b></span>}</div>}
      {live && <div className="productmodal-meta"><div><small>وضعیت موجودی</small><b>{available ? "موجود" : "ناموجود"}</b></div><div><small>هزینه پایه ارسال</small><b>{toman(product.shippingFeeToman ?? 0)}</b></div><div><small>هر واحد اضافه</small><b>{toman(product.shippingAdditionalUnitToman ?? 0)}</b></div></div>}
      <div className="productmodal-prices">{product.compareAtPrice && product.compareAtPrice > product.price && <del>{toman(product.compareAtPrice)}</del>}<strong className="product-price">{toman(product.price)}</strong></div><button className="primary" onClick={add} disabled={!live || !available}>{!live ? "نمونه · غیرقابل سفارش" : available ? "افزودن به سبد" : "ناموجود"} <ShoppingBag size={16}/></button><small className="notice">{!live ? "قیمت و تصویر این محصول نمونه‌اند و به معنی موجودی یا امکان ثبت سفارش واقعی نیستند." : available ? "ثبت سفارش به‌صورت پرداخت در محل انجام می‌شود؛ پرداخت آنلاین هنوز متصل نیست." : "موجودی این محصول در حال حاضر صفر است."}</small></div>
  </section></div>;
}

export function CartModal({ items, cart, live, shippingFee, change, total, checkout, close, clear }: { items: typeof products; cart: Record<number, number>; live: boolean; shippingFee: number; change: (id: number, delta: number) => void; total: number; checkout: () => void; close: () => void; clear: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="cartmodal" role="dialog" aria-modal="true" aria-label="سبد خرید" onClick={event => event.stopPropagation()}>
    <div className="cartmodalhead"><div><span className="eyebrow">مرور انتخاب‌ها</span><h2>سبد خرید شما</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
    {items.length ? <>{items.map(product => <article className="cartline" key={product.id}><div className="cartlineinfo"><b>{product.name}</b><small>{toman(product.price)} برای هر عدد</small><small>ارسال این کالا: {toman((product.shippingFeeToman ?? 0) + Math.max(0, (cart[product.id] || 0) - 1) * (product.shippingAdditionalUnitToman ?? 0))}</small></div><div className="qty"><button aria-label={"کاهش " + product.name} onClick={() => change(product.id, -1)}><Minus/></button><strong>{cart[product.id] || 0}</strong><button aria-label={"افزایش " + product.name} disabled={(cart[product.id] || 0) >= Math.min(product.stockQuantity ?? 0, 20)} onClick={() => change(product.id, 1)}><Plus/></button></div><b className="cartlinetotal">{toman(product.price * (cart[product.id] || 0))}</b></article>)}
      <div className="cartmodalfoot"><div><small>جمع کالاها</small><strong>{toman(total)}</strong></div><button className="secondary-action" onClick={clear}><Trash2 size={16}/>پاک‌کردن سبد</button></div><div className="checkout-summary"><div><span>هزینه ارسال محاسبه‌شده</span><b>{toman(shippingFee)}</b></div><div className="checkout-total"><span>جمع کل با ارسال</span><b>{toman(total+shippingFee)}</b></div></div>
      {live && items.length > 0 && <button className="primary checkout-start" type="button" onClick={checkout} >ادامه و ثبت سفارش پرداخت در محل <ArrowLeft size={16}/></button>}
    </> : <div className="empty">سبد خرید خالی است.</div>}
    <p className="notice">{!live ? "این سبد فقط برای مرور انتخاب‌هاست و امکان ثبت سفارش ندارد." : "هزینه ارسال بر اساس تعرفه هر محصول و تعداد آن محاسبه شده است. مبلغ نهایی در سرور دوباره بررسی می‌شود."}</p>
  </section></div>;
}
export function CheckoutModal({ items, cart, shippingFee, close, onSuccess }: { items: typeof products; cart: Record<number, number>; shippingFee: number; close: () => void; onSuccess: (orderNumber: string) => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!supabase) { setMessage("اتصال حساب کاربری در دسترس نیست."); return; }
    let active = true;
    supabase.auth.getSession().then(({data}) => { if (active) setSession(data.session); });
    const {data: listener} = supabase.auth.onAuthStateChange((_event, next) => { if (active) setSession(next); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  const authenticate = async () => {
    if (!supabase || busy) return;
    if (!email.trim() || !password || (authMode === "signup" && password.length < 10)) { setMessage(authMode === "signup" ? "ایمیل معتبر و رمز عبور حداقل ۱۰ نویسه‌ای وارد کن." : "ایمیل و رمز عبور را وارد کن."); return; }
    if (authMode === "signup" && recipientName.trim().length < 2) { setMessage("برای ساخت حساب، نام تحویل‌گیرنده را وارد کن."); return; }
    setBusy(true); setMessage("");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:recipientName.trim()}}})
      : await supabase.auth.signInWithPassword({email:email.trim(),password});
    setBusy(false);
    if (result.error) { setMessage("ورود یا ساخت حساب ناموفق بود: "+result.error.message); return; }
    if (authMode === "signup" && !result.data.session) {
      setMessage("حساب ایجاد شد. ابتدا ایمیل را تأیید کن، سپس با همان اطلاعات وارد شو.");
      setAuthMode("signin");
      return;
    }
    setSession(result.data.session);
    setPassword("");
    setMessage("حساب کاربری با موفقیت تأیید شد؛ اکنون سفارش را ثبت کن.");
  };
  const placeOrder = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || busy) return;
    if (!session?.user) { setMessage("ابتدا وارد حساب کاربری شو یا حساب جدید بساز."); return; }
    if (!Number.isSafeInteger(shippingFee) || shippingFee < 0) { setMessage("هزینه ارسال محاسبه‌شده معتبر نیست؛ سبد را تازه‌سازی کن."); return; }
    if (!recipientName.trim() || !phone.trim() || address.trim().length < 10) { setMessage("نام تحویل‌گیرنده، شماره تماس و نشانی کامل را وارد کن."); return; }
    const orderItems = items.map(product => ({product_id:product.dbId,quantity:cart[product.id] || 0}));
    if (orderItems.some(item => !item.product_id || item.quantity < 1)) { setMessage("اطلاعات یکی از کالاها برای ثبت سفارش کامل نیست؛ سبد را تازه‌سازی کن."); return; }
    setBusy(true); setMessage("");
    const {data,error} = await supabase.rpc("create_cod_order",{
      p_items:orderItems,
      p_shipping_address:{recipient_name:recipientName.trim(),phone:phone.trim(),address:address.trim()},
      p_customer_note:note.trim() || null
    });
    setBusy(false);
    if (error) { setMessage("ثبت سفارش انجام نشد: "+error.message); return; }
    const first = Array.isArray(data) ? data[0] : data;
    onSuccess(String(first?.order_number ?? "ثبت‌شده"));
  };
  const fee = shippingFee;
  const goodsTotal = items.reduce((sum,p)=>sum+p.price*(cart[p.id]||0),0);
  return <div className="modalback" role="presentation" onClick={close}>
    <section className="cartmodal checkoutmodal" role="dialog" aria-modal="true" aria-label="ثبت سفارش پرداخت در محل" onClick={event => event.stopPropagation()}>
      <div className="cartmodalhead"><div><span className="eyebrow">تکمیل سفارش</span><h2>نشانی و اطلاعات تحویل</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
      <form className="checkout-form" onSubmit={placeOrder}>
        {!session && <div className="checkout-auth">
          <div className="auth-mode-tabs"><button type="button" className={authMode==="signin"?"active":""} onClick={()=>setAuthMode("signin")}>ورود</button><button type="button" className={authMode==="signup"?"active":""} onClick={()=>setAuthMode("signup")}>ساخت حساب</button></div>
          <label>ایمیل<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
          <label>رمز عبور<input type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} minLength={authMode==="signup"?10:undefined} value={password} onChange={event=>setPassword(event.target.value)} required/></label>
          <button className="secondary-action" type="button" onClick={()=>void authenticate()} disabled={busy}>{busy?"در حال بررسی…":authMode==="signup"?"ساخت حساب و ورود":"ورود به حساب"}</button>
        </div>}
        {session && <p className="notice">وارد حساب کاربری هستی. سفارش به نام همین حساب ثبت می‌شود.</p>}
        <label>نام تحویل‌گیرنده<input value={recipientName} onChange={event=>setRecipientName(event.target.value)} minLength={2} maxLength={100} required/></label>
        <label>شماره تماس<input type="tel" inputMode="tel" value={phone} onChange={event=>setPhone(event.target.value)} minLength={8} maxLength={20} required/></label>
        <label>نشانی کامل<textarea value={address} onChange={event=>setAddress(event.target.value)} minLength={10} maxLength={1000} rows={3} required/></label>
        <label>توضیحات سفارش (اختیاری)<textarea value={note} onChange={event=>setNote(event.target.value)} maxLength={1000} rows={2}/></label>
        <div className="checkout-summary"><div><span>جمع کالاها</span><b>{toman(goodsTotal)}</b></div><div><span>هزینه ارسال (محاسبه‌شده از تعرفه کالاها)</span><b>{toman(fee)}</b></div><div className="checkout-total"><span>مبلغ قابل پرداخت در محل</span><b>{toman(goodsTotal+fee)}</b></div></div>
        {message && <p className="auth-message" role="alert">{message}</p>}
        <button className="primary" type="submit" disabled={busy || !session || !items.length}>{busy?"در حال ثبت سفارش…":"ثبت سفارش و پرداخت در محل"}</button>
        <small className="notice">درگاه پرداخت آنلاین هنوز متصل نیست. ثبت سفارش پس از بررسی موجودی سرور انجام می‌شود.</small>
      </form>
    </section>
  </div>;
}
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
    if(!supabase||!email.trim()){setMessage("ابتدا ایمیل حساب را وارد کن.");return;}
    setBusy(true);const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+window.location.pathname});setBusy(false);
    setMessage(error?"ارسال لینک بازیابی ناموفق بود: "+error.message:"اگر این ایمیل حساب داشته باشد، لینک بازیابی برای آن ارسال می‌شود.");
  };
  const logout=async()=>{if(!supabase)return;setBusy(true);const {error}=await supabase.auth.signOut();setBusy(false);if(error)setMessage(error.message);else{setSession(null);setOrders([]);setMessage("از حساب خارج شدی.");}};
  const cancelOrder=async(id:string)=>{
    if(!window.confirm("این سفارش لغو شود و موجودی کالاها به انبار بازگردد؟"))return;
    setBusy(true);setMessage("");
    try{await cancelPendingOrder(id);setMessage("سفارش لغو شد و موجودی کالاها بازگردانده شد.");setOrders(await getMyOrders() as Array<Record<string,any>>);}
    catch(error){setMessage(error instanceof Error?error.message:"لغو سفارش ناموفق بود.");}
    finally{setBusy(false);}
  };
  const statusLabels:Record<string,string>={pending:"در انتظار بررسی",confirmed:"تأییدشده",processing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده",cancelled:"لغوشده",refunded:"مرجوع‌شده"};
  return <div className="modalback" role="presentation" onClick={close}>
    <section id="kojachee-customer-account" className="cartmodal accountmodal" role="dialog" aria-modal="true" aria-label="حساب کاربری کجاچی" onClick={event=>event.stopPropagation()}>
      <div className="cartmodalhead"><div><span className="eyebrow">حساب کاربری</span><h2>{session?"سفارش‌های من":"ورود یا ساخت حساب"}</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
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
export function ModuleModal({ module, close }: { module: { name: string; text: string; status: string }; close: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="modulemodal" role="dialog" aria-modal="true" aria-label={module.name} onClick={event => event.stopPropagation()}><button className="modalclose" onClick={close} aria-label="بستن"><X/></button><span className="eyebrow">ماژول مدیریت · {module.status}</span><h2>{module.name}</h2><p>{module.text}</p><p className="notice">وجود زیرساخت به معنی وجود داده عملیاتی واقعی نیست. برای عرضه عمومی، اطلاعات واقعی، مجوزها و سناریوهای کاری این بخش باید تکمیل و آزمایش شوند.</p><button className="primary" onClick={close}>متوجه شدم</button></section></div>;
}
