import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowRight, BadgeCheck, Camera, CheckCircle2, CircleAlert, Film, ImagePlus, LogIn, LogOut, PackagePlus, Pencil, Save, ShieldCheck, Store, Trash2, Video, X, MessageCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { toman } from "../data";

type StoreRow = { id:string; owner_user_id:string; store_name:string; brand_name:string; slug:string; description:string; logo_url:string|null; status:"pending"|"approved"|"rejected"|"suspended"; rejection_note:string|null };
type ProductRow = { id:string; name:string; slug:string; category_label:string|null; description:string|null; price_toman:number; compare_at_price_toman:number|null; stock_quantity:number; status:string; review_status:string; sku:string|null; brand:string|null; unit:string; gallery_urls:string[]; shipping_fee_toman:number; shipping_additional_unit_toman:number };
type MediaRow = { id:string; media_type:"image"|"video"; media_url:string; storage_path:string|null; alt_text:string; is_primary:boolean; sort_order:number };
type SpecRow = { id:string; label:string; value:string; sort_order:number };
type SellerOrder = {order_item_id:string;order_id:string;order_number:number;order_created_at:string;order_status:string;payment_status:string;payment_method:string|null;recipient_name:string;recipient_phone:string;shipping_address:string;shipping_city:string;shipping_province:string;customer_note:string|null;product_id:string|null;product_name:string;sku:string|null;quantity:number;unit_price_toman:number;line_total_toman:number;shipping_toman:number;seller_status:string;tracking_number:string|null;seller_note:string|null;seller_updated_at:string|null};
type SellerSummary = {products_total:number;products_published:number;products_pending:number;products_low_stock:number;orders_total_30d:number;orders_open:number;units_sold_30d:number;gross_sales_30d_toman:number};
type SellerReputation = {paid_items:number;delivered_items:number;rejected_or_cancelled_items:number;fulfillment_rate_pct:number|null;cancellation_rate_pct:number|null;verified_review_count:number;verified_average_rating:number|null;question_count:number;answered_question_count:number;response_rate_pct:number|null;average_response_hours:number|null;reputation_score:number|null;reputation_status:"rated"|"insufficient_data"};
type SellerQuestion = {id:string;product_id:string;question:string;answer:string|null;created_at:string;products?:{name:string;seller_store_id:string}|null};
type SellerSettlement = {id:string;gross_toman:number;commission_toman:number;net_toman:number;status:"pending"|"paid";created_at:string;payment_reference:string|null;paid_at:string|null};
type SellerReturn = {id:string;order_item_id:string;reason:string;details:string;status:string;created_at:string;seller_note:string|null;order_items?:{product_name_snapshot:string;quantity:number;line_total_toman:number}|null};
const sellerOrderStatus:Record<string,string>={pending:"جدید",accepted:"تأییدشده",preparing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده",rejected:"ردشده"};
const money = (value:string) => Number(value.trim());
const slugFor = (value:string) => {
  const latin=value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70);
  if(latin.length>=2)return latin.slice(0,70);
  const encoded=Array.from(value.trim()).map(char=>(char.codePointAt(0)||0).toString(16)).join("-").slice(0,65);
  return "fa-"+encoded.slice(0,70);
};
const uniqueSlug=(value:string)=>slugFor(value)+"-"+Math.random().toString(36).slice(2,6);
const errorText=(error:unknown)=>error instanceof Error?error.message:"خطای نامشخص";
const emptyProduct={name:"",category:"تجهیزات سفر",price:"0",compareAt:"",stock:"0",sku:"",brand:"",unit:"عدد",description:"",shipping:"0",shippingAdditional:"0"};
const statusLabel:Record<string,string>={pending:"در انتظار بررسی",approved:"تأییدشده",rejected:"ردشده",suspended:"تعلیق‌شده"};

