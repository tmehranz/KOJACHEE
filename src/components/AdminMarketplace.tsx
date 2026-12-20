import { useCallback,useEffect,useRef,useState,type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "./ui/DataTable";
import { Button } from "./ui/Button";
import { Badge } from "./ui/Badge";
import { Dialog,DialogClose,DialogContent,DialogDescription,DialogTitle } from "./ui/Dialog";
import { Check,ImagePlus,MessageCircle,PackagePlus,RefreshCw,Search,Store,Star,Video,XCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { adminQueryKeys } from "../lib/query-keys";
import { toman } from "../data";

type Seller={id:string;store_name:string;brand_name:string;slug:string;description:string;status:string;created_at:string;owner_user_id:string};
type PendingProduct={id:string;name:string;brand:string|null;price_toman:number;status:string;review_status:string;seller_store_id:string|null;seller_stores?:{store_name:string;brand_name:string}|null};
type Review={id:string;product_id:string;rating:number;title:string;body:string;status:string;created_at:string;products?:{name:string}|null};
type Question={id:string;product_id:string;question:string;created_at:string;products?:{name:string}|null};
type Settlement={id:string;seller_store_id:string;gross_toman:number;commission_toman:number;net_toman:number;status:"pending"|"paid";created_at:string;payment_reference:string|null;seller_stores?:{store_name:string}|null};
type ReturnRequest={id:string;order_item_id:string;reason:string;details:string;status:string;created_at:string;seller_note:string|null;refund_reference:string|null;seller_stores?:{store_name:string}|null;order_items?:{product_name_snapshot:string;quantity:number;line_total_toman:number}|null};
type Coupon={id:string;code:string;discount_type:"percent"|"fixed";discount_value:number;min_subtotal_toman:number;max_discount_toman:number|null;usage_limit:number|null;per_customer_limit:number;is_active:boolean;starts_at:string;expires_at:string|null;created_at:string};
function withTimeout<T>(task: PromiseLike<T>, milliseconds: number, label: string): Promise<T> {
 return new Promise((resolve,reject)=>{const timer=window.setTimeout(()=>reject(new Error(label)),milliseconds);Promise.resolve(task).then(value=>{window.clearTimeout(timer);resolve(value);},error=>{window.clearTimeout(timer);reject(error);});});
}
const slugFor=(value:string)=>{const latin=value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");if(latin)return latin;return "fa-"+Array.from(value.trim()).map(c=>(c.codePointAt(0)||0).toString(16)).join("-").slice(0,170);};
const empty={name:"",category:"تجهیزات سفر",price:"0",compareAt:"",stock:"0",brand:"کجاچی",sku:"",description:"",shipping:"0",shippingAdditional:"0",status:"draft"};
export default function AdminMarketplace(){
 const sellersQuery=useQuery({
  queryKey:adminQueryKeys.marketplace.sellers(),
  queryFn:async()=>{
   if(!supabase)throw new Error("اتصال پایگاه داده در دسترس نیست.");
   const {data,error}=await supabase.from("seller_stores").select("id,store_name,brand_name,slug,description,status,created_at,owner_user_id").order("created_at",{ascending:false}).limit(200);
   if(error)throw error;
   return (data||[]) as Seller[];
  },
  staleTime:30_000,
 });
 const sellers=sellersQuery.data||[];
 const [pendingProducts,setPendingProducts]=useState<PendingProduct[]>([]);
 const [reviews,setReviews]=useState<Review[]>([]);
 const [questions,setQuestions]=useState<Question[]>([]);
 const [settlements,setSettlements]=useState<Settlement[]>([]);
 const [returnRequests,setReturnRequests]=useState<ReturnRequest[]>([]);
 const [coupons,setCoupons]=useState<Coupon[]>([]);
 const [couponUsageCounts,setCouponUsageCounts]=useState<Record<string,number>>({});
 const [couponDraft,setCouponDraft]=useState({code:"",type:"percent" as "percent"|"fixed",value:"10",minimum:"0",maximum:"",usageLimit:"",perCustomer:"1",startsAt:"",expiresAt:""});
 const [commissionBps,setCommissionBps]=useState("1000");
 const [sellerAction,setSellerAction]=useState<{id:string;status:"rejected"|"suspended";label:string}|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const [product,setProduct]=useState(empty),[specText,setSpecText]=useState(""),[files,setFiles]=useState<File[]>([]),[primaryIndex,setPrimaryIndex]=useState(0);
 const fileRef=useRef<HTMLInputElement|null>(null);
 const load=useCallback(async()=>{
  if(!supabase){setLoading(false);setNotice("اتصال پایگاه داده در دسترس نیست.");return;}
  setLoading(true);
  try{
   const [p,r,q,c,b,rr,cp,cu]=await withTimeout(Promise.all([
    supabase.from("products").select("id,name,brand,price_toman,status,review_status,seller_store_id,seller_stores(store_name,brand_name)").not("seller_store_id","is",null).order("created_at",{ascending:false}).limit(200),
    supabase.from("product_reviews").select("id,product_id,rating,title,body,status,created_at,products(name)").eq("status","pending").order("created_at",{ascending:false}).limit(50),
    supabase.from("product_questions").select("id,product_id,question,created_at,products(name)").eq("status","pending").order("created_at",{ascending:false}).limit(50),
    supabase.from("marketplace_commission_settings").select("commission_bps").eq("id",true).single(),
    supabase.from("seller_settlement_batches").select("id,seller_store_id,gross_toman,commission_toman,net_toman,status,created_at,payment_reference,seller_stores(store_name)").order("created_at",{ascending:false}).limit(100),
    supabase.from("order_item_return_requests").select("id,order_item_id,order_id,customer_id,seller_store_id,reason,details,status,created_at,seller_note,refund_reference,seller_stores(store_name),order_items(product_name_snapshot,quantity,line_total_toman)").order("created_at",{ascending:false}).limit(100),
    supabase.from("discount_coupons").select("id,code,discount_type,discount_value,min_subtotal_toman,max_discount_toman,usage_limit,per_customer_limit,is_active,starts_at,expires_at,created_at").order("created_at",{ascending:false}).limit(100),
    supabase.from("discount_coupon_usages").select("coupon_id").limit(5000)
   ]),12000,"بارگذاری پنل بازارگاه بیش از ۱۲ ثانیه طول کشید.");
   if(p.error||r.error||q.error||c.error||b.error||rr.error||cp.error||cu.error)throw p.error||r.error||q.error||c.error||b.error||rr.error||cp.error||cu.error;
   setPendingProducts((p.data||[]) as unknown as PendingProduct[]);setReviews((r.data||[]) as unknown as Review[]);setQuestions((q.data||[]) as unknown as Question[]);setCommissionBps(String(c.data.commission_bps));setSettlements((b.data||[]) as unknown as Settlement[]);setReturnRequests((rr.data||[]) as unknown as ReturnRequest[]);setCoupons((cp.data||[]) as Coupon[]);setCouponUsageCounts((cu.data||[]).reduce((acc:Record<string,number>,row:{coupon_id:string})=>{acc[row.coupon_id]=(acc[row.coupon_id]||0)+1;return acc;},{}));setNotice("");
  }catch(error){setNotice("دریافت اطلاعات بازارگاه ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const updateSeller=async(id:string,status:"approved"|"rejected"|"suspended")=>{
  if(!supabase||busy)return;setBusy(true);setNotice("");
  try{const {error}=await supabase.from("seller_stores").update({status}).eq("id",id);if(error)throw error;setNotice(status==="approved"?"فروشگاه فروشنده تأیید و فعال شد.":"وضعیت فروشگاه به‌روزرسانی شد.");await sellersQuery.refetch();}
  catch(error){setNotice("تغییر وضعیت فروشنده انجام نشد: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setBusy(false);}
 };
 const reindexProductSearch=async()=>{
  if(!supabase||busy)return;
  setBusy(true);setNotice("");
  try{
   const {data,error}=await supabase.functions.invoke("meilisearch-sync",{body:{action:"reindex"}});
   if(error)throw error;
   if(data?.code==="MEILISEARCH_NOT_CONFIGURED")throw new Error("Meilisearch هنوز پیکربندی نشده است؛ جست‌وجوی PostgreSQL فعال می‌ماند.");
   if(data?.ok)setNotice("درخواست بازسازی شاخص جست‌وجو ثبت شد؛ "+Number(data.indexed||0).toLocaleString("fa-IR")+" محصول برای ایندکس ارسال شد.");
   else setNotice(data?.error||"پاسخ نامعتبر از سرویس جست‌وجو.");
  }catch(error){setNotice("بازسازی جست‌وجو انجام نشد: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setBusy(false);}
 };
 const moderateProduct=async(id:string,approved:boolean)=>{
  if(!supabase||busy)return;setBusy(true);setNotice("");
  try{const {error}=await supabase.from("products").update({status:approved?"published":"draft",review_status:approved?"approved":"rejected",published_at:approved?new Date().toISOString():null}).eq("id",id);if(error)throw error;setNotice(approved?"محصول تأیید و منتشر شد.":"محصول رد شد و منتشر نخواهد شد.");await load();}
  catch(error){setNotice("بررسی محصول ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setBusy(false);}
 };
 const moderateReview=async(id:string,approved:boolean)=>{
  if(!supabase||busy)return;setBusy(true);setNotice("");
  try{const {error}=await supabase.from("product_reviews").update({status:approved?"approved":"rejected"}).eq("id",id);if(error)throw error;setNotice(approved?"نظر تأیید و منتشر شد.":"نظر رد شد.");await load();}
  catch(error){setNotice("بررسی نظر ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setBusy(false);}
 };
 const moderateQuestion=async(id:string,approved:boolean)=>{
  if(!supabase||busy)return;setBusy(true);setNotice("");
  try{const {error}=await supabase.from("product_questions").update({status:approved?"approved":"rejected"}).eq("id",id);if(error)throw error;setNotice(approved?"پرسش تأیید و برای خریداران منتشر شد.":"پرسش رد شد.");await load();}
  catch(error){setNotice("بررسی پرسش ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setBusy(false);}
 };
 const saveCommission=async()=>{if(!supabase||busy)return;const value=Number(commissionBps);if(!Number.isInteger(value)||value<0||value>5000){setNotice("کارمزد باید بین صفر تا ۵۰ درصد باشد.");return;}setBusy(true);try{const {error}=await supabase.rpc("admin_set_marketplace_commission",{p_commission_bps:value});if(error)throw error;setNotice("نرخ کارمزد جدید ذخیره شد؛ فقط بر تسویه‌های آتی اعمال می‌شود.");await load();}catch(error){setNotice("ذخیره کارمزد ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setBusy(false);}};
 const createSettlement=async(storeId:string)=>{if(!supabase||busy)return;setBusy(true);try{const {error}=await supabase.rpc("admin_create_seller_settlement",{p_seller_store_id:storeId});if(error)throw error;setNotice("صورت‌حساب فروشنده ساخته شد. مبلغ خالص در انتظار ثبت پرداخت است.");await load();}catch(error){setNotice("ساخت صورت‌حساب ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setBusy(false);}};
 const markSettlementPaid=async(id:string)=>{if(!supabase||busy)return;const reference=window.prompt("شناسه/شماره پیگیری پرداخت واقعی را وارد کن:");if(!reference||reference.trim().length<3)return;const note=window.prompt("یادداشت پرداخت (اختیاری):")||"";setBusy(true);try{const {error}=await supabase.rpc("admin_mark_seller_settlement_paid",{p_batch_id:id,p_payment_reference:reference.trim(),p_payment_note:note});if(error)throw error;setNotice("پرداخت با شناسه پیگیری ثبت شد؛ این عملیات انتقال وجه انجام نمی‌دهد.");await load();}catch(error){setNotice("ثبت پرداخت ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setBusy(false);}};
 const updateReturn=async(item:ReturnRequest,next:"approved"|"rejected"|"received"|"refund_recorded"|"closed")=>{if(!supabase||busy)return;let reference:string|null=null;if(next==="refund_recorded"){const entered=window.prompt("شناسه پیگیری بازپرداخت واقعی را وارد کن:");if(!entered||entered.trim().length<3)return;reference=entered.trim();}const note=window.prompt("یادداشت مدیر (اختیاری):")||"";setBusy(true);try{const {error}=await supabase.rpc("admin_update_return_request",{p_request_id:item.id,p_status:next,p_refund_reference:reference,p_note:note});if(error)throw error;setNotice(next==="refund_recorded"?"بازپرداخت با شناسه پیگیری ثبت شد؛ انتقال وجه توسط این سامانه انجام نمی‌شود.":"پرونده مرجوعی بسته شد.");await load();}catch(error){setNotice("به‌روزرسانی مرجوعی ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setBusy(false);}};
 const createCoupon=async(event:FormEvent)=>{event.preventDefault();if(!supabase||busy)return;const value=Number(couponDraft.value),minimum=Number(couponDraft.minimum),maximum=couponDraft.maximum.trim()?Number(couponDraft.maximum):null,usage=couponDraft.usageLimit.trim()?Number(couponDraft.usageLimit):null,perCustomer=Number(couponDraft.perCustomer);const validValue=couponDraft.type==="percent"?Number.isInteger(value)&&value>=1&&value<=100:Number.isSafeInteger(value)&&value>0;if((couponDraft.startsAt&&couponDraft.expiresAt&&couponDraft.expiresAt<couponDraft.startsAt)||!/^[A-Za-z0-9_-]{3,40}$/.test(couponDraft.code.trim())||!validValue||!Number.isSafeInteger(minimum)||minimum<0||(maximum!==null&&(!Number.isSafeInteger(maximum)||maximum<1))||(usage!==null&&(!Number.isInteger(usage)||usage<1))||!Number.isInteger(perCustomer)||perCustomer<1){setNotice("اطلاعات کد تخفیف معتبر نیست.");return;}setBusy(true);try{const {error}=await supabase.from("discount_coupons").insert({code:couponDraft.code.trim().toUpperCase(),discount_type:couponDraft.type,discount_value:couponDraft.type==="percent"?value*100:value,min_subtotal_toman:minimum,max_discount_toman:maximum,usage_limit:usage,per_customer_limit:perCustomer,starts_at:couponDraft.startsAt?new Date(couponDraft.startsAt+"T00:00:00").toISOString():new Date().toISOString(),expires_at:couponDraft.expiresAt?new Date(couponDraft.expiresAt+"T23:59:59").toISOString():null,created_by:(await supabase.auth.getUser()).data.user?.id});if(error)throw error;setCouponDraft({code:"",type:"percent",value:"10",minimum:"0",maximum:"",usageLimit:"",perCustomer:"1",startsAt:"",expiresAt:""});setNotice("کد تخفیف ساخته شد و اعتبار آن در سمت سرور کنترل می‌شود.");await load();}catch(error){setNotice("ساخت کد تخفیف ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setBusy(false);}};
 const toggleCoupon=async(item:Coupon)=>{if(!supabase||busy)return;setBusy(true);try{const {error}=await supabase.from("discount_coupons").update({is_active:!item.is_active}).eq("id",item.id);if(error)throw error;setNotice(item.is_active?"کد تخفیف غیرفعال شد.":"کد تخفیف فعال شد.");await load();}catch(error){setNotice("تغییر وضعیت کد تخفیف ناموفق بود: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setBusy(false);}};
 const addFiles=(list:FileList|null)=>{
  if(!list)return;const next=Array.from(list);
  if(files.length+next.length>8){setNotice("حداکثر ۸ عکس یا ویدئو مجاز است.");return;}
  const accepted=next.filter(file=>{
   const image=["image/jpeg","image/png","image/webp","image/avif"].includes(file.type),video=["video/mp4","video/webm","video/quicktime"].includes(file.type);
   if(!image&&!video){setNotice("فرمت فایل پشتیبانی نمی‌شود: "+file.name);return false;}
   if(file.size>(video?50:12)*1024*1024){setNotice("حجم فایل بیش از حد مجاز است: "+file.name);return false;}
   return true;
  });
  setFiles(current=>[...current,...accepted]);if(fileRef.current)fileRef.current.value="";
 };
 const createOwnerProduct=async(event:FormEvent)=>{
  event.preventDefault();if(!supabase||busy)return;
  const price=Number(product.price),compare=product.compareAt.trim()?Number(product.compareAt):null,stock=Number(product.stock),shipping=Number(product.shipping),additional=Number(product.shippingAdditional);
  if(product.name.trim().length<2||!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(stock)||stock<0||stock>10000000){setNotice("نام، قیمت یا موجودی محصول معتبر نیست.");return;}
  if(compare!==null&&(!Number.isSafeInteger(compare)||compare<price)){setNotice("قیمت قبل از تخفیف باید حداقل برابر قیمت فروش باشد.");return;}
  if(![shipping,additional].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000)){setNotice("هزینه ارسال معتبر نیست.");return;}
  const specs=specText.split(/\r?\n/).map(line=>{const i=line.indexOf(":");return i>0?{label:line.slice(0,i).trim(),value:line.slice(i+1).trim()}:null;}).filter((row):row is {label:string;value:string}=>Boolean(row?.label&&row.value));
  if(specs.length>40||new Set(specs.map(row=>row.label)).size!==specs.length){setNotice("مشخصات فنی را با قالب «عنوان: مقدار» و بدون عنوان تکراری وارد کن.");return;}
  setBusy(true);setNotice("");
  try{
   const user=(await supabase.auth.getUser()).data.user;if(!user)throw new Error("نشست مدیر معتبر نیست.");
   const category=await supabase.from("categories").upsert({name:product.category.trim(),slug:slugFor(product.category.trim())},{onConflict:"slug"}).select("id").single();if(category.error)throw category.error;
   const inserted=await supabase.from("products").insert({
    name:product.name.trim(),slug:slugFor(product.name.trim())+"-"+Math.random().toString(36).slice(2,6),description:product.description.trim()||null,price_toman:price,
    compare_at_price_toman:compare,stock_quantity:stock,brand:product.brand.trim()||"کجاچی",sku:product.sku.trim()||null,
    shipping_fee_toman:shipping,shipping_additional_unit_toman:additional,category_id:category.data.id,
    status:product.status,review_status:"approved",seller_store_id:null,is_demo:false,published_at:product.status==="published"?new Date().toISOString():null
   }).select("id").single();
   if(inserted.error)throw inserted.error;const productId=inserted.data.id as string;
   if(specs.length){const {error}=await supabase.from("product_specifications").insert(specs.map((row,index)=>({...row,product_id:productId,sort_order:index})));if(error)throw error;}
   const imageUrls:string[]=[];
   for(let index=0;index<files.length;index++){
    const file=files[index],safe=file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-90)||"media";
    const path=user.id+"/"+productId+"/"+crypto.randomUUID()+"-"+safe;
    const upload=await supabase.storage.from("kojachee-product-media").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});if(upload.error)throw upload.error;
    const url=supabase.storage.from("kojachee-product-media").getPublicUrl(path).data.publicUrl;
    if(file.type.startsWith("image/"))imageUrls.push(url);
    const {error}=await supabase.from("product_media").insert({product_id:productId,media_type:file.type.startsWith("video/")?"video":"image",media_url:url,storage_path:path,alt_text:product.name.trim(),is_primary:index===primaryIndex,sort_order:index,uploaded_by:user.id});
    if(error)throw error;
   }
   if(imageUrls.length){const primaryFile=files[primaryIndex];
    const primaryImageIndex=files.slice(0,primaryIndex).filter(file=>file.type.startsWith("image/")).length;
    
    const chosen=primaryFile?.type.startsWith("image/")?imageUrls[primaryImageIndex]:imageUrls[0];
    const {error}=await supabase.from("products").update({gallery_urls:chosen?[chosen,...imageUrls.filter(url=>url!==chosen)]:imageUrls}).eq("id",productId);if(error)throw error;
   }
   setProduct(empty);setSpecText("");setFiles([]);setPrimaryIndex(0);setNotice("محصول کجاچی با مشخصات فنی و رسانه‌ها ثبت شد.");await load();
  }catch(error){setNotice("ثبت محصول کامل نشد: "+(error instanceof Error?error.message:"خطای نامشخص"));}
  finally{setBusy(false);}
 };
 const pendingSellerCount=sellers.filter(s=>s.status==="pending").length;
 const pendingProductCount=pendingProducts.filter(p=>p.review_status==="pending").length;
 const openReturnCount=returnRequests.filter(item=>!["closed","refund_recorded","rejected"].includes(item.status)).length;
 const attentionCount=pendingSellerCount+pendingProductCount+reviews.length+questions.length+openReturnCount;
 const jumpLinks=[["#marketplace-sellers","فروشندگان"],["#marketplace-products","بررسی کالا"],["#marketplace-returns","مرجوعی‌ها"],["#marketplace-coupons","تخفیف‌ها"],["#marketplace-settlements","تسویه‌ها"],["#marketplace-feedback","بازخوردها"],["#marketplace-create-product","ثبت محصول"]];
 const sellerColumns:ColumnDef<Seller,unknown>[]=[
  {accessorKey:"store_name",header:"فروشگاه",cell:({row})=><div><b>{row.original.store_name}</b><small>{row.original.brand_name}</small></div>},
  {accessorKey:"slug",header:"شناسه فروشگاه"},
  {accessorKey:"created_at",header:"تاریخ درخواست",cell:({getValue})=>new Date(String(getValue())).toLocaleDateString("fa-IR")},
  {accessorKey:"status",header:"وضعیت",cell:({getValue})=>{const status=String(getValue());const label:Record<string,string>={pending:"در انتظار بررسی",approved:"تأییدشده",rejected:"ردشده",suspended:"تعلیق‌شده"};return <Badge variant={status==="approved"?"success":status==="pending"?"warning":status==="rejected"?"destructive":"secondary"}>{label[status]||status}</Badge>;}},
  {id:"actions",header:"اقدامات",enableSorting:false,cell:({row})=>{const seller=row.original;return <div className="ui-data-table-actions">{seller.status==="pending"&&<><Button size="sm" onClick={()=>void updateSeller(seller.id,"approved")} disabled={busy}><Check size={14}/> تأیید</Button><Button size="sm" variant="destructive" onClick={()=>setSellerAction({id:seller.id,status:"rejected",label:"رد درخواست فروشگاه"})} disabled={busy}><XCircle size={14}/> رد</Button></>}{seller.status==="approved"&&<Button size="sm" variant="destructive" onClick={()=>setSellerAction({id:seller.id,status:"suspended",label:"تعلیق فروشگاه"})} disabled={busy}>تعلیق</Button>}</div>;}}
 ];
 const pendingRows=pendingProducts.filter(product=>product.review_status==="pending");
 const productColumns:ColumnDef<PendingProduct,unknown>[]=[
  {accessorKey:"name",header:"محصول",cell:({row})=><div><b>{row.original.name}</b><small>{row.original.brand||"بدون برند"}</small></div>},
  {id:"seller",header:"فروشنده",accessorFn:row=>row.seller_stores?.store_name||"فروشنده"},
  {accessorKey:"price_toman",header:"قیمت",cell:({getValue})=>toman(Number(getValue()))},
  {id:"actions",header:"اقدامات",enableSorting:false,cell:({row})=><div className="ui-data-table-actions"><Button size="sm" onClick={()=>void moderateProduct(row.original.id,true)} disabled={busy}><Check size={14}/> تأیید</Button><Button size="sm" variant="destructive" onClick={()=>void moderateProduct(row.original.id,false)} disabled={busy}><XCircle size={14}/> رد</Button></div>}
 ];
 return <section className="admin-marketplace">
  <div className="admin-marketplace-head"><div><h3><Store size={18}/> مدیریت بازارگاه چندفروشندگی</h3><p>مدیریت فروشگاه‌های مستقل، تأیید محصولات و نظرات کاربران؛ محصولات اصلی کجاچی نیز از همین بخش با گالری و مشخصات کامل ثبت می‌شوند.</p></div><div className="admin-marketplace-head-actions"><Button variant="outline" size="sm" type="button" onClick={()=>void reindexProductSearch()} disabled={busy}><Search size={14}/> بازسازی شاخص جست‌وجو</Button><button className="admin-secondary" type="button" onClick={()=>void load()} disabled={loading||busy}><RefreshCw size={14}/> بازخوانی</button></div></div>
  {notice&&<p className="admin-marketplace-notice" role="status">{notice}</p>}
  <Dialog open={Boolean(sellerAction)} onOpenChange={open=>{if(!open)setSellerAction(null);}}>
   <DialogContent aria-describedby="seller-action-description">
    <DialogTitle>{sellerAction?.label||"تأیید عملیات فروشنده"}</DialogTitle>
    <DialogDescription id="seller-action-description">این تغییر وضعیت در پرونده فروشگاه ثبت می‌شود. در صورت اطمینان، عملیات را تأیید کن.</DialogDescription>
    <div className="ui-dialog-actions">
     <DialogClose asChild><Button variant="outline">بازگشت</Button></DialogClose>
     <Button variant="destructive" disabled={busy||!sellerAction} onClick={()=>{if(sellerAction){const action=sellerAction;setSellerAction(null);void updateSeller(action.id,action.status);}}}>تأیید عملیات</Button>
    </div>
   </DialogContent>
  </Dialog>
  <section className="admin-marketplace-dashboard" aria-label="نمای کلی بازارگاه">
   <div className="admin-marketplace-dashboard-title"><div><b>مرکز عملیات بازارگاه</b><small>نمای لحظه‌ای صف‌ها و دسترسی سریع به عملیات پرتکرار</small></div><span className={attentionCount?"has-work":""}>{attentionCount.toLocaleString("fa-IR")} مورد نیازمند رسیدگی</span></div>
   <div className="admin-marketplace-kpis">
    <a href="#marketplace-sellers"><b>{pendingSellerCount.toLocaleString("fa-IR")}</b><small>درخواست فروشنده</small></a>
    <a href="#marketplace-products"><b>{pendingProductCount.toLocaleString("fa-IR")}</b><small>محصول در انتظار</small></a>
    <a href="#marketplace-returns"><b>{openReturnCount.toLocaleString("fa-IR")}</b><small>پرونده باز مرجوعی</small></a>
    <a href="#marketplace-feedback"><b>{(reviews.length+questions.length).toLocaleString("fa-IR")}</b><small>نظر و پرسش جدید</small></a>
   </div>
   <nav className="admin-marketplace-shortcuts" aria-label="میانبرهای مدیریت">{jumpLinks.map(([href,label])=><a key={href} href={href}>{label}</a>)}</nav>
   {sellers.length===0&&pendingProducts.length===0&&settlements.length===0&&coupons.length===0&&<p className="admin-marketplace-onboarding">بازارگاه هنوز داده عملیاتی ندارد. برای شروع، ابتدا فروشگاه آزمایشی/واقعی فروشنده را ثبت و تأیید کنید؛ سپس محصول، سفارش و تسویه در این داشبورد قابل مدیریت و آزمون خواهد بود.</p>}
  </section>
  <section id="marketplace-settlements" className="admin-marketplace-panel admin-settlement-panel"><h4>کارمزد و تسویه فروشندگان</h4><div className="admin-marketplace-row"><div><b>کارمزد پلتفرم (درصد)</b><small>مقدار فعلی: {(Number(commissionBps)/100).toLocaleString("fa-IR")}٪ · فقط روی تسویه‌های جدید</small></div><input aria-label="درصد کارمزد" type="number" min="0" max="50" step="0.5" value={String(Number(commissionBps)/100)} onChange={e=>setCommissionBps(String(Math.round(Number(e.target.value)*100)))}/><button type="button" onClick={()=>void saveCommission()} disabled={busy}>ذخیره نرخ</button></div><p>برای هر فروشگاه تأییدشده، صورت‌حساب فقط از اقلام تحویل‌شده و سفارش‌های پرداخت‌شده ساخته می‌شود؛ هر قلم سفارش فقط یک‌بار وارد تسویه خواهد شد.</p>{sellers.filter(s=>s.status==="approved").map(s=><article className="admin-marketplace-row" key={s.id}><div><b>{s.store_name}</b><small>{s.brand_name}</small></div><button type="button" onClick={()=>void createSettlement(s.id)} disabled={busy}>ایجاد صورت‌حساب جدید</button></article>)}<h4>سوابق تسویه</h4>{settlements.length===0?<p>هنوز صورت‌حسابی ثبت نشده است.</p>:settlements.map(item=><article className="admin-marketplace-row" key={item.id}><div><b>{item.seller_stores?.store_name||"فروشگاه"} · {toman(Number(item.net_toman))}</b><small>فروش پس از تخفیف: {toman(Number(item.gross_toman))} · کارمزد: {toman(Number(item.commission_toman))} · {new Date(item.created_at).toLocaleDateString("fa-IR")} · {item.status==="paid"?"پرداخت ثبت‌شده":"در انتظار پرداخت"}</small>{item.payment_reference&&<small>پیگیری: {item.payment_reference}</small>}</div>{item.status==="pending"&&<button type="button" onClick={()=>void markSettlementPaid(item.id)} disabled={busy}>ثبت پرداخت انجام‌شده</button>}</article>)}</section>
  <section id="marketplace-returns" className="admin-marketplace-panel admin-return-panel"><h4>درخواست‌های مرجوعی و شکایت کالا <span>{returnRequests.filter(item=>!["closed","refund_recorded","rejected"].includes(item.status)).length.toLocaleString("fa-IR")}</span></h4>{returnRequests.length===0?<p>درخواست مرجوعی ثبت نشده است.</p>:returnRequests.map(item=><article className="admin-marketplace-review" key={item.id}><div><b>{item.order_items?.product_name_snapshot||"قلم سفارش"} × {Number(item.order_items?.quantity||0).toLocaleString("fa-IR")}</b><small>{item.seller_stores?.store_name||"محصول کجاچی"} · {new Date(item.created_at).toLocaleDateString("fa-IR")} · {item.status}</small></div><p>دلیل: {item.reason} · {item.details||"بدون توضیح تکمیلی"}</p>{item.seller_note&&<small>یادداشت فروشنده: {item.seller_note}</small>}{item.refund_reference&&<small>شناسه بازپرداخت: {item.refund_reference}</small>}<div className="admin-marketplace-review-actions">{item.status==="requested"&&<><button type="button" onClick={()=>void updateReturn(item,"approved")} disabled={busy}>تأیید درخواست</button><button type="button" className="danger" onClick={()=>void updateReturn(item,"rejected")} disabled={busy}>رد درخواست</button></>}{item.status==="approved"&&<button type="button" onClick={()=>void updateReturn(item,"received")} disabled={busy}>ثبت دریافت کالا</button>}{item.status==="received"&&<button type="button" onClick={()=>void updateReturn(item,"refund_recorded")} disabled={busy}>ثبت بازپرداخت انجام‌شده</button>}{["rejected","refund_recorded"].includes(item.status)&&<button type="button" onClick={()=>void updateReturn(item,"closed")} disabled={busy}>بستن پرونده</button>}</div></article>)}</section>
  <section id="marketplace-coupons" className="admin-marketplace-panel admin-coupon-panel"><h4>کدهای تخفیف و کمپین فروش</h4><form className="admin-product-form" onSubmit={createCoupon}><div className="admin-marketplace-form-grid"><label className="admin-field"><span>کد تخفیف</span><input value={couponDraft.code} onChange={e=>setCouponDraft(v=>({...v,code:e.target.value.toUpperCase()}))} maxLength={40} required placeholder="KOJACHEE10"/></label><label className="admin-field"><span>نوع تخفیف</span><select value={couponDraft.type} onChange={e=>setCouponDraft(v=>({...v,type:e.target.value as "percent"|"fixed"}))}><option value="percent">درصدی</option><option value="fixed">مبلغ ثابت (تومان)</option></select></label><label className="admin-field"><span>{couponDraft.type==="percent"?"درصد تخفیف":"مبلغ تخفیف (تومان)"}</span><input type="number" min="1" max={couponDraft.type==="percent"?100:undefined} value={couponDraft.value} onChange={e=>setCouponDraft(v=>({...v,value:e.target.value}))} required/></label><label className="admin-field"><span>حداقل مبلغ سبد (تومان)</span><input type="number" min="0" value={couponDraft.minimum} onChange={e=>setCouponDraft(v=>({...v,minimum:e.target.value}))}/></label><label className="admin-field"><span>سقف تخفیف (تومان، اختیاری)</span><input type="number" min="1" value={couponDraft.maximum} onChange={e=>setCouponDraft(v=>({...v,maximum:e.target.value}))}/></label><label className="admin-field"><span>کل دفعات استفاده (خالی = نامحدود)</span><input type="number" min="1" value={couponDraft.usageLimit} onChange={e=>setCouponDraft(v=>({...v,usageLimit:e.target.value}))}/></label><label className="admin-field"><span>سهمیه هر مشتری</span><input type="number" min="1" value={couponDraft.perCustomer} onChange={e=>setCouponDraft(v=>({...v,perCustomer:e.target.value}))}/></label><label className="admin-field"><span>شروع اعتبار (اختیاری)</span><input type="date" value={couponDraft.startsAt} onChange={e=>setCouponDraft(v=>({...v,startsAt:e.target.value}))}/></label><label className="admin-field"><span>آخرین روز اعتبار (اختیاری)</span><input type="date" value={couponDraft.expiresAt} onChange={e=>setCouponDraft(v=>({...v,expiresAt:e.target.value}))}/></label></div><button className="admin-action" type="submit" disabled={busy}>ساخت کد تخفیف</button></form>{coupons.length===0?<p>هنوز کد تخفیفی تعریف نشده است.</p>:coupons.map(item=><article className="admin-marketplace-row" key={item.id}><div><b>{item.code} · {item.discount_type==="percent"?(item.discount_value/100).toLocaleString("fa-IR")+"٪":toman(item.discount_value)}</b><small>حداقل سبد: {toman(Number(item.min_subtotal_toman))} · {(item.usage_limit?("سقف کل "+item.usage_limit):"استفاده نامحدود")} · استفاده: {(couponUsageCounts[item.id]||0).toLocaleString("fa-IR")}{item.usage_limit?"/"+item.usage_limit.toLocaleString("fa-IR"):"/∞"} · {item.is_active?"فعال":"غیرفعال"}{item.starts_at&&new Date(item.starts_at)>new Date()?" · زمان‌بندی‌شده":""}{item.expires_at?" · پایان "+new Date(item.expires_at).toLocaleDateString("fa-IR"):""}</small></div><button type="button" onClick={()=>void toggleCoupon(item)} disabled={busy}>{item.is_active?"غیرفعال‌سازی":"فعال‌سازی"}</button></article>)}</section>
  <div className="admin-marketplace-columns">
   <section id="marketplace-sellers" className="admin-marketplace-panel"><h4>درخواست فروشندگان <span>{sellers.filter(s=>s.status==="pending").length.toLocaleString("fa-IR")}</span></h4>
    {sellersQuery.isLoading?<p>در حال دریافت فهرست فروشندگان…</p>:sellersQuery.isError?<p role="alert">دریافت فروشندگان ناموفق بود: {sellersQuery.error instanceof Error?sellersQuery.error.message:"خطای نامشخص"}</p>:<DataTable columns={sellerColumns} data={sellers} getRowId={row=>row.id} pageSize={8} searchPlaceholder="جست‌وجوی فروشگاه، برند یا شناسه…" emptyLabel="درخواستی ثبت نشده است."/>}
   </section>
   <section id="marketplace-products" className="admin-marketplace-panel"><h4>محصولات در انتظار بررسی <span>{pendingRows.length.toLocaleString("fa-IR")}</span></h4>
    {pendingRows.length===0?<p>محصولی در صف بررسی نیست.</p>:<DataTable columns={productColumns} data={pendingRows} getRowId={row=>row.id} pageSize={8} searchPlaceholder="جست‌وجوی نام کالا یا فروشنده…" emptyLabel="محصولی در صف بررسی نیست."/>}
   </section>
  </div>
  <section id="marketplace-feedback" className="admin-marketplace-panel admin-marketplace-reviews"><h4><Star size={16}/> نظرات در انتظار تأیید <span>{reviews.length.toLocaleString("fa-IR")}</span></h4>
   {reviews.length===0?<p>نظر جدیدی در انتظار بررسی نیست.</p>:reviews.map(r=><article className="admin-marketplace-review" key={r.id}><div><b>{r.products?.name||"محصول"}</b><span>{"★".repeat(r.rating)}{"☆".repeat(5-r.rating)}</span></div><strong>{r.title||"بدون عنوان"}</strong><p>{r.body}</p><div className="admin-marketplace-review-actions"><button type="button" onClick={()=>void moderateReview(r.id,true)} disabled={busy}><Check size={14}/> تأیید و انتشار</button><button type="button" className="danger" onClick={()=>void moderateReview(r.id,false)} disabled={busy}><XCircle size={14}/> رد نظر</button></div></article>)}
  </section>
  <section className="admin-marketplace-panel admin-marketplace-questions"><h4><MessageCircle size={16}/> پرسش‌های محصولات در انتظار تأیید <span>{questions.length.toLocaleString("fa-IR")}</span></h4>
   {questions.length===0?<p>پرسش جدیدی در انتظار بررسی نیست.</p>:questions.map(q=><article className="admin-marketplace-review" key={q.id}><div><b>{q.products?.name||"محصول"}</b><small>{new Date(q.created_at).toLocaleDateString("fa-IR")}</small></div><p>{q.question}</p><div className="admin-marketplace-review-actions"><button type="button" onClick={()=>void moderateQuestion(q.id,true)} disabled={busy}><Check size={14}/> تأیید و انتشار</button><button type="button" className="danger" onClick={()=>void moderateQuestion(q.id,false)} disabled={busy}><XCircle size={14}/> رد پرسش</button></div></article>)}
  </section>
  <details id="marketplace-create-product" className="admin-marketplace-create"><summary><PackagePlus size={17}/> افزودن محصول جدید کجاچی با مشخصات و گالری کامل</summary>
   <form className="admin-product-form" onSubmit={createOwnerProduct}>
    <div className="admin-marketplace-form-grid">
     <label className="admin-field"><span>نام محصول</span><input value={product.name} onChange={e=>setProduct(v=>({...v,name:e.target.value}))} required/></label>
     <label className="admin-field"><span>دسته‌بندی</span><input value={product.category} onChange={e=>setProduct(v=>({...v,category:e.target.value}))} required/></label>
     <label className="admin-field"><span>قیمت (تومان)</span><input type="number" min="0" value={product.price} onChange={e=>setProduct(v=>({...v,price:e.target.value}))} required/></label>
     <label className="admin-field"><span>قیمت قبل از تخفیف</span><input type="number" min="0" value={product.compareAt} onChange={e=>setProduct(v=>({...v,compareAt:e.target.value}))}/></label>
     <label className="admin-field"><span>موجودی</span><input type="number" min="0" value={product.stock} onChange={e=>setProduct(v=>({...v,stock:e.target.value}))}/></label>
     <label className="admin-field"><span>برند</span><input value={product.brand} onChange={e=>setProduct(v=>({...v,brand:e.target.value}))}/></label>
     <label className="admin-field"><span>کد کالا</span><input value={product.sku} onChange={e=>setProduct(v=>({...v,sku:e.target.value}))}/></label>
     <label className="admin-field"><span>هزینه پایه ارسال</span><input type="number" min="0" value={product.shipping} onChange={e=>setProduct(v=>({...v,shipping:e.target.value}))}/></label>
     <label className="admin-field"><span>هزینه هر واحد اضافه</span><input type="number" min="0" value={product.shippingAdditional} onChange={e=>setProduct(v=>({...v,shippingAdditional:e.target.value}))}/></label>
     <label className="admin-field"><span>وضعیت اولیه</span><select value={product.status} onChange={e=>setProduct(v=>({...v,status:e.target.value}))}><option value="draft">پیش‌نویس</option><option value="published">انتشار فوری</option></select></label>
    </div>
    <label className="admin-field"><span>توضیحات کامل محصول</span><textarea rows={4} value={product.description} onChange={e=>setProduct(v=>({...v,description:e.target.value}))}/></label>
    <label className="admin-field"><span>مشخصات فنی (هر خط: عنوان: مقدار)</span><textarea rows={5} value={specText} onChange={e=>setSpecText(e.target.value)} placeholder={"وزن: ۱.۲ کیلوگرم\nجنس بدنه: آلومینیوم\nظرفیت: دو نفر"}/></label>
    <div className="admin-marketplace-media"><label className="admin-field"><span>افزودن چند عکس یا ویدئو</span><input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" onChange={e=>addFiles(e.target.files)}/></label>
     <small>حداکثر ۸ فایل؛ عکس تا ۱۲ ویدئو تا ۵۰ مگابایت. یکی از موارد را به‌عنوان رسانه اصلی انتخاب کن.</small>
     <div>{files.map((file,index)=><button type="button" key={file.name+index} className={primaryIndex===index?"selected":""} onClick={()=>setPrimaryIndex(index)}>{file.type.startsWith("video/")?<Video size={18}/>:<ImagePlus size={18}/>}<span>{file.name}</span>{primaryIndex===index&&<b>رسانه اصلی</b>}</button>)}</div>
    </div>
    <button className="admin-action" type="submit" disabled={busy}>{busy?"در حال ثبت…":"ثبت محصول کجاچی"}</button>
   </form>
  </details>
  {loading&&<p>در حال دریافت داده‌های بازارگاه…</p>}
 </section>;
}
