import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, Building2, Check, ChevronDown, CirclePlus, Database, Lightbulb, MapPin, Pencil, Phone, Search, ShieldCheck, Store, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type Supplier = {
  id:string; name:string; phone:string|null; email:string|null; website:string|null; address:string|null;
  verification_status:string; notes:string|null; city:string|null; supplier_type:string; priority_rank:number|null;
  source_url:string|null; instagram_url:string|null; telegram_url:string|null; whatsapp:string|null;
  products_summary:string|null; contact_verification_status:string; last_verified_at:string|null;
};
type Product = {id:string;name:string;brand:string|null;sku:string|null;status:string;is_demo:boolean;price_toman:number;category_name:string};
type Idea = {
  id:string; title:string; slug:string; summary:string; problem:string; operation:string; differentiation:string;
  materials:unknown; manufacturing_process:string; equipment:string; skills:string; outsourcing:string;
  complexity:string; prototype_time_days:number|null; prototype_cost_min_toman:number|null; prototype_cost_max_toman:number|null;
  pilot_plan:string; qc_tests:unknown; target_customers:string; use_cases:string; competitive_advantage:string;
  risks:unknown; mitigations:string; scores:Record<string,number>; next_step:string; required_workshop:string;
  status:string; report_date:string|null; record_origin:string; source_urls:string[];
};
const supplierTypeLabels:Record<string,string>={manufacturer:"تولیدکننده مستقیم",importer:"واردکننده اصلی",distributor:"پخش‌کننده",wholesaler:"عمده‌فروش",retailer:"خرده‌فروش",unknown:"نوع تأمین‌کننده نامشخص"};
const verifyLabels:Record<string,string>={verified:"تأییدشده",unverified:"تأییدنشده",needs_review:"نیازمند بررسی"};
const rankLabels:Record<number,string>={1:"قم",2:"تهران",3:"اصفهان",4:"اراک",5:"ساوه",6:"سلفچگان و اطراف قم",7:"سایر شهرها"};
const initialSupplier={name:"",phone:"",email:"",website:"",address:"",city:"",supplier_type:"unknown",priority_rank:"",source_url:"",instagram_url:"",telegram_url:"",whatsapp:"",products_summary:"",contact_verification_status:"unverified",notes:""};
const initialIdea={title:"",summary:"",problem:"",operation:"",differentiation:"",materials:"",manufacturing_process:"",equipment:"",skills:"",outsourcing:"",complexity:"medium",prototype_time_days:"",prototype_cost_min_toman:"",prototype_cost_max_toman:"",pilot_plan:"",qc_tests:"",target_customers:"",use_cases:"",competitive_advantage:"",risks:"",mitigations:"",scores:"",next_step:"",required_workshop:"",source_urls:"",report_date:new Date().toISOString().slice(0,10)};
const slugify=(s:string)=>s.toLowerCase().trim().replace(/[^a-z0-9\u0600-\u06ff]+/g,"-").replace(/^-|-$/g,"").slice(0,70)+"-"+Date.now().toString(36);
const listText=(value:unknown)=>Array.isArray(value)?value.map(x=>typeof x==="string"?x:JSON.stringify(x)).join("، "):typeof value==="string"?value:"";
const money=(value:number|null)=>value==null?"نامشخص":new Intl.NumberFormat("fa-IR").format(value)+" تومان";
const PAGE_SIZE=100;

