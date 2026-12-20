import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, CalendarDays, Heart, Minus, Mountain, Package, Plus, Route, ShoppingBag, ShieldCheck, Trash2, X, Star, Store, Film, MessageCircle } from "lucide-react";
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

export function ProductModal({ product, live, available, canAdd, close, add }: { product: typeof products[number] & {isDemo?:boolean}; live: boolean; available: boolean; canAdd: boolean; close: () => void; add: () => void }) {
  const media=product.media?.length?product.media:product.image?[{id:"cover",mediaType:"image" as const,url:product.image,altText:product.name,isPrimary:true,sortOrder:0}]:[];
  const [activeMedia,setActiveMedia]=useState(Math.max(0,media.findIndex(item=>item.isPrimary)));
  const [reviews,setReviews]=useState<Array<{id:string;rating:number;title:string;body:string;created_at:string;verified_purchase:boolean}>>([]);
  const [eligibleOrderItems,setEligibleOrderItems]=useState<Array<{id:string;order_number:number}>>([]);
  const [reviewOrderItemId,setReviewOrderItemId]=useState("");
  const [rating,setRating]=useState(5),[reviewTitle,setReviewTitle]=useState(""),[reviewBody,setReviewBody]=useState("");
  const [reviewBusy,setReviewBusy]=useState(false),[reviewMessage,setReviewMessage]=useState(""),[reviewsLoading,setReviewsLoading]=useState(false);
  const [questions,setQuestions]=useState<Array<{id:string;question:string;answer:string|null;created_at:string;answered_at:string|null}>>([]);
  const [questionText,setQuestionText]=useState("");
  const [questionBusy,setQuestionBusy]=useState(false),[questionMessage,setQuestionMessage]=useState(""),[questionsLoading,setQuestionsLoading]=useState(false);
  const [priceAlert,setPriceAlert]=useState<{id:string;target_price_toman:number;is_active:boolean;triggered_at:string|null;triggered_price_toman:number|null}|null>(null);
  const [targetPrice,setTargetPrice]=useState("");
  const [priceAlertBusy,setPriceAlertBusy]=useState(false),[priceAlertMessage,setPriceAlertMessage]=useState("");
  useEffect(()=>{
    setActiveMedia(Math.max(0,media.findIndex(item=>item.isPrimary)));
    if(!live||!product.dbId||!supabase){setReviews([]);return;}
    let active=true;setReviewsLoading(true);
    void supabase.from("product_reviews").select("id,rating,title,body,created_at,verified_purchase").eq("product_id",product.dbId).eq("status","approved").order("created_at",{ascending:false}).limit(30)
      .then(({data,error})=>{if(active){if(error)setReviewMessage("دریافت نظرات ناموفق بود.");else setReviews((data||[]) as typeof reviews);setReviewsLoading(false);}},()=>{if(active)setReviewsLoading(false);});
    return()=>{active=false;};
  },[product.dbId,live]);
  useEffect(()=>{
    if(!live||!product.dbId||!supabase){setEligibleOrderItems([]);setReviewOrderItemId("");return;}
    let active=true;
    void (async()=>{
      const {data:userData,error:userError}=await supabase.auth.getUser();
      if(userError)throw userError;
      if(!userData.user){if(active)setEligibleOrderItems([]);return;}
      const {data,error}=await supabase.from("order_items")
        .select("id,orders!inner(order_number,status,payment_status,user_id)")
        .eq("product_id",product.dbId)
        .eq("orders.user_id",userData.user.id)
        .eq("orders.status","delivered")
        .eq("orders.payment_status","paid")
        .or("seller_store_id.is.null,seller_status.eq.delivered");
      if(error)throw error;
      const rows=(data||[]) as Array<{id:string;orders:Array<{order_number:number}>|null}>;
      if(active)setEligibleOrderItems(rows.map(item=>({id:item.id,order_number:Number(item.orders?.[0]?.order_number||0)})).filter(item=>item.order_number>0));
    })().catch(()=>{if(active)setEligibleOrderItems([]);});
    return()=>{active=false;};
  },[product.dbId,live]);
  useEffect(()=>{
    if(!live||!product.dbId||!supabase){setQuestions([]);return;}
    let active=true;setQuestionsLoading(true);
    void supabase.from("product_questions").select("id,question,answer,created_at,answered_at").eq("product_id",product.dbId).eq("status","approved").order("created_at",{ascending:false}).limit(30)
      .then(({data,error})=>{if(active){if(error)setQuestionMessage("دریافت پرسش‌ها ناموفق بود.");else setQuestions((data||[]) as typeof questions);setQuestionsLoading(false);}},()=>{if(active)setQuestionsLoading(false);});
    return()=>{active=false;};
  },[product.dbId,live]);
  useEffect(()=>{
    if(!live||!product.dbId||!supabase){setPriceAlert(null);return;}
    let active=true;
    void (async()=>{
      const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;
      if(!userData.user){if(active)setPriceAlert(null);return;}
      const {data,error}=await supabase.from("user_product_price_alerts").select("id,target_price_toman,is_active,triggered_at,triggered_price_toman").eq("user_id",userData.user.id).eq("product_id",product.dbId).maybeSingle();
      if(error)throw error;
      if(active){setPriceAlert(data as typeof priceAlert);setTargetPrice(data?String(data.target_price_toman):"");}
    })().catch(()=>{if(active)setPriceAlertMessage("دریافت وضعیت پیگیری قیمت ناموفق بود.");});
    return()=>{active=false;};
  },[product.dbId,live]);
  const average=reviews.length?reviews.reduce((sum,item)=>sum+item.rating,0)/reviews.length:0;
  const submitReview=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||!product.dbId||reviewBusy)return;
    if(reviewBody.trim().length<5){setReviewMessage("متن نظر باید حداقل ۵ نویسه باشد.");return;}
    setReviewBusy(true);setReviewMessage("");
    try{
      const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;
      if(!userData.user){setReviewMessage("برای ثبت نظر ابتدا از بخش «حساب من» وارد شو.");return;}
      const {error}=await supabase.from("product_reviews").insert({product_id:product.dbId,user_id:userData.user.id,rating,title:reviewTitle.trim(),body:reviewBody.trim(),status:"pending",order_item_id:reviewOrderItemId||null});
      if(error)throw error;
      setReviewTitle("");setReviewBody("");setRating(5);setReviewOrderItemId("");setReviewMessage(reviewOrderItemId?"نظر با مدرک سفارش تحویل‌شده ثبت شد و پس از بررسی منتشر می‌شود.":"نظر ثبت شد و پس از بررسی منتشر می‌شود.");
    }catch(error){setReviewMessage(error instanceof Error&&error.message.includes("duplicate")?"برای این محصول قبلاً نظر ثبت کرده‌ای.":"ثبت نظر ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
    finally{setReviewBusy(false);}
  };
  const submitQuestion=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||!product.dbId||questionBusy)return;
    if(questionText.trim().length<5){setQuestionMessage("متن پرسش باید حداقل ۵ نویسه باشد.");return;}
    setQuestionBusy(true);setQuestionMessage("");
    try{
      const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;
      if(!userData.user){setQuestionMessage("برای ثبت پرسش ابتدا از بخش «حساب من» وارد شو.");return;}
      const {error}=await supabase.from("product_questions").insert({product_id:product.dbId,user_id:userData.user.id,question:questionText.trim(),status:"pending"});
      if(error)throw error;
      setQuestionText("");setQuestionMessage("پرسش ثبت شد و پس از بررسی منتشر می‌شود.");
    }catch(error){setQuestionMessage("ثبت پرسش ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
    finally{setQuestionBusy(false);}
  };
  const savePriceAlert=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||!product.dbId||priceAlertBusy)return;
    const target=Number(targetPrice);
    if(!Number.isSafeInteger(target)||target<=0){setPriceAlertMessage("قیمت هدف باید یک عدد صحیح بزرگ‌تر از صفر باشد.");return;}
    setPriceAlertBusy(true);setPriceAlertMessage("");
    try{
      const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;
      if(!userData.user){setPriceAlertMessage("برای پیگیری قیمت ابتدا از بخش «حساب من» وارد شو.");return;}
      const {data,error}=await supabase.from("user_product_price_alerts").upsert({user_id:userData.user.id,product_id:product.dbId,target_price_toman:target,is_active:true,triggered_at:null,triggered_price_toman:null},{onConflict:"user_id,product_id"}).select("id,target_price_toman,is_active,triggered_at,triggered_price_toman").single();
      if(error)throw error;
      setPriceAlert(data as typeof priceAlert);setPriceAlertMessage(data.triggered_at?"قیمت فعلی همین حالا به محدوده هدف رسیده است.":"پیگیری قیمت برای این کالا فعال شد.");
    }catch(error){setPriceAlertMessage("ثبت پیگیری قیمت ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
    finally{setPriceAlertBusy(false);}
  };
  const removePriceAlert=async()=>{
    if(!supabase||!priceAlert||priceAlertBusy)return;setPriceAlertBusy(true);setPriceAlertMessage("");
    try{const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;if(!userData.user)throw new Error("برای ادامه وارد حساب کاربری شو.");
      const {error}=await supabase.from("user_product_price_alerts").delete().eq("id",priceAlert.id).eq("user_id",userData.user.id);if(error)throw error;setPriceAlert(null);setTargetPrice("");setPriceAlertMessage("پیگیری قیمت حذف شد.");
    }catch(error){setPriceAlertMessage("حذف پیگیری قیمت ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
    finally{setPriceAlertBusy(false);}
  };
  const selected=media[activeMedia];
  const specifications=product.specifications||[];
  return <div className="modalback" role="presentation" onClick={close}><section className="productmodal productmodal-marketplace" role="dialog" aria-modal="true" aria-label={"جزئیات "+product.name} onClick={event=>event.stopPropagation()}>
    <button className="modalclose" onClick={close} aria-label="بستن"><X/></button>
    <div className="productmodal-visual product-gallery-main">
      {selected?.mediaType==="video"?<video src={selected.url} controls playsInline preload="metadata" aria-label={"ویدئوی "+product.name}/>:selected?.url?<img src={selected.url} alt={(live ? "تصویر محصول " : "تصویر نمونه مشابه از ") + product.name} loading="lazy" decoding="async"/>:<div className="productmodal-image-placeholder"><Package size={38}/><span>تصویر این محصول ثبت نشده است</span></div>}
      <span className="productmodal-image-status">{live?(selected?.mediaType==="video"?"ویدئوی محصول":selected?"تصویر ثبت‌شده":"بدون تصویر"):"تصویر نمونه مشابه"}</span>
    </div>
    {media.length>1&&<div className="product-gallery-thumbs" aria-label="گالری عکس و ویدئو">{media.map((item,index)=><button type="button" key={item.id} className={activeMedia===index?"active":""} onClick={()=>setActiveMedia(index)} aria-label={(item.mediaType==="video"?"ویدئو ":"تصویر ")+(index+1)}>{item.mediaType==="video"?<><video src={item.url+"#t=0.1"} muted playsInline preload="metadata"/><Film size={14}/></>:<img src={item.url} alt={item.altText||product.name} loading="lazy" decoding="async"/>}</button>)}</div>}
    <div className="productmodal-content"><span className="eyebrow">{product.category} · {product.isDemo?"محصول آزمایشی · غیرقابل سفارش":live?"اطلاعات منتشرشده":"نمونه اولیه"}</span><h2>{product.name}</h2>
      {product.seller&&<div className="product-seller-chip"><Store size={15}/><span>عرضه‌کننده: <b>{product.seller.storeName}</b> · برند {product.seller.brandName}</span></div>}
      {reviews.length>0&&<div className="product-review-summary"><span className="review-stars">{Array.from({length:5},(_,i)=><Star key={i} size={15} fill={i<Math.round(average)?"currentColor":"none"}/>)}</span><b>{average.toFixed(1)}</b><small>از {reviews.length.toLocaleString("fa-IR")} نظر</small></div>}
      <p>{product.description?.trim()||(live?"توضیحات تکمیلی این کالا هنوز ثبت نشده است؛ پیش از خرید مشخصات فنی را از فروشنده استعلام کن.":"این کالا و اطلاعات آن نمونه اولیه است و برای سفارش واقعی تأیید نشده است.")}</p>
      {(product.brand||product.sku||product.barcode||product.unit)&&<div className="productmodal-identifiers">{product.brand&&<span><small>برند</small><b>{product.brand}</b></span>}{product.sku&&<span><small>کد کالا</small><b>{product.sku}</b></span>}{product.barcode&&<span><small>بارکد</small><b>{product.barcode}</b></span>}{product.unit&&<span><small>واحد فروش</small><b>{product.unit}</b></span>}</div>}
      {specifications.length>0&&<section className="product-specifications"><h3>مشخصات فنی</h3><dl>{[...specifications].sort((a,b)=>a.sortOrder-b.sortOrder).map((spec,index)=><div key={spec.id||index}><dt>{spec.label}</dt><dd>{spec.value}</dd></div>)}</dl></section>}
      {live&&!product.isDemo&&<div className="productmodal-meta"><div><small>وضعیت موجودی</small><b>{available?"موجود":"ناموجود"}</b></div><div><small>هزینه پایه ارسال</small><b>{toman(product.shippingFeeToman??0)}</b></div><div><small>هر واحد اضافه</small><b>{toman(product.shippingAdditionalUnitToman??0)}</b></div></div>}
      <div className="productmodal-prices">{product.isDemo?<strong className="product-price">قیمت آزمایشی</strong>:<>{product.compareAtPrice && product.compareAtPrice > product.price && <del>{toman(product.compareAtPrice)}</del>}<strong className="product-price">{toman(product.price)}</strong></>}</div>
      <button className="primary" onClick={add} disabled={Boolean(product.isDemo) || !live || !available || !canAdd}>{product.isDemo?"محصول آزمایشی · غیرقابل سفارش":!live?"نمونه · غیرقابل سفارش":!available?"ناموجود":canAdd?"افزودن به سبد":"سقف خرید تکمیل شده"} <ShoppingBag size={16}/></button>
      <small className="notice">{product.isDemo?"این رکورد برای نمایش و بررسی کاتالوگ است؛ قیمت، تصویر و موجودی آن تأیید تجاری نشده و امکان سفارش ندارد.":!live?"قیمت و تصویر این محصول نمونه‌اند و به معنی موجودی یا امکان ثبت سفارش واقعی نیستند.":available?"پرداخت در محل یا پرداخت آنلاین (در صورت فعال بودن درگاه) قابل انتخاب است.":"موجودی این محصول در حال حاضر صفر است."}</small>
      <section className="product-reviews"><div className="product-reviews-heading"><h3>نظر خریداران</h3><span>{reviews.length.toLocaleString("fa-IR")} نظر تأییدشده</span></div>
        {reviewsLoading?<small>در حال دریافت نظرات…</small>:reviews.length===0?<p className="product-reviews-empty">هنوز نظری برای این محصول منتشر نشده است. اولین نفری باش که تجربه‌اش را ثبت می‌کند.</p>:<div className="product-review-list">{reviews.map(item=><article key={item.id}><div className="product-review-line"><b>{item.title||"نظر کاربر"}</b>{item.verified_purchase&&<small className="review-verified-purchase"><ShieldCheck size={12}/> خرید تأییدشده</small>}<span className="review-stars">{Array.from({length:5},(_,i)=><Star key={i} size={12} fill={i<item.rating?"currentColor":"none"}/>)}</span></div><p>{item.body}</p><small>{new Date(item.created_at).toLocaleDateString("fa-IR")}</small></article>)}</div>}
        {live&&product.dbId&&!product.isDemo&&<form className="product-review-form" onSubmit={submitReview}><b>تجربه‌ات را ثبت کن</b>{eligibleOrderItems.length>0&&<label>سفارش تحویل‌شده برای تأیید خرید<select value={reviewOrderItemId} onChange={event=>setReviewOrderItemId(event.target.value)}><option value="">بدون اتصال سفارش</option>{eligibleOrderItems.map(item=><option key={item.id} value={item.id}>سفارش #{item.order_number.toLocaleString("fa-IR")}</option>)}</select></label>}
          <label>امتیاز شما<div className="review-rating-picker">{[1,2,3,4,5].map(value=><button type="button" key={value} onClick={()=>setRating(value)} aria-label={value+" ستاره"} className={value<=rating?"selected":""}><Star size={21} fill={value<=rating?"currentColor":"none"}/></button>)}</div></label><label>عنوان نظر<input value={reviewTitle} onChange={e=>setReviewTitle(e.target.value)} maxLength={120} placeholder="خلاصه تجربه شما"/></label><label>متن نظر<textarea rows={3} value={reviewBody} onChange={e=>setReviewBody(e.target.value)} minLength={5} maxLength={2000} required placeholder="کیفیت، کاربرد و تجربه استفاده از محصول…"/></label><button className="secondary-action" type="submit" disabled={reviewBusy}>{reviewBusy?"در حال ثبت…":"ارسال نظر برای بررسی"}</button>{reviewMessage&&<small role="status">{reviewMessage}</small>}</form>}
      </section>
      {live&&product.dbId&&!product.isDemo&&<section className="product-price-alert"><div><b>پیگیری قیمت هدف</b><small>اگر قیمت ثبت‌شده محصول به قیمت هدف برسد، وضعیت هشدار در حساب شما ثبت می‌شود.</small></div>{priceAlert?.triggered_at&&<p className="price-alert-triggered">قیمت به هدف رسید · {toman(Number(priceAlert.triggered_price_toman||0))}</p>}<form onSubmit={savePriceAlert}><label>قیمت هدف (تومان)<input type="number" min="1" step="1" value={targetPrice} onChange={e=>setTargetPrice(e.target.value)} placeholder="مثلاً ۱۵۰۰۰۰۰" required/></label><button className="secondary-action" type="submit" disabled={priceAlertBusy}>{priceAlertBusy?"در حال ذخیره…":priceAlert?"به‌روزرسانی قیمت هدف":"فعال‌کردن پیگیری قیمت"}</button>{priceAlert&&<button type="button" className="price-alert-remove" onClick={()=>void removePriceAlert()} disabled={priceAlertBusy}>حذف پیگیری</button>}</form>{priceAlertMessage&&<small role="status">{priceAlertMessage}</small>}</section>}
      <section className="product-questions"><div className="product-reviews-heading"><h3><MessageCircle size={17}/> پرسش و پاسخ</h3><span>{questions.length.toLocaleString("fa-IR")} پرسش منتشرشده</span></div>
        {questionsLoading?<small>در حال دریافت پرسش‌ها…</small>:questions.length===0?<p className="product-reviews-empty">هنوز پرسشی برای این کالا منتشر نشده است.</p>:<div className="product-question-list">{questions.map(item=><article key={item.id}><div className="product-question-row"><b>پرسش خریدار</b><small>{new Date(item.created_at).toLocaleDateString("fa-IR")}</small></div><p>{item.question}</p>{item.answer&&<div className="product-question-answer"><b><Store size={14}/> پاسخ فروشنده</b><p>{item.answer}</p>{item.answered_at&&<small>{new Date(item.answered_at).toLocaleDateString("fa-IR")}</small>}</div>}</article>)}</div>}
        {live&&product.dbId&&!product.isDemo&&<form className="product-question-form" onSubmit={submitQuestion}><b>سؤالت درباره این محصول چیه؟</b><textarea rows={3} value={questionText} onChange={e=>setQuestionText(e.target.value)} minLength={5} maxLength={1200} required placeholder="درباره جنس، ابعاد، سازگاری، نحوه استفاده یا ارسال بپرس…"/><button className="secondary-action" type="submit" disabled={questionBusy}>{questionBusy?"در حال ثبت…":"ارسال پرسش برای بررسی"}</button>{questionMessage&&<small role="status">{questionMessage}</small>}</form>}
      </section>
    </div>
  </section></div>;
}

export function CartModal({ items, cart, live, shippingFee, change, total, checkout, close, clear }: { items: typeof products; cart: Record<number, number>; live: boolean; shippingFee: number; change: (id: number, delta: number) => void; total: number; checkout: () => void; close: () => void; clear: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="cartmodal" role="dialog" aria-modal="true" aria-label="سبد خرید" onClick={event => event.stopPropagation()}>
    <div className="cartmodalhead"><div><span className="eyebrow">مرور انتخاب‌ها</span><h2>سبد خرید شما</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
    {items.length ? <>{items.map(product => <article className="cartline" key={product.id}><div className="cartlineinfo"><b>{product.name}</b><small>{toman(product.price)} برای هر عدد</small><small>ارسال این کالا: {toman((product.shippingFeeToman ?? 0) + Math.max(0, (cart[product.id] || 0) - 1) * (product.shippingAdditionalUnitToman ?? 0))}</small></div><div className="qty"><button aria-label={"کاهش " + product.name} onClick={() => change(product.id, -1)}><Minus/></button><strong>{cart[product.id] || 0}</strong><button aria-label={"افزایش " + product.name} disabled={(cart[product.id] || 0) >= Math.min(product.stockQuantity ?? 0, 20)} onClick={() => change(product.id, 1)}><Plus/></button></div><b className="cartlinetotal">{toman(product.price * (cart[product.id] || 0))}</b></article>)}
      <div className="cartmodalfoot"><div><small>جمع کالاها</small><strong>{toman(total)}</strong></div><button className="secondary-action" onClick={clear}><Trash2 size={16}/>پاک‌کردن سبد</button></div><div className="checkout-summary"><div><span>هزینه ارسال محاسبه‌شده</span><b>{toman(shippingFee)}</b></div><div className="checkout-total"><span>جمع کل با ارسال</span><b>{toman(total+shippingFee)}</b></div></div>
      {live && items.length > 0 && <button className="primary checkout-start" type="button" onClick={checkout} >ادامه و انتخاب روش پرداخت <ArrowLeft size={16}/></button>}
    </> : <div className="empty">سبد خرید خالی است.</div>}
    <p className="notice">{!live ? "این سبد فقط برای مرور انتخاب‌هاست و امکان ثبت سفارش ندارد." : "هزینه ارسال بر اساس تعرفه هر محصول و تعداد آن محاسبه شده است. مبلغ نهایی در سرور دوباره بررسی می‌شود."}</p>
  </section></div>;
}
export function CheckoutModal({ items, cart, shippingFee, close, onSuccess }: { items: typeof products; cart: Record<number, number>; shippingFee: number; close: () => void; onSuccess: (orderNumber: string, discountToman?: number) => void }) {
  const checkoutRequestKey = useRef<string | null>(null);
  if (!checkoutRequestKey.current) {
    if (typeof crypto.randomUUID === "function") checkoutRequestKey.current = crypto.randomUUID();
    else { const bytes = crypto.getRandomValues(new Uint8Array(16)); bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128; checkoutRequestKey.current = [...bytes].map((value,index) => ([4,6,8,10].includes(index) ? "-" : "") + value.toString(16).padStart(2,"0")).join(""); }
  }
  const [session, setSession] = useState<Session | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [couponCode,setCouponCode]=useState("");
  const [paymentMethod,setPaymentMethod]=useState<"cod"|"zarinpal">("cod");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!supabase) { setMessage("اتصال حساب کاربری در دسترس نیست."); return; }
    let active = true;
    supabase.auth.getSession().then(({data}) => { if (active) setSession(data.session); }).catch(() => { if (active) setMessage("دریافت وضعیت حساب ناموفق بود؛ اتصال اینترنت را بررسی کن."); });
    const {data: listener} = supabase.auth.onAuthStateChange((_event, next) => { if (active) setSession(next); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  const authenticate = async () => {
    if (!supabase || busy) return;
    if (!email.trim() || !password || (authMode === "signup" && password.length < 10)) { setMessage(authMode === "signup" ? "ایمیل معتبر و رمز عبور حداقل ۱۰ نویسه‌ای وارد کن." : "ایمیل و رمز عبور را وارد کن."); return; }
    if (authMode === "signup" && recipientName.trim().length < 2) { setMessage("برای ساخت حساب، نام تحویل‌گیرنده را وارد کن."); return; }
    setBusy(true); setMessage("");
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:recipientName.trim()}}})
        : await supabase.auth.signInWithPassword({email:email.trim(),password});
      if (result.error) { setMessage("ورود یا ساخت حساب ناموفق بود: "+result.error.message); return; }
      if (authMode === "signup" && !result.data.session) {
        setMessage("حساب ایجاد شد. ابتدا ایمیل را تأیید کن، سپس با همان اطلاعات وارد شو.");
        setAuthMode("signin");
        return;
      }
      setSession(result.data.session);
      setPassword("");
      setMessage("حساب کاربری با موفقیت تأیید شد؛ اکنون سفارش را ثبت کن.");
    } catch {
      setMessage("ارتباط با سرویس حساب کاربری برقرار نشد. اتصال اینترنت را بررسی و دوباره تلاش کن.");
    } finally {
      setBusy(false);
    }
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
    try {
      const checkoutPayload={
        p_items:orderItems,
        p_shipping_address:{recipient_name:recipientName.trim(),phone:phone.trim(),address:address.trim()},
        p_customer_note:note.trim() || null,
        p_coupon_code:couponCode.trim() || null,
        p_idempotency_key:checkoutRequestKey.current
      };
      if(paymentMethod==="zarinpal"){
        const {data,error}=await supabase.functions.invoke("zarinpal-payment",{body:checkoutPayload});
        if(error){setMessage("اتصال به درگاه پرداخت انجام نشد: "+error.message+"؛ در صورت تکرار، وضعیت سفارش را بررسی کن.");return;}
        if(data?.paid){onSuccess(String(data.order_number??"پرداخت‌شده"));return;}
        if(!data?.payment_url){setMessage(data?.error||"درخواست پرداخت پاسخ معتبر نداشت.");return;}
        window.location.assign(String(data.payment_url));
        return;
      }
      const {data,error} = await supabase.rpc("create_cod_order_with_coupon",checkoutPayload);
      if (error) { setMessage("ثبت سفارش انجام نشد: "+error.message); return; }
      const first = Array.isArray(data) ? data[0] : data;
      onSuccess(String(first?.order_number ?? "ثبت‌شده"),Number(first?.discount_toman||0));
    } catch {
      setMessage("ارتباط با سرور برقرار نشد و وضعیت سفارش مشخص نیست. پیش از تلاش دوباره، سفارش‌های حساب را بررسی کن.");
    } finally {
      setBusy(false);
    }
  };
  const fee = shippingFee;
  const goodsTotal = items.reduce((sum,p)=>sum+p.price*(cart[p.id]||0),0);
  return <div className="modalback" role="presentation" onClick={close}>
    <section className="cartmodal checkoutmodal" role="dialog" aria-modal="true" aria-label="ثبت سفارش و انتخاب روش پرداخت" onClick={event => event.stopPropagation()}>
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
        <label>کد تخفیف (اختیاری)<input value={couponCode} onChange={event=>setCouponCode(event.target.value.toUpperCase())} maxLength={40} placeholder="کد تخفیف را وارد کن"/></label>
        <small className="notice">اعتبار، سقف مصرف و مبلغ تخفیف هنگام ثبت سفارش در سرور بررسی می‌شود.</small>
        <label>توضیحات سفارش (اختیاری)<textarea value={note} onChange={event=>setNote(event.target.value)} maxLength={1000} rows={2}/></label>
        <fieldset className="checkout-payment-method">
          <legend>روش پرداخت</legend>
          <label><input type="radio" name="checkout-payment-method" value="cod" checked={paymentMethod==="cod"} onChange={()=>setPaymentMethod("cod")}/><span><b>پرداخت در محل</b><small>پس از تحویل کالا پرداخت می‌کنی.</small></span></label>
          <label><input type="radio" name="checkout-payment-method" value="zarinpal" checked={paymentMethod==="zarinpal"} onChange={()=>setPaymentMethod("zarinpal")}/><span><b>پرداخت آنلاین زرین‌پال</b><small>پرداخت امن با کارت بانکی؛ درگاه پس از پیکربندی فعال می‌شود.</small></span></label>
        </fieldset>
        <div className="checkout-summary"><div><span>جمع کالاها</span><b>{toman(goodsTotal)}</b></div><div><span>هزینه ارسال (محاسبه‌شده از تعرفه کالاها)</span><b>{toman(fee)}</b></div><div className="checkout-total"><span>جمع کل سفارش</span><b>{toman(goodsTotal+fee)}</b></div></div>
        {message && <p className="auth-message" role="alert">{message}</p>}
        <button className="primary" type="submit" disabled={busy || !session || !items.length}>{busy?"در حال ثبت سفارش…":paymentMethod==="zarinpal"?"انتقال به درگاه زرین‌پال":"ثبت سفارش با پرداخت در محل"}</button>
        <small className="notice">{paymentMethod==="zarinpal"?"در صورت پیکربندی درگاه، پس از ثبت امن سفارش به صفحه پرداخت زرین‌پال منتقل می‌شوی؛ در صورت عدم پیکربندی، سفارش ایجاد نمی‌شود.":"ثبت سفارش پس از بررسی موجودی و قیمت در سرور انجام می‌شود."}</small>
      </form>
    </section>
  </div>;
}
export function ModuleModal({ module, close }: { module: { name: string; text: string; status: string }; close: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="modulemodal" role="dialog" aria-modal="true" aria-label={module.name} onClick={event => event.stopPropagation()}><button className="modalclose" onClick={close} aria-label="بستن"><X/></button><span className="eyebrow">ماژول مدیریت · {module.status}</span><h2>{module.name}</h2><p>{module.text}</p><p className="notice">وجود زیرساخت به معنی وجود داده عملیاتی واقعی نیست. برای عرضه عمومی، اطلاعات واقعی، مجوزها و سناریوهای کاری این بخش باید تکمیل و آزمایش شوند.</p><button className="primary" onClick={close}>متوجه شدم</button></section></div>;
}