export default function VendorPortal({close}:{close:()=>void}) {
  const [session,setSession]=useState<Session|null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [authMode,setAuthMode]=useState<"signin"|"signup">("signin");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [fullName,setFullName]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [store,setStore]=useState<StoreRow|null>(null);
  const [storeLoading,setStoreLoading]=useState(false);
  const [storeForm,setStoreForm]=useState({storeName:"",brandName:"",description:"",logoUrl:""});
  const [products,setProducts]=useState<ProductRow[]>([]);
  const [editingId,setEditingId]=useState<string|null>(null);
  const [product,setProduct]=useState(emptyProduct);
  const [specText,setSpecText]=useState("");
  const [media,setMedia]=useState<MediaRow[]>([]);
  const [files,setFiles]=useState<File[]>([]);
  const [primaryIndex,setPrimaryIndex]=useState(0);
  const [sellerOrders,setSellerOrders]=useState<SellerOrder[]>([]);
  const [sellerSummary,setSellerSummary]=useState<SellerSummary|null>(null);
  const [sellerReputation,setSellerReputation]=useState<SellerReputation|null>(null);
  const [sellerQuestions,setSellerQuestions]=useState<SellerQuestion[]>([]);
  const [sellerSettlements,setSellerSettlements]=useState<SellerSettlement[]>([]);
  const [sellerReturns,setSellerReturns]=useState<SellerReturn[]>([]);
  const [questionDrafts,setQuestionDrafts]=useState<Record<string,string>>({});
  const [answeringQuestionId,setAnsweringQuestionId]=useState<string|null>(null);
  const fileRef=useRef<HTMLInputElement|null>(null);

  useEffect(()=>{
    if(!supabase){setAuthReady(true);setMessage("اتصال پایگاه داده در دسترس نیست.");return;}
    let active=true;
    void supabase.auth.getSession().then(({data,error})=>{
      if(!active)return;
      if(error)setMessage(error.message);
      setSession(data.session);setAuthReady(true);
    }).catch(error=>{if(active){setMessage(errorText(error));setAuthReady(true);}});
    const {data:listener}=supabase.auth.onAuthStateChange((_event,next)=>{if(active)setSession(next);});
    return()=>{active=false;listener.subscription.unsubscribe();};
  },[]);

  const loadWorkspace=useCallback(async()=>{
    if(!supabase||!session?.user.id)return;
    setStoreLoading(true);setMessage("");
    try{
      const {data,error}=await supabase.from("seller_stores").select("*").eq("owner_user_id",session.user.id).maybeSingle();
      if(error)throw error;
      const next=(data||null) as StoreRow|null;setStore(next);
      if(next)setStoreForm({storeName:next.store_name,brandName:next.brand_name,description:next.description||"",logoUrl:next.logo_url||""});
      if(next?.status==="approved"){
        const result=await supabase.from("products").select("id,name,slug,category_label,description,price_toman,compare_at_price_toman,stock_quantity,status,review_status,sku,brand,unit,gallery_urls,shipping_fee_toman,shipping_additional_unit_toman").eq("seller_store_id",next.id).order("updated_at",{ascending:false});
        if(result.error)throw result.error;
        setProducts((result.data||[]) as ProductRow[]);
        const [ordersResult,summaryResult,questionsResult,settlementsResult,returnsResult]=await Promise.all([
          supabase.rpc("get_seller_orders"),
          supabase.rpc("get_seller_dashboard_summary"),
           supabase.from("product_questions").select("id,product_id,question,answer,created_at,products!inner(name,seller_store_id)").eq("status","approved").eq("products.seller_store_id",next.id).order("created_at",{ascending:false}).limit(100),
          supabase.from("seller_settlement_batches").select("id,gross_toman,commission_toman,net_toman,status,created_at,payment_reference,paid_at").eq("seller_store_id",next.id).order("created_at",{ascending:false}).limit(50),
          supabase.from("order_item_return_requests").select("id,order_item_id,reason,details,status,created_at,seller_note,order_items(product_name_snapshot,quantity,line_total_toman)").eq("seller_store_id",next.id).order("created_at",{ascending:false}).limit(100)
        ]);
        if(ordersResult.error)throw ordersResult.error;
        if(summaryResult.error)throw summaryResult.error;
         if(questionsResult.error)throw questionsResult.error;
        if(settlementsResult.error)throw settlementsResult.error;
        if(returnsResult.error)throw returnsResult.error;
         setSellerQuestions((questionsResult.data||[]) as unknown as SellerQuestion[]);
        setSellerSettlements((settlementsResult.data||[]) as SellerSettlement[]);
        setSellerReturns((returnsResult.data||[]) as unknown as SellerReturn[]);
        setSellerOrders((ordersResult.data||[]) as SellerOrder[]);
        setSellerSummary((summaryResult.data||{}) as SellerSummary);
        const {data:reputationData,error:reputationError}=await supabase.from("seller_reputation_summary").select("paid_items,delivered_items,rejected_or_cancelled_items,fulfillment_rate_pct,cancellation_rate_pct,verified_review_count,verified_average_rating,question_count,answered_question_count,response_rate_pct,average_response_hours,reputation_score,reputation_status").eq("seller_store_id",next.id).maybeSingle();
        if(reputationError)throw reputationError;
        setSellerReputation(reputationData as SellerReputation|null);
      }else {setProducts([]);setSellerOrders([]);setSellerSummary(null);setSellerReputation(null);setSellerQuestions([]);setSellerSettlements([]);setSellerReturns([]);}
    }catch(error){setMessage("دریافت اطلاعات فروشگاه ناموفق بود: "+errorText(error));}
    finally{setStoreLoading(false);}
  },[session?.user.id]);

  useEffect(()=>{void loadWorkspace();},[loadWorkspace]);

  const authenticate=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||busy)return;
    if(authMode==="signup"&&fullName.trim().length<2){setMessage("نام و نام خانوادگی را وارد کن.");return;}
    setBusy(true);setMessage("");
    try{
      const result=authMode==="signup"
        ? await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:fullName.trim()}}})
        : await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(result.error)throw result.error;
      if(authMode==="signup"&&!result.data.session){setMessage("حساب ساخته شد. ابتدا ایمیل را تأیید کن و سپس وارد شو.");setAuthMode("signin");return;}
      setSession(result.data.session);setPassword("");setMessage("ورود موفق بود؛ در حال بارگذاری فضای فروشنده…");
    }catch(error){setMessage("ورود یا ثبت‌نام ناموفق بود: "+errorText(error));}
    finally{setBusy(false);}
  };

  const createStore=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||!session?.user.id||busy)return;
    if(storeForm.storeName.trim().length<2||storeForm.brandName.trim().length<2){setMessage("نام فروشگاه و نام برند باید حداقل دو نویسه باشند.");return;}
    setBusy(true);setMessage("");
    try{
      const {data,error}=await supabase.from("seller_stores").insert({
        owner_user_id:session.user.id,store_name:storeForm.storeName.trim(),brand_name:storeForm.brandName.trim(),
        slug:uniqueSlug(storeForm.storeName),description:storeForm.description.trim(),logo_url:storeForm.logoUrl.trim()||null,status:"pending"
      }).select("*").single();
      if(error)throw error;
      setStore(data as StoreRow);setMessage("درخواست فروشگاه ثبت شد و برای فعال‌سازی به تأیید مالک کجاچی نیاز دارد.");
    }catch(error){setMessage("ثبت درخواست فروشگاه ناموفق بود: "+errorText(error));}
    finally{setBusy(false);}
  };

  const updateStore=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||!store||busy)return;
    setBusy(true);setMessage("");
    try{
      const {error}=await supabase.from("seller_stores").update({
        store_name:storeForm.storeName.trim(),brand_name:storeForm.brandName.trim(),
        description:storeForm.description.trim(),logo_url:storeForm.logoUrl.trim()||null
      }).eq("id",store.id);
      if(error)throw error;
      setMessage("اطلاعات فروشگاه ذخیره شد.");await loadWorkspace();
    }catch(error){setMessage("ذخیره اطلاعات فروشگاه ناموفق بود: "+errorText(error));}
    finally{setBusy(false);}
  };

  const editProduct=async(item:ProductRow)=>{
    if(!supabase)return;
    setEditingId(item.id);
    setProduct({name:item.name,category:item.category_label||"تجهیزات سفر",price:String(item.price_toman),compareAt:item.compare_at_price_toman==null?"":String(item.compare_at_price_toman),stock:String(item.stock_quantity),sku:item.sku||"",brand:item.brand||"",unit:item.unit||"عدد",description:item.description||"",shipping:String(item.shipping_fee_toman||0),shippingAdditional:String(item.shipping_additional_unit_toman||0)});
    setMessage("");
    const [specResult,mediaResult]=await Promise.all([
      supabase.from("product_specifications").select("id,label,value,sort_order").eq("product_id",item.id).order("sort_order"),
      supabase.from("product_media").select("id,media_type,media_url,storage_path,alt_text,is_primary,sort_order").eq("product_id",item.id).order("sort_order")
    ]);
    if(specResult.error||mediaResult.error){setMessage("بخشی از اطلاعات تکمیلی محصول دریافت نشد.");return;}
    setSpecText((specResult.data||[]).map(row=>row.label+": "+row.value).join("\n"));
    const rows=(mediaResult.data||[]) as MediaRow[];setMedia(rows);setFiles([]);
    setPrimaryIndex(Math.max(0,rows.findIndex(row=>row.is_primary)));
    window.scrollTo({top:0,behavior:"smooth"});
  };

  const resetProduct=()=>{setEditingId(null);setProduct(emptyProduct);setSpecText("");setMedia([]);setFiles([]);setPrimaryIndex(0);if(fileRef.current)fileRef.current.value="";};

  const addFiles=(selected:FileList|null)=>{
    if(!selected)return;
    const incoming=Array.from(selected);
    if(media.length+files.length+incoming.length>8){setMessage("حداکثر ۸ عکس یا ویدئو برای هر محصول قابل ثبت است.");return;}
    const valid=incoming.filter(file=>{
      const okImage=["image/jpeg","image/png","image/webp","image/avif"].includes(file.type);
      const okVideo=["video/mp4","video/webm","video/quicktime"].includes(file.type);
      if(!okImage&&!okVideo){setMessage("فرمت فایل پشتیبانی نمی‌شود: "+file.name);return false;}
      if(file.size>(file.type.startsWith("video/")?50:12)*1024*1024){setMessage("حجم فایل بیش از حد مجاز است: "+file.name);return false;}
      return true;
    });
    setFiles(current=>[...current,...valid]);
    if(fileRef.current)fileRef.current.value="";
  };

  const saveProduct=async(event:FormEvent)=>{
    event.preventDefault();if(!supabase||!store||store.status!=="approved"||busy)return;
    const price=money(product.price),compare=product.compareAt.trim()?money(product.compareAt):null;
    const stock=money(product.stock),shipping=money(product.shipping),shippingAdditional=money(product.shippingAdditional);
    if(product.name.trim().length<2||!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(stock)||stock<0||stock>10000000){setMessage("نام، قیمت یا موجودی محصول معتبر نیست.");return;}
    if(compare!==null&&(!Number.isSafeInteger(compare)||compare<price)){setMessage("قیمت قبل از تخفیف باید حداقل برابر قیمت فروش باشد.");return;}
    if(![shipping,shippingAdditional].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=1000000000)){setMessage("هزینه ارسال معتبر نیست.");return;}
    const specs=specText.split(/\r?\n/).map(line=>{const index=line.indexOf(":");return index>0?{label:line.slice(0,index).trim(),value:line.slice(index+1).trim()}:null;}).filter((row):row is {label:string;value:string}=>Boolean(row?.label&&row.value));
    if(specs.length>40||specs.some(row=>row.label.length>80||row.value.length>300)||new Set(specs.map(row=>row.label)).size!==specs.length){setMessage("مشخصات فنی نامعتبر است؛ هر خط را به شکل «عنوان: مقدار» وارد کن و عنوان‌ها تکراری نباشند.");return;}
    setBusy(true);setMessage("");
    try{
      const payload={
        name:product.name.trim(),slug:editingId?products.find(row=>row.id===editingId)?.slug||slugFor(product.name):uniqueSlug(product.name),
        description:product.description.trim()||null,price_toman:price,compare_at_price_toman:compare,
        stock_quantity:stock,sku:product.sku.trim()||null,brand:product.brand.trim()||store.brand_name,
        unit:product.unit.trim()||"عدد",shipping_fee_toman:shipping,shipping_additional_unit_toman:shippingAdditional,
        category_id:null,category_label:product.category.trim(),seller_store_id:store.id,is_demo:false,status:"draft",review_status:"pending"
      };
      const saved=editingId
        ? await supabase.from("products").update(payload).eq("id",editingId).select("id").single()
        : await supabase.from("products").insert(payload).select("id").single();
      if(saved.error)throw saved.error;
      const productId=saved.data.id as string;

      const {error:deleteSpecsError}=await supabase.from("product_specifications").delete().eq("product_id",productId);
      if(deleteSpecsError)throw deleteSpecsError;
      if(specs.length){
        const {error}=await supabase.from("product_specifications").insert(specs.map((row,index)=>({...row,product_id:productId,sort_order:index})));
        if(error)throw error;
      }

      const existingCount=media.length;
      const mediaRows:MediaRow[]=[...media];
      if(files.length){
        await supabase.from("product_media").update({is_primary:false}).eq("product_id",productId);
        for(let index=0;index<files.length;index++){
          const file=files[index];
          const safe=file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-90)||"media";
          const path=store.id+"/"+productId+"/"+crypto.randomUUID()+"-"+safe;
          const upload=await supabase.storage.from("kojachee-product-media").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
          if(upload.error)throw upload.error;
          const {data:publicData}=supabase.storage.from("kojachee-product-media").getPublicUrl(path);
          const {data:mediaData,error}=await supabase.from("product_media").insert({
            product_id:productId,media_type:file.type.startsWith("video/")?"video":"image",
            media_url:publicData.publicUrl,storage_path:path,alt_text:product.name.trim(),
            is_primary:false,sort_order:existingCount+index,uploaded_by:session?.user.id
          }).select("id,media_type,media_url,storage_path,alt_text,is_primary,sort_order").single();
          if(error)throw error;
          mediaRows.push(mediaData as MediaRow);
        }
      }
      if(mediaRows.length){
        const {error:clearPrimaryError}=await supabase.from("product_media").update({is_primary:false}).eq("product_id",productId);
        if(clearPrimaryError)throw clearPrimaryError;
        const chosenMedia=mediaRows[Math.min(primaryIndex,mediaRows.length-1)];
        const {error:setPrimaryError}=await supabase.from("product_media").update({is_primary:true}).eq("id",chosenMedia.id);
        if(setPrimaryError)throw setPrimaryError;
      }
      const chosen=mediaRows[Math.min(primaryIndex,Math.max(0,mediaRows.length-1))];
      const imageUrls=mediaRows.filter(row=>row.media_type==="image").map(row=>row.media_url);
      const {error:galleryError}=await supabase.from("products").update({gallery_urls:imageUrls}).eq("id",productId);
      if(galleryError)throw galleryError;
      if(chosen?.media_type==="image"){
        const {error}=await supabase.from("products").update({gallery_urls:[chosen.media_url,...imageUrls.filter(url=>url!==chosen.media_url)]}).eq("id",productId);
        if(error)throw error;
      }
      setMessage("محصول ذخیره شد و برای انتشار در انتظار تأیید کجاچی است.");
      resetProduct();await loadWorkspace();
    }catch(error){setMessage("ذخیره محصول یا رسانه‌ها کامل نشد: "+errorText(error)+". اطلاعات محصول ممکن است ذخیره شده باشد؛ دوباره تلاش کن.");}
    finally{setBusy(false);}
  };

  const removeProduct=async(id:string)=>{
    if(!supabase||!window.confirm("این محصول برای همیشه حذف شود؟"))return;
    setBusy(true);setMessage("");
    try{const {error}=await supabase.from("products").delete().eq("id",id);if(error)throw error;setMessage("محصول حذف شد.");await loadWorkspace();}
    catch(error){setMessage("حذف محصول انجام نشد: "+errorText(error));}
    finally{setBusy(false);}
  };

  const answerQuestion=async(question:SellerQuestion)=>{
    if(!supabase||answeringQuestionId)return;
    const answer=(questionDrafts[question.id]||"").trim();
    if(answer.length<2||answer.length>2000){setMessage("پاسخ باید بین ۲ تا ۲۰۰۰ نویسه باشد.");return;}
    setAnsweringQuestionId(question.id);setMessage("");
    try{
      const {error}=await supabase.rpc("answer_product_question",{p_question_id:question.id,p_answer:answer});
      if(error)throw error;
      setSellerQuestions(current=>current.map(item=>item.id===question.id?{...item,answer}:item));
      setQuestionDrafts(current=>({...current,[question.id]:""}));
      setMessage("پاسخ شما با موفقیت منتشر شد.");
    }catch(error){setMessage("ثبت پاسخ انجام نشد: "+errorText(error));}
    finally{setAnsweringQuestionId(null);}
  };

  const updateSellerOrder=async(order:SellerOrder,nextStatus:"accepted"|"preparing"|"shipped"|"delivered"|"rejected")=>{
    if(!supabase||busy)return;
    let tracking=order.tracking_number||null;
    if(nextStatus==="shipped"){
      const entered=window.prompt("کد رهگیری یا شناسه مرسوله را وارد کن:");
      if(!entered||entered.trim().length<4){setMessage("برای ثبت ارسال، کد رهگیری معتبر لازم است.");return;}
      tracking=entered.trim();
    }
    if(nextStatus==="rejected"&&!window.confirm("این ردیف سفارش را رد می‌کنی؟"))return;
    setBusy(true);setMessage("");
    try{
      const {error}=await supabase.rpc("update_seller_order_item",{
        p_order_item_id:order.order_item_id,p_status:nextStatus,p_tracking_number:tracking,p_note:null
      });
      if(error)throw error;
      setMessage("وضعیت سفارش به «"+sellerOrderStatus[nextStatus]+"» تغییر کرد.");
      await loadWorkspace();
    }catch(error){setMessage("به‌روزرسانی سفارش انجام نشد: "+errorText(error));}
    finally{setBusy(false);}
  };
  const updateSellerReturn=async(item:SellerReturn,next:"approved"|"rejected"|"received")=>{if(!supabase||busy)return;const note=window.prompt("یادداشت برای خریدار (اختیاری):")||"";setBusy(true);setMessage("");try{const {error}=await supabase.rpc("seller_update_return_request",{p_request_id:item.id,p_status:next,p_note:note});if(error)throw error;setMessage("وضعیت درخواست مرجوعی به‌روزرسانی شد.");await loadWorkspace();}catch(error){setMessage("به‌روزرسانی مرجوعی ناموفق بود: "+errorText(error));}finally{setBusy(false);}};
  const returnStatusLabel:Record<string,string>={requested:"در انتظار بررسی",approved:"تأیید شده؛ منتظر دریافت کالا",rejected:"رد شده",received:"کالا دریافت شده؛ منتظر بازپرداخت",refund_recorded:"بازپرداخت ثبت شده",closed:"بسته شده"};
  const approvedCount=useMemo(()=>products.filter(item=>item.review_status==="approved"&&item.status==="published").length,[products]);
  const reviewLabel=(item:ProductRow)=>item.review_status==="approved"&&item.status==="published"?"منتشرشده":item.review_status==="rejected"?"نیازمند اصلاح":"در انتظار بررسی";

  return <div className="modalback vendor-backdrop" role="presentation" onClick={close}>
    <section className="vendor-portal" role="dialog" aria-modal="true" aria-labelledby="vendor-portal-title" onClick={event=>event.stopPropagation()}>
      <header className="vendor-head"><div className="vendor-head-mark"><Store size={21}/></div><div><span className="eyebrow">بازارگاه کجاچی</span><h2 id="vendor-portal-title">فروشگاه من</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></header>
      {!authReady||storeLoading?<div className="empty" role="status">در حال آماده‌سازی فضای فروشنده…</div>:!session?<form className="vendor-auth" onSubmit={authenticate}>
        <div className="vendor-intro"><Store size={32}/><b>فروشنده کجاچی شو</b><p>با نام و برند خودت محصول عرضه کن؛ مدیریت فروشگاه و محصولاتت در فضای اختصاصی انجام می‌شود.</p></div>
        <div className="auth-mode-tabs"><button type="button" className={authMode==="signin"?"active":""} onClick={()=>setAuthMode("signin")}>ورود فروشنده</button><button type="button" className={authMode==="signup"?"active":""} onClick={()=>setAuthMode("signup")}>ثبت‌نام</button></div>
        {authMode==="signup"&&<label>نام و نام خانوادگی<input value={fullName} onChange={event=>setFullName(event.target.value)} minLength={2} maxLength={100} required/></label>}
        <label>ایمیل<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
        <label>رمز عبور<input type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} minLength={authMode==="signup"?10:undefined} value={password} onChange={event=>setPassword(event.target.value)} required/></label>
        <button className="primary" type="submit" disabled={busy}>{busy?"در حال بررسی…":authMode==="signup"?"ساخت حساب فروشنده":"ورود به فروشگاه من"} <LogIn size={16}/></button>
        <small>ثبت‌نام فروشنده به‌معنی فعال‌شدن فوری فروش نیست؛ پس از ثبت اطلاعات فروشگاه، مالک کجاچی درخواست را بررسی می‌کند.</small>
      </form>:!store?<form className="vendor-store-form" onSubmit={createStore}>
        <div className="vendor-status pending"><CircleAlert size={18}/><span>برای شروع، مشخصات فروشگاهت را ثبت کن. فروشگاه پس از بررسی مالک کجاچی فعال می‌شود.</span></div>
        <label>نام فروشگاه<input value={storeForm.storeName} onChange={e=>setStoreForm(v=>({...v,storeName:e.target.value}))} maxLength={100} required placeholder="مثلاً کمپ‌مارکت"/></label>
        <label>نام برند قابل نمایش<input value={storeForm.brandName} onChange={e=>setStoreForm(v=>({...v,brandName:e.target.value}))} maxLength={80} required placeholder="نام برند شما"/></label>
        <label>معرفی فروشگاه<textarea rows={3} value={storeForm.description} onChange={e=>setStoreForm(v=>({...v,description:e.target.value}))} maxLength={1200}/></label>
        <label>نشانی لوگو (اختیاری)<input type="url" value={storeForm.logoUrl} onChange={e=>setStoreForm(v=>({...v,logoUrl:e.target.value}))} placeholder="https://..."/></label>
        <button className="primary" type="submit" disabled={busy}>{busy?"در حال ثبت…":"ارسال درخواست فروشگاه"} <ArrowRight size={16}/></button>
      </form>:<>
        <div className="vendor-accountbar"><span>{session.user.email}</span><button type="button" onClick={()=>void supabase?.auth.signOut()}><LogOut size={15}/> خروج</button></div>
        <div className={"vendor-status "+store.status}>
          {store.status==="approved"?<BadgeCheck size={19}/>:store.status==="rejected"?<CircleAlert size={19}/>:<ShieldCheck size={19}/>}
          <span><b>{statusLabel[store.status]||store.status}</b>{store.status==="approved"?" · دسترسی مدیریت محصولات فعال است":store.status==="pending"?" · تا تأیید مالک، امکان انتشار و فروش محصول وجود ندارد":store.rejection_note||"برای پیگیری با پشتیبانی کجاچی تماس بگیر."}</span>
        </div>
        <form className="vendor-store-profile" onSubmit={updateStore}>
          <div className="vendor-section-title"><div><small>هویت فروشگاه</small><b>{store.brand_name}</b></div><button className="vendor-save" type="submit" disabled={busy}><Save size={14}/> ذخیره</button></div>
          <div className="vendor-profile-grid"><label>نام فروشگاه<input value={storeForm.storeName} onChange={e=>setStoreForm(v=>({...v,storeName:e.target.value}))}/></label><label>نام برند<input value={storeForm.brandName} onChange={e=>setStoreForm(v=>({...v,brandName:e.target.value}))}/></label></div>
          <label>توضیحات<textarea rows={2} value={storeForm.description} onChange={e=>setStoreForm(v=>({...v,description:e.target.value}))}/></label>
          <label>لوگو (URL)<input type="url" value={storeForm.logoUrl} onChange={e=>setStoreForm(v=>({...v,logoUrl:e.target.value}))}/></label>
        </form>
        {store.status==="approved"?<>
          <div className="vendor-metrics">
            <div><b>{(sellerSummary?.orders_open||0).toLocaleString("fa-IR")}</b><small>سفارش باز</small></div>
            <div><b>{toman(Number(sellerSummary?.gross_sales_30d_toman||0))}</b><small>فروش ناخالص ۳۰ روز</small></div>
            <div><b>{(sellerSummary?.units_sold_30d||0).toLocaleString("fa-IR")}</b><small>تعداد کالای فروخته‌شده</small></div>
          </div>
          <section className="vendor-reputation-panel">
            <div className="vendor-section-title"><div><small>شاخص‌های عملکرد واقعی</small><b>اعتبار و کیفیت فروشگاه</b></div><span>{sellerReputation?.reputation_status==="rated"?"امتیاز معتبر":"داده ناکافی"}</span></div>
            <div className="vendor-metrics">
              <div><b>{sellerReputation?.reputation_score==null?"—":Number(sellerReputation.reputation_score).toLocaleString("fa-IR",{maximumFractionDigits:1})+" از ۱۰۰"}</b><small>امتیاز اعتبار فروشگاه</small></div>
              <div><b>{sellerReputation?.fulfillment_rate_pct==null?"—":Number(sellerReputation.fulfillment_rate_pct).toLocaleString("fa-IR")+"٪"}</b><small>نرخ تحویل موفق</small></div>
              <div><b>{sellerReputation?.response_rate_pct==null?"—":Number(sellerReputation.response_rate_pct).toLocaleString("fa-IR")+"٪"}</b><small>نرخ پاسخ‌گویی</small></div>
            </div>
            <div className="vendor-quickstats">
              <span>سفارش‌های پرداخت‌شده: <b>{Number(sellerReputation?.paid_items||0).toLocaleString("fa-IR")}</b></span>
              <span>نظرهای خرید تأییدشده: <b>{Number(sellerReputation?.verified_review_count||0).toLocaleString("fa-IR")}</b></span>
              <span>میانگین امتیاز خریداران: <b>{sellerReputation?.verified_average_rating==null?"—":Number(sellerReputation.verified_average_rating).toLocaleString("fa-IR")}</b></span>
              <span>میانگین زمان پاسخ: <b>{sellerReputation?.average_response_hours==null?"—":Number(sellerReputation.average_response_hours).toLocaleString("fa-IR")+" ساعت"}</b></span>
            </div>
            {sellerReputation?.reputation_status!=="rated"&&<small>امتیاز عمومی پس از ثبت حداقل ۵ قلم سفارش پرداخت‌شده محاسبه می‌شود؛ تا آن زمان شاخص‌ها صرفاً برای شفافیت نمایش داده می‌شوند.</small>}
          </section>
          <div className="vendor-quickstats">
            <span>کل کالاها: <b>{(sellerSummary?.products_total??products.length).toLocaleString("fa-IR")}</b></span>
            <span>منتشرشده: <b>{(sellerSummary?.products_published??approvedCount).toLocaleString("fa-IR")}</b></span>
            <span>در انتظار تأیید: <b>{(sellerSummary?.products_pending??products.filter(item=>item.review_status==="pending").length).toLocaleString("fa-IR")}</b></span>
            <span className={(sellerSummary?.products_low_stock||0)>0?"warning":""}>کم‌موجود: <b>{(sellerSummary?.products_low_stock||0).toLocaleString("fa-IR")}</b></span>
          </div>
          <section className="vendor-settlements"><div className="vendor-section-title"><div><small>مالی و حسابداری</small><b>تسویه‌حساب‌های من</b></div><span>{sellerSettlements.length.toLocaleString("fa-IR")}</span></div>{sellerSettlements.length===0?<div className="empty">هنوز تسویه‌ای ثبت نشده است. سفارش‌های تحویل‌شده پس از تأیید پرداخت مشتری در محاسبات قرار می‌گیرند.</div>:sellerSettlements.map(item=><article className="vendor-order-card" key={item.id}><header><b>{toman(Number(item.net_toman))} قابل دریافت</b><span className={"vendor-order-state "+(item.status==="paid"?"state-delivered":"state-pending")}>{item.status==="paid"?"پرداخت‌شده":"در انتظار پرداخت"}</span></header><div className="vendor-order-values"><span>فروش پس از تخفیف: <b>{toman(Number(item.gross_toman))}</b></span><span>کارمزد کجاچی: <b>{toman(Number(item.commission_toman))}</b></span></div><small>تاریخ ایجاد: {new Date(item.created_at).toLocaleDateString("fa-IR")}{item.paid_at?" · پرداخت: "+new Date(item.paid_at).toLocaleDateString("fa-IR"):""}</small>{item.payment_reference&&<small>شناسه پیگیری: {item.payment_reference}</small>}</article>)}</section>
          <section className="vendor-returns"><div className="vendor-section-title"><div><small>خدمات پس از فروش</small><b>درخواست‌های مرجوعی</b></div><span>{sellerReturns.filter(item=>item.status==="requested").length.toLocaleString("fa-IR")}</span></div>{sellerReturns.length===0?<div className="empty">درخواستی برای مرجوعی کالاهای این فروشگاه وجود ندارد.</div>:sellerReturns.map(item=><article className="vendor-order-card" key={item.id}><header><b>{item.order_items?.product_name_snapshot||"قلم سفارش"} × {Number(item.order_items?.quantity||0).toLocaleString("fa-IR")}</b><span className="vendor-order-state">{returnStatusLabel[item.status]||item.status}</span></header><p>دلیل: {item.reason} · {item.details||"بدون توضیح تکمیلی"}</p>{item.seller_note&&<small>یادداشت شما: {item.seller_note}</small>}<div className="vendor-order-actions">{item.status==="requested"&&<><button type="button" onClick={()=>void updateSellerReturn(item,"approved")} disabled={busy}>تأیید مرجوعی</button><button type="button" className="danger" onClick={()=>void updateSellerReturn(item,"rejected")} disabled={busy}>رد درخواست</button></>}{item.status==="approved"&&<button type="button" onClick={()=>void updateSellerReturn(item,"received")} disabled={busy}>ثبت دریافت کالا</button>}</div></article>)}</section>
          <section className="vendor-questions">
             <div className="vendor-section-title"><div><small>ارتباط با خریداران</small><b><MessageCircle size={16}/> پرسش‌های محصولات</b></div><span>{sellerQuestions.length.toLocaleString("fa-IR")}</span></div>
             {sellerQuestions.length===0?<div className="empty">هنوز پرسشی برای محصولات این فروشگاه منتشر نشده است.</div>:sellerQuestions.map(question=><article className="vendor-question-card" key={question.id}>
               <b>{question.products?.name||"محصول فروشگاه"}</b><p>{question.question}</p>
               {question.answer?<div className="vendor-question-answered"><small>پاسخ ثبت‌شده</small><p>{question.answer}</p></div>:<><textarea rows={3} value={questionDrafts[question.id]||""} onChange={e=>setQuestionDrafts(current=>({...current,[question.id]:e.target.value}))} maxLength={2000} placeholder="پاسخ دقیق و کاربردی به خریدار…"/><button type="button" className="vendor-save" onClick={()=>void answerQuestion(question)} disabled={answeringQuestionId===question.id}>{answeringQuestionId===question.id?"در حال ثبت…":"ثبت پاسخ"}</button></>}
             </article>)}
           </section>
           <section className="vendor-orders">
            <div className="vendor-section-title"><div><small>عملیات فروش</small><b>سفارش‌های فروشگاه من</b></div><button type="button" className="vendor-save" onClick={()=>void loadWorkspace()} disabled={storeLoading}><CheckCircle2 size={14}/> تازه‌سازی</button></div>
            {sellerOrders.length===0?<div className="empty">هنوز سفارشی برای محصولات این فروشگاه ثبت نشده است.</div>:sellerOrders.map(order=><article className="vendor-order-card" key={order.order_item_id}>
              <header><div><b>سفارش شماره {Number(order.order_number).toLocaleString("fa-IR")}</b><small>{new Date(order.order_created_at).toLocaleString("fa-IR")} · {order.recipient_name}</small></div><span className={"vendor-order-state state-"+order.seller_status}>{sellerOrderStatus[order.seller_status]||order.seller_status}</span></header>
              <b className="vendor-order-product">{order.product_name} × {Number(order.quantity).toLocaleString("fa-IR")}</b>
              <div className="vendor-order-values"><span>مبلغ کالا: <b>{toman(Number(order.line_total_toman))}</b></span><span>ارسال: <b>{toman(Number(order.shipping_toman))}</b></span></div>
              <div className="vendor-order-destination"><b>گیرنده: {order.recipient_name}</b><a href={"tel:"+order.recipient_phone}>{order.recipient_phone}</a><span>{[order.shipping_province,order.shipping_city,order.shipping_address].filter(Boolean).join("، ")}</span>{order.customer_note&&<small>یادداشت مشتری: {order.customer_note}</small>}</div>
              {order.tracking_number&&<div className="vendor-order-tracking">کد رهگیری: <b>{order.tracking_number}</b></div>}
              <div className="vendor-order-actions">
                {order.seller_status==="pending"&&<><button type="button" onClick={()=>void updateSellerOrder(order,"accepted")} disabled={busy}>تأیید سفارش</button><button type="button" className="danger" onClick={()=>void updateSellerOrder(order,"rejected")} disabled={busy}>رد سفارش</button></>}
                {order.seller_status==="accepted"&&<button type="button" onClick={()=>void updateSellerOrder(order,"preparing")} disabled={busy}>شروع آماده‌سازی</button>}
                {order.seller_status==="preparing"&&<button type="button" onClick={()=>void updateSellerOrder(order,"shipped")} disabled={busy}>ثبت ارسال و کد رهگیری</button>}
                {order.seller_status==="shipped"&&<button type="button" onClick={()=>void updateSellerOrder(order,"delivered")} disabled={busy}>تأیید تحویل</button>}
              </div>
            </article>)}
          </section>
          <form className="vendor-product-form" onSubmit={saveProduct}>
            <div className="vendor-section-title"><div><small>مدیریت کالا</small><b>{editingId?"ویرایش محصول":"افزودن محصول جدید"}</b></div>{editingId&&<button type="button" className="vendor-save" onClick={resetProduct}>انصراف</button>}</div>
            <div className="vendor-form-grid">
              <label>نام محصول<input value={product.name} onChange={e=>setProduct(v=>({...v,name:e.target.value}))} required maxLength={180}/></label>
              <label>دسته‌بندی<input value={product.category} onChange={e=>setProduct(v=>({...v,category:e.target.value}))} required/></label>
              <label>قیمت (تومان)<input type="number" min="0" step="1" value={product.price} onChange={e=>setProduct(v=>({...v,price:e.target.value}))} required/></label>
              <label>قیمت قبل از تخفیف<input type="number" min="0" step="1" value={product.compareAt} onChange={e=>setProduct(v=>({...v,compareAt:e.target.value}))}/></label>
              <label>موجودی<input type="number" min="0" max="10000000" step="1" value={product.stock} onChange={e=>setProduct(v=>({...v,stock:e.target.value}))}/></label>
              <label>برند محصول<input value={product.brand} onChange={e=>setProduct(v=>({...v,brand:e.target.value}))}/></label>
              <label>کد کالا / SKU<input value={product.sku} onChange={e=>setProduct(v=>({...v,sku:e.target.value}))}/></label>
              <label>واحد فروش<input value={product.unit} onChange={e=>setProduct(v=>({...v,unit:e.target.value}))}/></label>
              <label>هزینه پایه ارسال<input type="number" min="0" value={product.shipping} onChange={e=>setProduct(v=>({...v,shipping:e.target.value}))}/></label>
              <label>هزینه هر واحد اضافه<input type="number" min="0" value={product.shippingAdditional} onChange={e=>setProduct(v=>({...v,shippingAdditional:e.target.value}))}/></label>
            </div>
            <label>توضیحات کامل محصول<textarea rows={4} value={product.description} onChange={e=>setProduct(v=>({...v,description:e.target.value}))} maxLength={8000} placeholder="کاربرد، مزایا، محتویات بسته و نکات مهم…"/></label>
            <label>مشخصات فنی <small>هر مشخصه در یک خط و با قالب «عنوان: مقدار» ثبت شود.</small><textarea rows={5} value={specText} onChange={e=>setSpecText(e.target.value)} placeholder={"وزن: ۱.۲ کیلوگرم\nجنس بدنه: آلومینیوم\nظرفیت: دو نفر"}/></label>
            <div className="vendor-media-editor">
              <div className="vendor-section-title"><div><small>گالری رسانه</small><b>عکس و ویدئوی محصول</b></div><button type="button" className="vendor-save" onClick={()=>fileRef.current?.click()}><ImagePlus size={15}/> افزودن رسانه</button></div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" multiple hidden onChange={e=>addFiles(e.target.files)}/>
              <div className="vendor-media-grid">
                {media.map((item,index)=><button type="button" key={item.id} className={"vendor-media-thumb "+(primaryIndex===index?"primary-media":"")} onClick={()=>setPrimaryIndex(index)} title="انتخاب به‌عنوان رسانه اصلی">
                  {item.media_type==="video"?<><video src={item.media_url} muted playsInline preload="metadata"/><Film size={16}/></>:<img src={item.media_url} alt={item.alt_text||product.name} loading="lazy" decoding="async"/>}
                  {primaryIndex===index&&<span>اصلی</span>}
                </button>)}
                {files.map((file,index)=><button type="button" key={file.name+index} className={"vendor-media-thumb "+(primaryIndex===media.length+index?"primary-media":"")} onClick={()=>setPrimaryIndex(media.length+index)}>
                  {file.type.startsWith("video/")?<><Video size={28}/><small>{file.name}</small></>:<><ImagePlus size={28}/><small>{file.name}</small></>}
                  {primaryIndex===media.length+index&&<span>اصلی</span>}
                </button>)}
                {!media.length&&!files.length&&<div className="vendor-media-empty"><Camera size={24}/>هنوز عکس یا ویدئویی اضافه نشده است.</div>}
              </div>
              <small>حداکثر ۸ فایل؛ تصویر تا ۱۲ مگابایت و ویدئو تا ۵۰ مگابایت. روی هر مورد بزن تا به‌عنوان رسانه اصلی انتخاب شود.</small>
            </div>
            <button className="primary vendor-submit" type="submit" disabled={busy}>{busy?"در حال ذخیره…":editingId?"ذخیره تغییرات و ارسال برای بررسی":"ثبت محصول و ارسال برای بررسی"} <PackagePlus size={17}/></button>
            <p className="vendor-form-note">محصولات فروشندگان پس از هر ثبت یا ویرایش، به‌صورت پیش‌نویس به صف بررسی مالک کجاچی می‌روند و تا تأیید منتشر نمی‌شوند.</p>
          </form>
          <div className="vendor-product-list"><div className="vendor-section-title"><div><small>فهرست فروشگاه</small><b>محصولات من</b></div><button className="vendor-save" onClick={()=>void loadWorkspace()}><CheckCircle2 size={14}/> تازه‌سازی</button></div>
            {products.length===0?<div className="empty">هنوز محصولی ثبت نکرده‌ای.</div>:products.map(item=><article className="vendor-product-row" key={item.id}>
              <div><b>{item.name}</b><small>{toman(Number(item.price_toman))} · موجودی {Number(item.stock_quantity).toLocaleString("fa-IR")} · {reviewLabel(item)}</small></div>
              <button type="button" onClick={()=>void editProduct(item)} aria-label="ویرایش محصول"><Pencil size={16}/></button>
              <button type="button" className="danger" onClick={()=>void removeProduct(item.id)} aria-label="حذف محصول"><Trash2 size={16}/></button>
            </article>)}
          </div>
        </>:null}
      </>}
      {message&&<p className="vendor-message" role="status">{message}</p>}
      <footer className="vendor-footer"><span>کجاچی · فضای فروشندگان مستقل</span><button type="button" onClick={close}>بستن</button></footer>
    </section>
  </div>;
}