export default function AdminResearchBank({initialTab="suppliers"}:{initialTab?:"suppliers"|"ideas"}){
 const [tab,setTab]=useState<"products"|"suppliers"|"ideas">(initialTab);
 const [productRows,setProductRows]=useState<Product[]>([]);
 const [productHasMore,setProductHasMore]=useState(false);
 const [loadingMoreProducts,setLoadingMoreProducts]=useState(false);
 const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [ideas,setIdeas]=useState<Idea[]>([]);
 const [loading,setLoading]=useState(true);
 const [supplierHasMore,setSupplierHasMore]=useState(false);
 const [ideaHasMore,setIdeaHasMore]=useState(false);
 const [loadingMoreSuppliers,setLoadingMoreSuppliers]=useState(false);
 const [loadingMoreIdeas,setLoadingMoreIdeas]=useState(false);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [search,setSearch]=useState("");
 const [globalSuppliers,setGlobalSuppliers]=useState<Supplier[]|null>(null);
 const [globalIdeas,setGlobalIdeas]=useState<Idea[]|null>(null);
 const [globalProducts,setGlobalProducts]=useState<Product[]|null>(null);
 const [searchingAll,setSearchingAll]=useState(false);
 const [searchError,setSearchError]=useState("");
 const [supplierTypeFilter,setSupplierTypeFilter]=useState("all");
 const [supplierCityFilter,setSupplierCityFilter]=useState("all");
 const [supplierStatusFilter,setSupplierStatusFilter]=useState("all");
 const [supplierSort,setSupplierSort]=useState("priority");
 const [ideaStatusFilter,setIdeaStatusFilter]=useState("all");
 const [ideaSort,setIdeaSort]=useState("newest");
 const [productCategoryFilter,setProductCategoryFilter]=useState("all");
 const [productStatusFilter,setProductStatusFilter]=useState("all");
 const [productSort,setProductSort]=useState("recent");
 const [showSupplierForm,setShowSupplierForm]=useState(false);
 const [editingSupplier,setEditingSupplier]=useState<string|null>(null);
 const [supplierDraft,setSupplierDraft]=useState(initialSupplier);
 const [showIdeaForm,setShowIdeaForm]=useState(false);
 const [ideaDraft,setIdeaDraft]=useState(initialIdea);
 const [editingIdea,setEditingIdea]=useState<string|null>(null);

 const load=async()=>{
  if(!supabase){setError("اتصال پایگاه داده تنظیم نشده است.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const [s,i,p]=await Promise.all([
    supabase.from("suppliers").select("id,name,phone,email,website,address,verification_status,notes,city,supplier_type,priority_rank,source_url,instagram_url,telegram_url,whatsapp,products_summary,contact_verification_status,last_verified_at").order("priority_rank",{ascending:true,nullsFirst:false}).order("name").range(0,PAGE_SIZE-1).abortSignal(AbortSignal.timeout(12000)),
    supabase.from("product_ideas").select("*").order("created_at",{ascending:false}).range(0,PAGE_SIZE-1).abortSignal(AbortSignal.timeout(12000)),
    supabase.from("products").select("id,name,brand,sku,status,is_demo,price_toman,categories(name)").order("updated_at",{ascending:false}).range(0,PAGE_SIZE-1).abortSignal(AbortSignal.timeout(12000))
   ]);
   if(s.error)throw s.error;if(i.error)throw i.error;if(p.error)throw p.error;
   setSuppliers((s.data||[]) as Supplier[]);setIdeas((i.data||[]) as Idea[]);setProductRows((p.data||[]).map((row:any)=>({...row,category_name:row.categories?.name||"بدون دسته‌بندی"})) as Product[]);setProductHasMore((p.data||[]).length===PAGE_SIZE);
   setSupplierHasMore((s.data||[]).length===PAGE_SIZE);setIdeaHasMore((i.data||[]).length===PAGE_SIZE);
  }catch(e){setError(e instanceof Error?e.message:"دریافت بانک تحقیقاتی ناموفق بود.");}
  finally{setLoading(false);}
 };
 useEffect(()=>{void load();},[]);
 useEffect(()=>{
  const term=search.trim().replace(/[^a-zA-Z0-9\u0600-\u06FF\s_-]/g," ").replace(/\s+/g," ").trim();
  if(!supabase||term.length<2){setGlobalSuppliers(null);setGlobalIdeas(null);setGlobalProducts(null);setSearchingAll(false);setSearchError("");return;}
  let active=true;
  const timer=window.setTimeout(async()=>{
   setSearchingAll(true);setSearchError("");
   if(tab==="suppliers")setGlobalSuppliers(null);else if(tab==="ideas")setGlobalIdeas(null);else setGlobalProducts(null);
   const pattern=`%${term}%`;
   try{
    if(tab==="suppliers"){
     const {data,error}=await supabase.from("suppliers").select("id,name,phone,email,website,address,verification_status,notes,city,supplier_type,priority_rank,source_url,instagram_url,telegram_url,whatsapp,products_summary,contact_verification_status,last_verified_at").or(`name.ilike.${pattern},city.ilike.${pattern},phone.ilike.${pattern},email.ilike.${pattern},products_summary.ilike.${pattern},address.ilike.${pattern}`).order("priority_rank",{ascending:true,nullsFirst:false}).order("name").range(0,999).abortSignal(AbortSignal.timeout(15000));
     if(error)throw error;if(active)setGlobalSuppliers((data||[]) as Supplier[]);
    }else if(tab==="ideas"){
     const {data,error}=await supabase.from("product_ideas").select("*").or(`title.ilike.${pattern},summary.ilike.${pattern},problem.ilike.${pattern},target_customers.ilike.${pattern},use_cases.ilike.${pattern},operation.ilike.${pattern}`).order("created_at",{ascending:false}).range(0,999).abortSignal(AbortSignal.timeout(15000));
     if(error)throw error;if(active)setGlobalIdeas((data||[]) as Idea[]);
    }else{
     const {data,error}=await supabase.from("products").select("id,name,brand,sku,status,is_demo,price_toman,categories(name)").or(`name.ilike.${pattern},brand.ilike.${pattern},sku.ilike.${pattern}`).order("updated_at",{ascending:false}).range(0,999).abortSignal(AbortSignal.timeout(15000));
     if(error)throw error;if(active)setGlobalProducts((data||[]).map((row:any)=>({...row,category_name:row.categories?.name||"بدون دسته‌بندی"})) as Product[]);
    }
   }catch(err){if(active){setSearchError(err instanceof Error?err.message:"جست‌وجوی سراسری ناموفق بود.");setGlobalSuppliers(null);setGlobalIdeas(null);setGlobalProducts(null);}}
   finally{if(active)setSearchingAll(false);}
  },350);
  return ()=>{active=false;window.clearTimeout(timer);};
 },[search,tab]);
 const loadMoreSuppliers=async()=>{
  if(!supabase||loadingMoreSuppliers||!supplierHasMore)return;
  setLoadingMoreSuppliers(true);
  try{
   const from=suppliers.length;
   const {data,error}=await supabase.from("suppliers").select("id,name,phone,email,website,address,verification_status,notes,city,supplier_type,priority_rank,source_url,instagram_url,telegram_url,whatsapp,products_summary,contact_verification_status,last_verified_at").order("priority_rank",{ascending:true,nullsFirst:false}).order("name").range(from,from+PAGE_SIZE-1).abortSignal(AbortSignal.timeout(12000));
   if(error)throw error;
   const rows=(data||[]) as Supplier[];
   setSuppliers(current=>{const seen=new Set(current.map(item=>item.id));return [...current,...rows.filter(item=>!seen.has(item.id))];});
   setSupplierHasMore(rows.length===PAGE_SIZE);
  }catch(e){setNotice("بارگذاری ادامه تأمین‌کنندگان ناموفق بود: "+(e instanceof Error?e.message:"خطای نامشخص"));}
  finally{setLoadingMoreSuppliers(false);}
 };
 const loadMoreIdeas=async()=>{
  if(!supabase||loadingMoreIdeas||!ideaHasMore)return;
  setLoadingMoreIdeas(true);
  try{
   const from=ideas.length;
   const {data,error}=await supabase.from("product_ideas").select("*").order("created_at",{ascending:false}).range(from,from+PAGE_SIZE-1).abortSignal(AbortSignal.timeout(12000));
   if(error)throw error;
   const rows=(data||[]) as Idea[];
   setIdeas(current=>{const seen=new Set(current.map(item=>item.id));return [...current,...rows.filter(item=>!seen.has(item.id))];});
   setIdeaHasMore(rows.length===PAGE_SIZE);
  }catch(e){setNotice("بارگذاری ادامه ایده‌ها ناموفق بود: "+(e instanceof Error?e.message:"خطای نامشخص"));}
  finally{setLoadingMoreIdeas(false);}
 };
 const loadMoreProducts=async()=>{
  if(!supabase||loadingMoreProducts||!productHasMore)return;
  setLoadingMoreProducts(true);
  try{const from=productRows.length;const {data,error}=await supabase.from("products").select("id,name,brand,sku,status,is_demo,price_toman,categories(name)").order("updated_at",{ascending:false}).range(from,from+PAGE_SIZE-1).abortSignal(AbortSignal.timeout(12000));if(error)throw error;const rows=(data||[]).map((row:any)=>({...row,category_name:row.categories?.name||"بدون دسته‌بندی"})) as Product[];setProductRows(current=>{const seen=new Set(current.map(item=>item.id));return [...current,...rows.filter(item=>!seen.has(item.id))];});setProductHasMore(rows.length===PAGE_SIZE);}catch(err){setNotice("بارگذاری ادامه محصولات ناموفق بود: "+(err instanceof Error?err.message:"خطای نامشخص"));}finally{setLoadingMoreProducts(false);}
 };
 const supplierSource=globalSuppliers??suppliers;
 const ideaSource=globalIdeas??ideas;
 const productSource=globalProducts??productRows;
 const filteredSuppliers=useMemo(()=>supplierSource.filter(x=>(supplierTypeFilter==="all"||x.supplier_type===supplierTypeFilter)&&(supplierCityFilter==="all"||x.city===supplierCityFilter)&&(supplierStatusFilter==="all"||x.contact_verification_status===supplierStatusFilter)).sort((a,b)=>supplierSort==="name"?a.name.localeCompare(b.name,"fa"):supplierSort==="city"?(a.city||"").localeCompare(b.city||"","fa"):(a.priority_rank??99)-(b.priority_rank??99)),[supplierSource,supplierTypeFilter,supplierCityFilter,supplierStatusFilter,supplierSort]);
 const filteredIdeas=useMemo(()=>ideaSource.filter(x=>ideaStatusFilter==="all"||x.status===ideaStatusFilter).sort((a,b)=>ideaSort==="title"?a.title.localeCompare(b.title,"fa"):ideaSort==="cost"?(a.prototype_cost_min_toman??Number.MAX_SAFE_INTEGER)-(b.prototype_cost_min_toman??Number.MAX_SAFE_INTEGER):0),[ideaSource,ideaStatusFilter,ideaSort]);
 const filteredProducts=useMemo(()=>productSource.filter(x=>(productCategoryFilter==="all"||x.category_name===productCategoryFilter)&&(productStatusFilter==="all"||(productStatusFilter==="demo"?x.is_demo:x.status===productStatusFilter))).sort((a,b)=>productSort==="name"?a.name.localeCompare(b.name,"fa"):productSort==="brand"?(a.brand||"").localeCompare(b.brand||"","fa"):0),[productSource,productCategoryFilter,productStatusFilter,productSort]);
 const supplierGroups=useMemo(()=>filteredSuppliers.reduce<Record<string,Supplier[]>>((groups,item)=>{const key=supplierTypeLabels[item.supplier_type]||"سایر تأمین‌کنندگان";(groups[key]??=[]).push(item);return groups;},{}),[filteredSuppliers]);
 const ideaGroups=useMemo(()=>filteredIdeas.reduce<Record<string,Idea[]>>((groups,item)=>{const key=({draft:"پیش‌نویس",needs_research:"نیازمند تحقیق",parked:"متوقف",rejected:"ردشده",approved_for_mvp:"تأیید برای MVP",approved_for_roadmap:"تأیید نقشه راه"} as Record<string,string>)[item.status]||"سایر وضعیت‌ها";(groups[key]??=[]).push(item);return groups;},{}),[filteredIdeas]);
 const resetSupplier=()=>{setSupplierDraft(initialSupplier);setEditingSupplier(null);setShowSupplierForm(false);};
 const resetIdea=()=>{setIdeaDraft(initialIdea);setEditingIdea(null);setShowIdeaForm(false);};
 const editIdea=(idea:Idea)=>{
  setIdeaDraft({
   title:idea.title,summary:idea.summary,problem:idea.problem,operation:idea.operation,differentiation:idea.differentiation,
   materials:listText(idea.materials),manufacturing_process:idea.manufacturing_process,equipment:idea.equipment,skills:idea.skills,outsourcing:idea.outsourcing,
   complexity:idea.complexity,prototype_time_days:idea.prototype_time_days?String(idea.prototype_time_days):"",
   prototype_cost_min_toman:idea.prototype_cost_min_toman?String(idea.prototype_cost_min_toman):"",
   prototype_cost_max_toman:idea.prototype_cost_max_toman?String(idea.prototype_cost_max_toman):"",
   pilot_plan:idea.pilot_plan,qc_tests:listText(idea.qc_tests),target_customers:idea.target_customers,use_cases:idea.use_cases,
   competitive_advantage:idea.competitive_advantage,risks:listText(idea.risks),mitigations:idea.mitigations,
   scores:JSON.stringify(idea.scores||{},null,2),next_step:idea.next_step,required_workshop:idea.required_workshop,
   source_urls:(idea.source_urls||[]).join("\\n"),report_date:idea.report_date||new Date().toISOString().slice(0,10)
  });
  setEditingIdea(idea.id);setShowIdeaForm(true);
 };
 const changeIdeaStatus=async(idea:Idea,status:string)=>{
  if(!supabase||saving)return;
  if(status==="approved_for_mvp"||status==="approved_for_roadmap"){
   const sources=idea.source_urls||[];
   if(!sources.length||!idea.report_date||!idea.problem.trim()||!idea.pilot_plan.trim()||!idea.target_customers.trim()||!Array.isArray(idea.risks)||!idea.risks.length||!idea.scores||!Object.keys(idea.scores).length||!idea.next_step.trim()){
    setNotice("برای تغییر وضعیت ایده، ابتدا منبع، تاریخ تحقیق، مسئله، پایلوت، مشتری هدف، ریسک، امتیاز و گام بعدی را تکمیل کن.");return;
   }
  }
  setSaving(true);setNotice("");
  try{const {error}=await supabase.from("product_ideas").update({status,updated_at:new Date().toISOString()}).eq("id",idea.id).abortSignal(AbortSignal.timeout(12000));if(error)throw error;await load();setNotice("وضعیت ایده به‌روزرسانی شد.");}
  catch(err){setNotice("تغییر وضعیت ایده انجام نشد: "+(err instanceof Error?err.message:"خطای نامشخص"));}
  finally{setSaving(false);}
 };
 const editSupplier=(s:Supplier)=>{setSupplierDraft({name:s.name,phone:s.phone||"",email:s.email||"",website:s.website||"",address:s.address||"",city:s.city||"",supplier_type:s.supplier_type||"unknown",priority_rank:s.priority_rank?String(s.priority_rank):"",source_url:s.source_url||"",instagram_url:s.instagram_url||"",telegram_url:s.telegram_url||"",whatsapp:s.whatsapp||"",products_summary:s.products_summary||"",contact_verification_status:s.contact_verification_status||"unverified",notes:s.notes||""});setEditingSupplier(s.id);setShowSupplierForm(true);};
 const saveSupplier=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||saving)return;
  if(supplierDraft.name.trim().length<2){setNotice("نام تأمین‌کننده معتبر نیست.");return;}
  setSaving(true);setNotice("");
  try{
   const rank=supplierDraft.priority_rank?Number(supplierDraft.priority_rank):null;
   const sourceUrl=supplierDraft.source_url.trim()||null;
   const phone=supplierDraft.phone.trim()||null,email=supplierDraft.email.trim()||null,website=supplierDraft.website.trim()||null;
   const contactVerified=supplierDraft.contact_verification_status==="verified";
   const validUrl=(value:string|null)=>{if(!value)return false;try{const url=new URL(value);return url.protocol==="http:"||url.protocol==="https:";}catch{return false;}};
   if(website&&!validUrl(website)){setNotice("وب‌سایت باید نشانی HTTP یا HTTPS معتبر باشد.");return;}
   if(contactVerified&&(!validUrl(sourceUrl)||!(phone||email||website))){setNotice("تأیید تماس به منبع قابل پیگیری و حداقل یک راه تماس نیاز دارد.");return;}
   const payload={name:supplierDraft.name.trim(),phone,email,website,address:supplierDraft.address.trim()||null,city:supplierDraft.city.trim()||null,supplier_type:supplierDraft.supplier_type,priority_rank:rank,source_url:sourceUrl,instagram_url:supplierDraft.instagram_url.trim()||null,telegram_url:supplierDraft.telegram_url.trim()||null,whatsapp:supplierDraft.whatsapp.trim()||null,products_summary:supplierDraft.products_summary.trim()||null,contact_verification_status:supplierDraft.contact_verification_status,verification_status:contactVerified?"verified":"unverified",last_verified_at:contactVerified?new Date().toISOString():null,notes:supplierDraft.notes.trim()||null};
   const q=editingSupplier?supabase.from("suppliers").update(payload).eq("id",editingSupplier):supabase.from("suppliers").insert(payload);
   const {error}=await q.abortSignal(AbortSignal.timeout(12000));if(error)throw error;
   resetSupplier();await load();setNotice("اطلاعات تأمین‌کننده در بانک مرکزی ذخیره شد.");
  }catch(err){setNotice("ذخیره فروشنده انجام نشد: "+(err instanceof Error?err.message:"خطای نامشخص"));}
  finally{setSaving(false);}
 };
 const saveIdea=async(e:FormEvent)=>{
  e.preventDefault();if(!supabase||saving)return;
  if(ideaDraft.title.trim().length<3){setNotice("عنوان ایده باید حداقل سه نویسه باشد.");return;}
  setSaving(true);setNotice("");
  try{
   const parseJsonList=(v:string)=>v.split(/\n|،|,/).map(x=>x.trim()).filter(Boolean);
   const parseScores=()=>{try{return JSON.parse(ideaDraft.scores||"{}");}catch{throw new Error("امتیازها باید JSON معتبر باشند؛ نمونه: {\"innovation\":7}");}};
   const sourceUrls=parseJsonList(ideaDraft.source_urls);
   if(!ideaDraft.report_date){setNotice("تاریخ تحقیق برای ثبت ایده الزامی است.");return;}
   if(!sourceUrls.length||sourceUrls.some(value=>!/^https?:\/\//i.test(value))){setNotice("حداقل یک منبع HTTP/HTTPS معتبر برای هر ایده ثبت کن.");return;}
   const existing=editingIdea?ideas.find(item=>item.id===editingIdea):null;
   const payload={title:ideaDraft.title.trim(),slug:existing?.slug||slugify(ideaDraft.title),summary:ideaDraft.summary.trim(),problem:ideaDraft.problem.trim(),operation:ideaDraft.operation.trim(),differentiation:ideaDraft.differentiation.trim(),materials:parseJsonList(ideaDraft.materials),manufacturing_process:ideaDraft.manufacturing_process.trim(),equipment:ideaDraft.equipment.trim(),skills:ideaDraft.skills.trim(),outsourcing:ideaDraft.outsourcing.trim(),complexity:ideaDraft.complexity,prototype_time_days:ideaDraft.prototype_time_days?Number(ideaDraft.prototype_time_days):null,prototype_cost_min_toman:ideaDraft.prototype_cost_min_toman?Number(ideaDraft.prototype_cost_min_toman):null,prototype_cost_max_toman:ideaDraft.prototype_cost_max_toman?Number(ideaDraft.prototype_cost_max_toman):null,pilot_plan:ideaDraft.pilot_plan.trim(),qc_tests:parseJsonList(ideaDraft.qc_tests),target_customers:ideaDraft.target_customers.trim(),use_cases:ideaDraft.use_cases.trim(),competitive_advantage:ideaDraft.competitive_advantage.trim(),risks:parseJsonList(ideaDraft.risks),mitigations:ideaDraft.mitigations.trim(),scores:parseScores(),next_step:ideaDraft.next_step.trim(),required_workshop:ideaDraft.required_workshop.trim(),source_urls:sourceUrls,report_date:ideaDraft.report_date,record_origin:existing?.record_origin||"new_concept",status:existing?.status||"draft",is_demo:true};
   const query=editingIdea?supabase.from("product_ideas").update(payload).eq("id",editingIdea):supabase.from("product_ideas").insert(payload);
   const {error}=await query.abortSignal(AbortSignal.timeout(12000));if(error)throw error;
   resetIdea();await load();setNotice(editingIdea?"ایده و شواهد تحقیقاتی آن به‌روزرسانی شد.":"ایده جدید به‌صورت پیش‌نویس در بانک اطلاعات ثبت شد.");
  }catch(err){setNotice("ثبت ایده انجام نشد: "+(err instanceof Error?err.message:"خطای نامشخص"));}
  finally{setSaving(false);}
 };
 return <section className="admin-data-bank admin-research-bank">
  <header className="admin-data-bank-hero"><div className="admin-data-bank-icon"><Database size={22}/></div><div><span className="eyebrow">بانک عملیاتی تحقیقات بازار</span><h3>بانک تأمین‌کنندگان و ایده‌های تولید</h3><p>رکوردهای تحقیقاتی کجاچی شاپ؛ اطلاعات تماس با وضعیت اعتبارسنجی و ایده‌ها با جزئیات امکان‌سنجی.</p></div><button type="button" className="admin-secondary" onClick={()=>void load()}>به‌روزرسانی</button></header>
  <div className="admin-data-bank-stats"><div><b>{suppliers.length.toLocaleString("fa-IR")}{supplierHasMore?"+":""}</b><span>تأمین‌کننده بارگذاری‌شده</span></div><div><b>{ideas.length.toLocaleString("fa-IR")}{ideaHasMore?"+":""}</b><span>ایده بارگذاری‌شده</span></div><div><b>{suppliers.filter(x=>x.contact_verification_status==="verified").length.toLocaleString("fa-IR")}</b><span>تماس تأییدشده</span></div></div>
  <nav className="admin-data-bank-tabs" aria-label="بخش‌های بانک فروشگاه"><button type="button" className={tab==="products"?"active":""} onClick={()=>{setTab("products");setSearch("");setNotice("");}}><Archive size={15}/> محصولات <small>{productRows.length.toLocaleString("fa-IR")}</small></button><button type="button" className={tab==="suppliers"?"active":""} onClick={()=>{setTab("suppliers");setSearch("");setNotice("");}}><Store size={15}/> تأمین‌کنندگان <small>{suppliers.length.toLocaleString("fa-IR")}{supplierHasMore?"+":""}</small></button><button type="button" className={tab==="ideas"?"active":""} onClick={()=>{setTab("ideas");setSearch("");setNotice("");}}><Lightbulb size={15}/> ایده‌ها <small>{ideas.length.toLocaleString("fa-IR")}{ideaHasMore?"+":""}</small></button></nav>
  <div className="admin-data-bank-toolbar"><label className="admin-data-bank-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={tab==="products"?"جست‌وجوی سراسری محصول، برند یا کد…":tab==="suppliers"?"جست‌وجوی سراسری نام، شهر، تماس یا کالا…":"جست‌وجوی سراسری عنوان، مسئله یا مخاطب ایده…"}/></label><button type="button" className="admin-action" onClick={()=>{setNotice("");if(tab==="products"){window.dispatchEvent(new CustomEvent("kojachee:admin-navigate",{detail:{section:"server"}}));}else if(tab==="suppliers"){resetSupplier();setShowSupplierForm(true);}else{setIdeaDraft(initialIdea);setShowIdeaForm(v=>!v);}}}><CirclePlus size={16}/>{tab==="products"?"مدیریت کامل محصولات":tab==="suppliers"?"ثبت تأمین‌کننده":"ثبت ایده تولید"}</button></div>
  {search.trim().length>=2&&<div className="admin-bank-search-state" role="status">{searchingAll?"در حال جست‌وجو در کل بانک اطلاعاتی…":searchError?`خطای جست‌وجو: ${searchError}`:`نتایج جست‌وجوی سراسری: ${tab==="products"?(globalProducts?.length??0):tab==="suppliers"?(globalSuppliers?.length??0):(globalIdeas?.length??0)} مورد (حداکثر ۱۰۰۰ نتیجه)`}</div>}
  <div className="admin-bank-filterbar">{tab==="suppliers"?<><select aria-label="فیلتر نوع تأمین‌کننده" value={supplierTypeFilter} onChange={e=>setSupplierTypeFilter(e.target.value)}><option value="all">همه نوع‌ها</option>{Object.entries(supplierTypeLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="فیلتر شهر تأمین‌کننده" value={supplierCityFilter} onChange={e=>setSupplierCityFilter(e.target.value)}><option value="all">همه شهرها</option>{Array.from(new Set(supplierSource.map(x=>x.city).filter(Boolean))).sort((a,b)=>(a||"").localeCompare(b||"","fa")).map(city=><option key={city} value={city||""}>{city}</option>)}</select><select aria-label="فیلتر اعتبارسنجی" value={supplierStatusFilter} onChange={e=>setSupplierStatusFilter(e.target.value)}><option value="all">همه وضعیت‌ها</option><option value="verified">تأییدشده</option><option value="unverified">تأییدنشده</option><option value="needs_review">نیازمند بررسی</option></select><select aria-label="مرتب‌سازی تأمین‌کنندگان" value={supplierSort} onChange={e=>setSupplierSort(e.target.value)}><option value="priority">اولویت جغرافیایی</option><option value="name">نام الفبایی</option><option value="city">شهر</option></select></>:tab==="ideas"?<><select aria-label="فیلتر وضعیت ایده" value={ideaStatusFilter} onChange={e=>setIdeaStatusFilter(e.target.value)}><option value="all">همه وضعیت‌ها</option><option value="draft">پیش‌نویس</option><option value="needs_research">نیازمند تحقیق</option><option value="parked">متوقف</option><option value="rejected">ردشده</option><option value="approved_for_mvp">تأیید MVP</option><option value="approved_for_roadmap">تأیید نقشه راه</option></select><select aria-label="مرتب‌سازی ایده‌ها" value={ideaSort} onChange={e=>setIdeaSort(e.target.value)}><option value="newest">جدیدترین</option><option value="title">عنوان الفبایی</option><option value="cost">کم‌هزینه‌ترین نمونه</option></select></>:<><select aria-label="فیلتر دسته محصول" value={productCategoryFilter} onChange={e=>setProductCategoryFilter(e.target.value)}><option value="all">همه دسته‌ها</option>{Array.from(new Set(productSource.map(x=>x.category_name))).sort((a,b)=>a.localeCompare(b,"fa")).map(category=><option key={category} value={category}>{category}</option>)}</select><select aria-label="فیلتر وضعیت محصول" value={productStatusFilter} onChange={e=>setProductStatusFilter(e.target.value)}><option value="all">همه وضعیت‌ها</option><option value="demo">آزمایشی</option><option value="draft">پیش‌نویس</option><option value="active">فعال</option></select><select aria-label="مرتب‌سازی محصولات" value={productSort} onChange={e=>setProductSort(e.target.value)}><option value="recent">جدیدترین تغییر</option><option value="name">نام الفبایی</option><option value="brand">برند</option></select></>}</div>
  {notice&&<div className="admin-data-bank-notice" role="status">{notice}<button type="button" onClick={()=>setNotice("")} aria-label="بستن"><X size={14}/></button></div>}
  {error&&<div className="admin-data-bank-empty error">{error}<button type="button" className="admin-secondary" onClick={()=>void load()}>تلاش دوباره</button></div>}
  {loading?<div className="admin-data-bank-empty">در حال بارگذاری بانک تحقیقاتی…</div>:tab==="products"?<div className="admin-data-bank-list"><div className="admin-data-bank-list-head"><b>محصولات ثبت‌شده</b><span>{filteredProducts.length.toLocaleString("fa-IR")} مورد</span></div>{filteredProducts.length===0?<div className="admin-data-bank-empty">محصولی با این جست‌وجو پیدا نشد.</div>:<div className="admin-bank-groups">{Object.entries(filteredProducts.reduce<Record<string,Product[]>>((groups,item)=>{(groups[item.category_name]??=[]).push(item);return groups;},{})).map(([category,items])=><details className="admin-bank-group" key={category}><summary><span>{category}</span><small>{items.length.toLocaleString("fa-IR")} محصول</small><ChevronDown size={17}/></summary><div className="admin-bank-group-content">{items.map(item=><div className="admin-bank-product-row" key={item.id}><b>{item.name}</b><span>{item.brand||"بدون برند"} · {item.sku||"بدون کد کالا"}</span><span className={item.is_demo?"admin-data-bank-status pending":"admin-data-bank-status"}>{item.is_demo?"آزمایشی":item.status}</span><strong>{money(item.price_toman)}</strong></div>)}</div></details>)}</div>}{productHasMore&&<button type="button" className="admin-secondary" onClick={()=>void loadMoreProducts()} disabled={loadingMoreProducts}>{loadingMoreProducts?"در حال بارگذاری…":"بارگذاری ۱۰۰ محصول بعدی"}</button>}</div>:tab==="suppliers"?<>
   {showSupplierForm&&<form className="admin-data-bank-form" onSubmit={saveSupplier}><div className="admin-data-bank-form-head"><b>{editingSupplier?"ویرایش تأمین‌کننده":"ثبت تأمین‌کننده جدید"}</b><button type="button" onClick={resetSupplier}><X size={16}/></button></div><div className="admin-data-bank-form-grid">
    <label>نام فروشنده / شرکت *<input required value={supplierDraft.name} onChange={e=>setSupplierDraft(v=>({...v,name:e.target.value}))}/></label>
    <label>شهر<input value={supplierDraft.city} onChange={e=>setSupplierDraft(v=>({...v,city:e.target.value}))}/></label>
    <label>نوع تأمین‌کننده<select value={supplierDraft.supplier_type} onChange={e=>setSupplierDraft(v=>({...v,supplier_type:e.target.value}))}>{Object.entries(supplierTypeLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>اولویت جغرافیایی<select value={supplierDraft.priority_rank} onChange={e=>setSupplierDraft(v=>({...v,priority_rank:e.target.value}))}><option value="">نامشخص</option>{Object.entries(rankLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>تلفن<input inputMode="tel" value={supplierDraft.phone} onChange={e=>setSupplierDraft(v=>({...v,phone:e.target.value}))}/></label>
    <label>ایمیل<input type="email" value={supplierDraft.email} onChange={e=>setSupplierDraft(v=>({...v,email:e.target.value}))}/></label>
    <label>وب‌سایت<input value={supplierDraft.website} onChange={e=>setSupplierDraft(v=>({...v,website:e.target.value}))}/></label>
    <label>واتساپ<input value={supplierDraft.whatsapp} onChange={e=>setSupplierDraft(v=>({...v,whatsapp:e.target.value}))}/></label>
    <label>اینستاگرام<input value={supplierDraft.instagram_url} onChange={e=>setSupplierDraft(v=>({...v,instagram_url:e.target.value}))}/></label>
    <label>تلگرام<input value={supplierDraft.telegram_url} onChange={e=>setSupplierDraft(v=>({...v,telegram_url:e.target.value}))}/></label>
    <label className="wide">نشانی<input value={supplierDraft.address} onChange={e=>setSupplierDraft(v=>({...v,address:e.target.value}))}/></label>
    <label className="wide">محصولات مرتبط<input value={supplierDraft.products_summary} onChange={e=>setSupplierDraft(v=>({...v,products_summary:e.target.value}))}/></label>
    <label className="wide">لینک منبع اطلاعات<input value={supplierDraft.source_url} onChange={e=>setSupplierDraft(v=>({...v,source_url:e.target.value}))} placeholder="https://…"/></label>
    <label>وضعیت اعتبارسنجی<select value={supplierDraft.contact_verification_status} onChange={e=>setSupplierDraft(v=>({...v,contact_verification_status:e.target.value}))}><option value="unverified">تأییدنشده</option><option value="needs_review">نیازمند بررسی</option><option value="verified">تأییدشده</option></select></label>
    <label className="wide">یادداشت و شرایط همکاری<textarea rows={3} value={supplierDraft.notes} onChange={e=>setSupplierDraft(v=>({...v,notes:e.target.value}))}/></label>
   </div><div className="admin-data-bank-form-actions"><button className="admin-action" type="submit" disabled={saving}><Check size={15}/>{saving?"در حال ذخیره…":"ذخیره تأمین‌کننده"}</button><button className="admin-secondary" type="button" onClick={resetSupplier}>انصراف</button></div></form>}
   <div className="admin-data-bank-list"><div className="admin-data-bank-list-head"><b>دفتر تأمین‌کنندگان</b><span>{filteredSuppliers.length.toLocaleString("fa-IR")} مورد</span></div>{filteredSuppliers.length===0?<div className="admin-data-bank-empty">هنوز تأمین‌کننده‌ای ثبت نشده است. رکوردهای قبلی فقط پس از بازیابی منبع و اعتبارسنجی تماس وارد می‌شوند.</div>:Object.entries(supplierGroups).map(([groupName,items])=><details className="admin-bank-group" key={groupName}><summary><span>{groupName}</span><small>{items.length.toLocaleString("fa-IR")} مورد</small><ChevronDown size={17}/></summary><div className="admin-bank-group-content">{items.map(s=><details className="admin-data-bank-record admin-bank-record-collapsible" key={s.id}><summary><span className="admin-data-bank-avatar"><Building2 size={18}/></span><span className="admin-bank-record-heading"><b>{s.name}</b><small>{s.city||"شهر نامشخص"} · {supplierTypeLabels[s.supplier_type]||"نامشخص"}</small></span><span className={"admin-data-bank-status "+s.contact_verification_status}>{verifyLabels[s.contact_verification_status]||"تأییدنشده"}</span><ChevronDown size={16}/></summary><div className="admin-bank-record-body"><div className="admin-data-bank-record-main"><b>{s.name}</b><span>{s.city||"شهر نامشخص"} · {supplierTypeLabels[s.supplier_type]||"نامشخص"} · اولویت {s.priority_rank?rankLabels[s.priority_rank]||s.priority_rank:"نامشخص"}</span><div className="admin-data-bank-contact">{s.phone&&<span><Phone size={12}/>{s.phone}</span>}{s.address&&<span><MapPin size={12}/>{s.address}</span>}{s.website&&<a href={s.website} target="_blank" rel="noreferrer">وب‌سایت</a>}{s.source_url&&<a href={s.source_url} target="_blank" rel="noreferrer">منبع</a>}</div>{s.products_summary&&<p>کالاهای مرتبط: {s.products_summary}</p>}{s.notes&&<p>{s.notes}</p>}</div><div className="admin-data-bank-record-status"><span className={"admin-data-bank-status "+s.contact_verification_status}>{verifyLabels[s.contact_verification_status]||"تأییدنشده"}</span>{s.last_verified_at&&<small>تاریخ تأیید: {new Date(s.last_verified_at).toLocaleDateString("fa-IR")}</small>}</div><div className="admin-data-bank-record-actions"><button type="button" className="admin-secondary" onClick={()=>editSupplier(s)} aria-label="ویرایش"><Pencil size={14}/></button></div></div></details>)}</div></details>)}{supplierHasMore&&<button type="button" className="admin-secondary" onClick={()=>void loadMoreSuppliers()} disabled={loadingMoreSuppliers}>{loadingMoreSuppliers?"در حال بارگذاری…":"بارگذاری ۱۰۰ تأمین‌کننده بعدی"}</button>}</div>
  </>:<>
   {showIdeaForm&&<form className="admin-data-bank-form" onSubmit={saveIdea}><div className="admin-data-bank-form-head"><b>{editingIdea?"ویرایش ایده تولید":"ثبت ایده تولید جدید"}</b><button type="button" onClick={resetIdea}><X size={16}/></button></div><div className="admin-data-bank-form-grid">
    <label>نام ایده *<input required value={ideaDraft.title} onChange={e=>setIdeaDraft(v=>({...v,title:e.target.value}))}/></label><label>خلاصه<input value={ideaDraft.summary} onChange={e=>setIdeaDraft(v=>({...v,summary:e.target.value}))}/></label>
    <label className="wide">مسئله واقعی<textarea rows={3} value={ideaDraft.problem} onChange={e=>setIdeaDraft(v=>({...v,problem:e.target.value}))}/></label><label className="wide">عملکرد و روش استفاده<textarea rows={3} value={ideaDraft.operation} onChange={e=>setIdeaDraft(v=>({...v,operation:e.target.value}))}/></label><label className="wide">تمایز با نمونه‌های موجود<textarea rows={2} value={ideaDraft.differentiation} onChange={e=>setIdeaDraft(v=>({...v,differentiation:e.target.value}))}/></label>
    <label className="wide">منابع تحقیق و نمونه‌های مرجع (هر URL در یک خط) *<textarea rows={3} required value={ideaDraft.source_urls} onChange={e=>setIdeaDraft(v=>({...v,source_urls:e.target.value}))} placeholder="https://منبع-اول\nhttps://نمونه-مرجع"/></label><label>تاریخ تحقیق *<input type="date" required value={ideaDraft.report_date} onChange={e=>setIdeaDraft(v=>({...v,report_date:e.target.value}))}/></label>
    <label>مواد اولیه (هر مورد در خط جدا)<textarea rows={2} value={ideaDraft.materials} onChange={e=>setIdeaDraft(v=>({...v,materials:e.target.value}))}/></label><label>فرایند ساخت<textarea rows={2} value={ideaDraft.manufacturing_process} onChange={e=>setIdeaDraft(v=>({...v,manufacturing_process:e.target.value}))}/></label><label>ماشین‌آلات و تجهیزات<textarea rows={2} value={ideaDraft.equipment} onChange={e=>setIdeaDraft(v=>({...v,equipment:e.target.value}))}/></label><label>مهارت موردنیاز<textarea rows={2} value={ideaDraft.skills} onChange={e=>setIdeaDraft(v=>({...v,skills:e.target.value}))}/></label><label>بخش‌های قابل برون‌سپاری<textarea rows={2} value={ideaDraft.outsourcing} onChange={e=>setIdeaDraft(v=>({...v,outsourcing:e.target.value}))}/></label>
    <label>پیچیدگی<select value={ideaDraft.complexity} onChange={e=>setIdeaDraft(v=>({...v,complexity:e.target.value}))}><option value="low">کم</option><option value="medium">متوسط</option><option value="high">زیاد</option></select></label><label>زمان نمونه اولیه (روز)<input type="number" min="1" value={ideaDraft.prototype_time_days} onChange={e=>setIdeaDraft(v=>({...v,prototype_time_days:e.target.value}))}/></label><label>حداقل هزینه نمونه (تومان)<input type="number" min="0" value={ideaDraft.prototype_cost_min_toman} onChange={e=>setIdeaDraft(v=>({...v,prototype_cost_min_toman:e.target.value}))}/></label><label>حداکثر هزینه نمونه (تومان)<input type="number" min="0" value={ideaDraft.prototype_cost_max_toman} onChange={e=>setIdeaDraft(v=>({...v,prototype_cost_max_toman:e.target.value}))}/></label>
    <label className="wide">برنامه تولید آزمایشی و کنترل کیفیت<textarea rows={3} value={ideaDraft.pilot_plan} onChange={e=>setIdeaDraft(v=>({...v,pilot_plan:e.target.value}))}/></label><label>آزمون‌ها (هر مورد در خط جدا)<textarea rows={2} value={ideaDraft.qc_tests} onChange={e=>setIdeaDraft(v=>({...v,qc_tests:e.target.value}))}/></label><label>ریسک‌ها (هر مورد در خط جدا)<textarea rows={2} value={ideaDraft.risks} onChange={e=>setIdeaDraft(v=>({...v,risks:e.target.value}))}/></label><label>راهکار کاهش ریسک<textarea rows={2} value={ideaDraft.mitigations} onChange={e=>setIdeaDraft(v=>({...v,mitigations:e.target.value}))}/></label><label>مشتری هدف<input value={ideaDraft.target_customers} onChange={e=>setIdeaDraft(v=>({...v,target_customers:e.target.value}))}/></label><label>کاربردها<input value={ideaDraft.use_cases} onChange={e=>setIdeaDraft(v=>({...v,use_cases:e.target.value}))}/></label><label>مزیت رقابتی<textarea rows={2} value={ideaDraft.competitive_advantage} onChange={e=>setIdeaDraft(v=>({...v,competitive_advantage:e.target.value}))}/></label><label>امتیازها به شکل JSON<textarea rows={2} value={ideaDraft.scores} onChange={e=>setIdeaDraft(v=>({...v,scores:e.target.value}))} placeholder='{"innovation":7,"domestic_manufacturing":8}'/></label><label className="wide">گام اجرایی بعدی<input value={ideaDraft.next_step} onChange={e=>setIdeaDraft(v=>({...v,next_step:e.target.value}))}/></label><label className="wide">کارگاه / متخصص موردنیاز<input value={ideaDraft.required_workshop} onChange={e=>setIdeaDraft(v=>({...v,required_workshop:e.target.value}))}/></label>
   </div><div className="admin-data-bank-form-actions"><button className="admin-action" type="submit" disabled={saving}><Check size={15}/>{saving?"در حال ذخیره…":editingIdea?"ذخیره تغییرات":"ذخیره ایده"}</button><button className="admin-secondary" type="button" onClick={resetIdea}>انصراف</button></div></form>}
   <div className="admin-data-bank-list"><div className="admin-data-bank-list-head"><b>ایده‌های ثبت‌شده برای تولید</b><span>{filteredIdeas.length.toLocaleString("fa-IR")} مورد</span></div>{filteredIdeas.length===0?<div className="admin-data-bank-empty">هنوز ایده‌ای ثبت نشده است.</div>:Object.entries(ideaGroups).map(([groupName,items])=><details className="admin-bank-group" key={groupName}><summary><span>{groupName}</span><small>{items.length.toLocaleString("fa-IR")} ایده</small><ChevronDown size={17}/></summary><div className="admin-bank-group-content">{items.map(i=><details className="admin-data-bank-record idea-record admin-bank-record-collapsible" key={i.id}><summary><span className="admin-data-bank-avatar"><Lightbulb size={18}/></span><span className="admin-bank-record-heading"><b>{i.title}</b><small>{i.summary||"برای مشاهده جزئیات باز کنید"}</small></span><ChevronDown size={16}/></summary><div className="admin-bank-record-body"><div className="admin-data-bank-avatar"><Lightbulb size={18}/></div><div className="admin-data-bank-record-main"><b>{i.title}</b><span>{i.summary}</span><p><strong>مسئله:</strong> {i.problem}</p><p><strong>راه‌حل:</strong> {i.operation}</p><p><strong>تمایز:</strong> {i.differentiation}</p><p><strong>ساخت:</strong> {i.manufacturing_process}</p><p><strong>مواد:</strong> {listText(i.materials)}</p><p><strong>آزمون‌ها:</strong> {listText(i.qc_tests)}</p><p><strong>ریسک‌ها:</strong> {listText(i.risks)}</p><p><strong>امتیازها:</strong> {Object.entries(i.scores||{}).map(([k,v])=>k+":"+v).join(" · ")}</p><p><strong>نمونه اولیه:</strong> {i.prototype_time_days?i.prototype_time_days+" روز":"زمان نامشخص"} · {money(i.prototype_cost_min_toman)} تا {money(i.prototype_cost_max_toman)}</p><p><strong>گام بعدی:</strong> {i.next_step}</p><p><strong>تاریخ تحقیق:</strong> {i.report_date||"ثبت نشده"}</p><div className="admin-data-bank-contact">{(i.source_urls||[]).map((url,index)=><a key={url+index} href={url} target="_blank" rel="noreferrer">منبع {index+1}</a>)}</div><small>وضعیت: {({draft:"پیش‌نویس",needs_research:"نیازمند تحقیق",parked:"متوقف",rejected:"ردشده",approved_for_mvp:"تأیید برای MVP",approved_for_roadmap:"تأیید نقشه راه"} as Record<string,string>)[i.status]||i.status} · {i.record_origin==="new_concept"?"ایده جدید":"داده واردشده"}</small><div className="admin-data-bank-record-actions"><button type="button" className="admin-secondary" onClick={()=>editIdea(i)}><Pencil size={14}/> ویرایش</button><select aria-label="وضعیت ایده" value={i.status} onChange={e=>void changeIdeaStatus(i,e.target.value)} disabled={saving}><option value="draft">پیش‌نویس</option><option value="needs_research">نیازمند تحقیق</option><option value="parked">متوقف</option><option value="rejected">ردشده</option><option value="approved_for_mvp">تأیید برای MVP</option><option value="approved_for_roadmap">تأیید نقشه راه</option></select></div></div></div></details>)}</div></details>)}{ideaHasMore&&<button type="button" className="admin-secondary" onClick={()=>void loadMoreIdeas()} disabled={loadingMoreIdeas}>{loadingMoreIdeas?"در حال بارگذاری…":"بارگذاری ۱۰۰ ایده بعدی"}</button>}</div>
  </>}
  <p className="admin-data-bank-footnote"><ShieldCheck size={14}/> این بانک فقط برای مدیران مجاز است. تأمین‌کننده تا زمان اعتبارسنجی تماس و منبع، «تأییدنشده» می‌ماند؛ ایده‌ها نیز تا تأیید شما پیش‌نویس هستند.</p>
 </section>;
}
