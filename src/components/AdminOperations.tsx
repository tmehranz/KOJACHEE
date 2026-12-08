import { useCallback, useEffect, useState, type FormEvent } from "react";
import { listSuppliers, saveSupplier, listCustomers, saveCustomer, listContentPages, saveContentPage, listMediaAssets, uploadMediaAsset, listOrders, updateOrderStatus, cancelPendingOrder, listInventoryProducts, createInventoryMovement, getInventoryReorderReport, listFinancialAccounts, saveFinancialAccount, listFinancialTransactions, listExpenses, createFinancialTransaction, recordExpense, recordOrderPayment, savePublicSiteSettings, type HomeSectionKey, type NavItemKey, type SiteSettings } from "../lib/adminData";

type Supplier = { id:string; name:string; phone:string|null; email:string|null; website:string|null; address:string|null; verification_status:"unverified"|"contacted"|"verified"|"rejected"; notes:string|null };
type Customer = {id:string;profile_id:string|null;full_name:string;phone:string|null;email:string|null;notes:string|null;created_at:string};
type Page = { id:string; title:string; slug:string; summary:string|null; content:unknown; seo_title:string|null; seo_description:string|null; status:"draft"|"published"|"archived"; updated_at:string };
type Media = { id:string; file_name:string; public_url:string|null; alt_text:string|null; caption:string|null; size_bytes:number|null; created_at:string };
type Order = { id:string; order_number:number; status:string; payment_status:string; payment_method:string|null; subtotal_toman:number; shipping_toman:number; total_toman:number; shipping_address:Record<string,unknown>|null; customer_note:string|null; created_at:string; order_items:Array<{id:string;product_name_snapshot:string;quantity:number;unit_price_toman:number;line_total_toman:number}> };
type InventoryProduct={id:string;sku:string|null;name:string;stock_quantity:number;low_stock_threshold:number;status:string};
type ReorderRow={product_id:string;sku:string|null;product_name:string;stock_quantity:number;reorder_threshold:number;suggested_reorder_quantity:number};
type FinanceAccount={id:string;name:string;account_type:"cash"|"bank"|"wallet"|"other";currency:string;opening_balance:number;is_active:boolean};
type FinanceTransaction={id:string;account_id:string;direction:"in"|"out";amount_toman:number;category:string;reference_type:string|null;reference_id:string|null;description:string|null;occurred_at:string;financial_accounts?:{name:string}|null};
type Expense={id:string;title:string;category:string;amount_toman:number;expense_date:string;receipt_url:string|null;notes:string|null};
type AccountDraft={name:string;account_type:FinanceAccount["account_type"];opening_balance:string};
type TransactionDraft={account_id:string;direction:"in"|"out";amount_toman:string;category:string;description:string};
type ExpenseDraft={account_id:string;title:string;category:string;amount_toman:string;expense_date:string;notes:string;receipt_url:string};
const emptyAccount:AccountDraft={name:"",account_type:"bank",opening_balance:"0"};
const emptyTransaction:TransactionDraft={account_id:"",direction:"in",amount_toman:"",category:"",description:""};
const emptyExpense:ExpenseDraft={account_id:"",title:"",category:"",amount_toman:"",expense_date:new Date().toISOString().slice(0,10),notes:"",receipt_url:""};
const errorText=(error:unknown)=>error instanceof Error?error.message:"خطای نامشخص";
const emptySupplier:SupplierDraft={name:"",phone:"",email:"",website:"",address:"",verification_status:"unverified",notes:""};
type SupplierDraft={name:string;phone:string;email:string;website:string;address:string;verification_status:Supplier["verification_status"];notes:string};
type CustomerDraft={full_name:string;phone:string;email:string;notes:string};
const emptyCustomer:CustomerDraft={full_name:"",phone:"",email:"",notes:""};
type PageDraft={title:string;slug:string;summary:string;body:string;seo_title:string;seo_description:string;status:Page["status"]};
const emptyPage:PageDraft={title:"",slug:"",summary:"",body:"",seo_title:"",seo_description:"",status:"draft"};
const homeSectionLabels:Record<HomeSectionKey,string>={hero:"بخش معرفی و تصویر اصلی",search:"جست‌وجوی مقصد",destinations:"مقصدهای منتخب",features:"نوار مزیت‌ها",store:"بنر فروشگاه",planner:"بنر برنامه‌ریزی سفر"};
const navItemLabels:Record<NavItemKey,string>={home:"خانه",tourism:"گردشگری",map:"نقشه ایران",store:"فروشگاه",trips:"سفر من"};
function moveOrderedItem<T extends string>(items:T[],item:T,direction:number):T[]{
 const current=items.indexOf(item),target=current+direction;
 if(current<0||target<0||target>=items.length)return items;
 const next=[...items];[next[current],next[target]]=[next[target],next[current]];return next;
}
const slug=(value:string)=>{const s=value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");return s||"fa-"+Array.from(value.trim()).map(c=>(c.codePointAt(0)||0).toString(16)).join("-").slice(0,160)};
export default function AdminOperations({settings,onSettingsChange}:{settings:SiteSettings;onSettingsChange:(value:SiteSettings)=>void}){
 const [tab,setTab]=useState<"suppliers"|"customers"|"pages"|"media"|"orders"|"inventory"|"finance"|"settings">("settings");
 const [settingsDraft,setSettingsDraft]=useState<SiteSettings>(settings);
 const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [customer,setCustomer]=useState<CustomerDraft>(emptyCustomer);
 const [customerId,setCustomerId]=useState<string|null>(null);
 const [pages,setPages]=useState<Page[]>([]);
 const [media,setMedia]=useState<Media[]>([]);
 const [orders,setOrders]=useState<Order[]>([]);
 const [inventoryProducts,setInventoryProducts]=useState<InventoryProduct[]>([]);
 const [reorderRows,setReorderRows]=useState<ReorderRow[]>([]);
 const [financialAccounts,setFinancialAccounts]=useState<FinanceAccount[]>([]);
 const [financialTransactions,setFinancialTransactions]=useState<FinanceTransaction[]>([]);
 const [expenses,setExpenses]=useState<Expense[]>([]);
 const [accountDraft,setAccountDraft]=useState<AccountDraft>(emptyAccount);
 const [transactionDraft,setTransactionDraft]=useState<TransactionDraft>(emptyTransaction);
 const [expenseDraft,setExpenseDraft]=useState<ExpenseDraft>(emptyExpense);
 const [paymentAccountId,setPaymentAccountId]=useState("");
 const [inventoryForm,setInventoryForm]=useState({product_id:"",movement_type:"purchase_receipt" as "opening"|"purchase_receipt"|"sale"|"return"|"adjustment"|"damage",quantity:"1",note:""});
 const [orderStatus,setOrderStatus]=useState<Record<string,string>>({});
 const [supplier,setSupplier]=useState<SupplierDraft>(emptySupplier);
 const [page,setPage]=useState<PageDraft>(emptyPage);
 const [supplierId,setSupplierId]=useState<string|null>(null);
 const [pageId,setPageId]=useState<string|null>(null);
 const [file,setFile]=useState<File|null>(null);
 const [alt,setAlt]=useState("");
 const [caption,setCaption]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);
  try{const [s,c,p,m,o,ip,rr,fa,ft,ex]=await Promise.all([listSuppliers(),listCustomers(),listContentPages(),listMediaAssets(),listOrders(),listInventoryProducts(),getInventoryReorderReport(),listFinancialAccounts(),listFinancialTransactions(),listExpenses()]);setSuppliers(s as Supplier[]);setCustomers(c as Customer[]);setPages(p as Page[]);setMedia(m as Media[]);setOrders(o as Order[]);setOrderStatus(Object.fromEntries((o as Order[]).map(order=>[order.id,order.status])));setInventoryProducts(ip as InventoryProduct[]);setReorderRows(rr as ReorderRow[]);setInventoryForm(v=>({...v,product_id:v.product_id||(ip[0]?.id??"")}));setFinancialAccounts(fa as FinanceAccount[]);setFinancialTransactions(ft as FinanceTransaction[]);setExpenses(ex as Expense[]);setPaymentAccountId(v=>v||(fa.find(a=>a.is_active)?.id??""));setAccountDraft(v=>({...v,account_type:v.account_type||"bank"}));setTransactionDraft(v=>({...v,account_id:v.account_id||(fa[0]?.id??"")}));setExpenseDraft(v=>({...v,account_id:v.account_id||(fa[0]?.id??"")}));setNotice("");}
  catch(e){setNotice("دریافت اطلاعات ناموفق بود: "+errorText(e));}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{setSettingsDraft(settings);},[settings]);
 const updateSetting=<K extends keyof SiteSettings,>(key:K,value:SiteSettings[K])=>setSettingsDraft(current=>({...current,[key]:value}));
 const saveSettings=async()=>{if(busy)return;setBusy(true);setNotice("");try{await savePublicSiteSettings(settingsDraft);onSettingsChange(settingsDraft);setNotice("تنظیمات اپ در پایگاه داده مرکزی ذخیره و برای همه کاربران قابل دریافت شد.");}catch(e){setNotice("ذخیره تنظیمات انجام نشد: "+errorText(e));}finally{setBusy(false);}};
 const saveAccountForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const opening=Math.round(Number(accountDraft.opening_balance));if(!Number.isSafeInteger(opening)||opening<0){setNotice("موجودی افتتاحیه باید عدد صحیح و غیرمنفی باشد.");return;}setBusy(true);setNotice("");try{await saveFinancialAccount({name:accountDraft.name,account_type:accountDraft.account_type,opening_balance:opening,currency:"IRT",is_active:true});setAccountDraft(emptyAccount);setNotice("حساب مالی ایجاد شد.");await load();}catch(e){setNotice("ایجاد حساب مالی ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveTransactionForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const amount=Math.round(Number(transactionDraft.amount_toman));if(!Number.isSafeInteger(amount)||amount<=0){setNotice("مبلغ تراکنش باید عدد صحیح و بزرگ‌تر از صفر باشد.");return;}setBusy(true);setNotice("");try{await createFinancialTransaction({...transactionDraft,amount_toman:amount});setTransactionDraft(v=>({...emptyTransaction,account_id:v.account_id}));setNotice("تراکنش مالی در دفتر ثبت شد.");await load();}catch(e){setNotice("ثبت تراکنش مالی ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveExpenseForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const amount=Math.round(Number(expenseDraft.amount_toman));if(!Number.isSafeInteger(amount)||amount<=0){setNotice("مبلغ هزینه باید عدد صحیح و بزرگ‌تر از صفر باشد.");return;}setBusy(true);setNotice("");try{await recordExpense({...expenseDraft,amount_toman:amount});setExpenseDraft(v=>({...emptyExpense,account_id:v.account_id,expense_date:new Date().toISOString().slice(0,10)}));setNotice("هزینه و خروج وجه به‌صورت اتمیک ثبت شد.");await load();}catch(e){setNotice("ثبت هزینه ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveCustomerForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setNotice("");try{await saveCustomer({...customer,id:customerId??undefined});setCustomer(emptyCustomer);setCustomerId(null);setNotice("اطلاعات مشتری در CRM ذخیره شد.");await load();}catch(e){setNotice("ذخیره مشتری ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const editCustomer=(item:Customer)=>{setCustomerId(item.id);setCustomer({full_name:item.full_name,phone:item.phone||"",email:item.email||"",notes:item.notes||""});setTab("customers");};
 const saveSupplierForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setNotice("");try{await saveSupplier({...supplier,id:supplierId??undefined});setSupplier(emptySupplier);setSupplierId(null);setNotice("اطلاعات تأمین‌کننده در دیتابیس ذخیره شد.");await load();}catch(e){setNotice("ذخیره تأمین‌کننده ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const savePageForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setNotice("");try{const body=page.body.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean).map(text=>({type:"paragraph",text}));await saveContentPage({id:pageId??undefined,title:page.title,slug:page.slug.trim()||slug(page.title),summary:page.summary||null,content:body,seo_title:page.seo_title||null,seo_description:page.seo_description||null,status:page.status});setPage(emptyPage);setPageId(null);setNotice("صفحه محتوایی در دیتابیس ذخیره شد.");await load();}catch(e){setNotice("ذخیره صفحه ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const upload=async(e:FormEvent)=>{e.preventDefault();if(!file||busy)return;setBusy(true);setNotice("");try{await uploadMediaAsset(file,alt,caption);setFile(null);setAlt("");setCaption("");const input=document.getElementById("kojachee-media-file") as HTMLInputElement|null;if(input)input.value="";setNotice("تصویر در فضای ذخیره‌سازی بارگذاری و در کتابخانه ثبت شد.");await load();}catch(e){setNotice("بارگذاری تصویر ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const editPage=(item:Page)=>{const content=Array.isArray(item.content)?item.content as Array<{text?:string}>:[];setPageId(item.id);setPage({title:item.title,slug:item.slug,summary:item.summary||"",body:content.map(x=>x?.text||"").filter(Boolean).join("\n\n"),seo_title:item.seo_title||"",seo_description:item.seo_description||"",status:item.status});setTab("pages");};
 return <section className="admin-catalog">
  <div className="admin-catalog-head"><div><h3>مدیریت عملیات و محتوا</h3><p>تأمین‌کنندگان، صفحات محتوایی و کتابخانه رسانه به دیتابیس و فضای ذخیره‌سازی متصل‌اند.</p></div><button className="admin-secondary" type="button" onClick={()=>void load()} disabled={loading||busy}>بازخوانی</button></div>
  <div className="admin-tabs" role="tablist"><button type="button" className={tab==="suppliers"?"active":""} onClick={()=>setTab("suppliers")}>تأمین‌کنندگان ({suppliers.length})</button><button type="button" className={tab==="customers"?"active":""} onClick={()=>setTab("customers")}>مشتریان ({customers.length})</button><button type="button" className={tab==="pages"?"active":""} onClick={()=>setTab("pages")}>صفحات محتوا ({pages.length})</button><button type="button" className={tab==="media"?"active":""} onClick={()=>setTab("media")}>کتابخانه رسانه ({media.length})</button><button type="button" className={tab==="orders"?"active":""} onClick={()=>setTab("orders")}>سفارش‌ها ({orders.length})</button><button type="button" className={tab==="inventory"?"active":""} onClick={()=>setTab("inventory")}>انبار ({inventoryProducts.length})</button><button type="button" className={tab==="finance"?"active":""} onClick={()=>setTab("finance")}>مالی ({financialTransactions.length})</button><button type="button" className={tab==="settings"?"active":""} onClick={()=>setTab("settings")}>تنظیمات اپ</button></div>
  {tab==="customers"&&<>
   <form className="admin-product-form" onSubmit={saveCustomerForm}>
    <label className="admin-field"><span>نام مشتری *</span><input value={customer.full_name} onChange={e=>setCustomer(v=>({...v,full_name:e.target.value}))} minLength={2} maxLength={120} required/></label>
    <label className="admin-field"><span>شماره تماس</span><input type="tel" value={customer.phone} onChange={e=>setCustomer(v=>({...v,phone:e.target.value}))} maxLength={30}/></label>
    <label className="admin-field"><span>ایمیل</span><input type="email" value={customer.email} onChange={e=>setCustomer(v=>({...v,email:e.target.value}))} maxLength={254}/></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت مشتری</span><textarea rows={3} value={customer.notes} onChange={e=>setCustomer(v=>({...v,notes:e.target.value}))} maxLength={2000}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy}>{busy?"در حال ذخیره…":customerId?"ذخیره ویرایش مشتری":"ثبت مشتری"}</button><button className="admin-secondary" type="button" onClick={()=>{setCustomer(emptyCustomer);setCustomerId(null);}}>پاک‌کردن فرم</button></div>
   </form>
   <div className="admin-product-list">{customers.length===0?<p className="admin-save-note">هنوز مشتری‌ای ثبت نشده است. با ثبت‌نام مشتری یا اولین سفارش، اطلاعات او به‌صورت خودکار وارد CRM می‌شود.</p>:customers.map(item=><article className="admin-product-row" key={item.id}><div><b>{item.full_name}</b><small>{item.phone||"بدون شماره"} · {item.email||"بدون ایمیل"} · {item.profile_id?"متصل به حساب کاربری":"ثبت دستی"}</small><small>{item.notes||"بدون یادداشت"} · {new Date(item.created_at).toLocaleDateString("fa-IR")}</small></div><button className="admin-secondary" type="button" onClick={()=>editCustomer(item)}>ویرایش</button></article>)}</div>
  </>}
  {tab==="suppliers"&&<>
   <form className="admin-product-form" onSubmit={saveSupplierForm}>
    <label className="admin-field"><span>نام تأمین‌کننده *</span><input value={supplier.name} onChange={e=>setSupplier(v=>({...v,name:e.target.value}))} required/></label>
    <label className="admin-field"><span>شماره تماس</span><input value={supplier.phone} onChange={e=>setSupplier(v=>({...v,phone:e.target.value}))}/></label>
    <label className="admin-field"><span>ایمیل</span><input type="email" value={supplier.email} onChange={e=>setSupplier(v=>({...v,email:e.target.value}))}/></label>
    <label className="admin-field"><span>وب‌سایت</span><input type="url" placeholder="https://" value={supplier.website} onChange={e=>setSupplier(v=>({...v,website:e.target.value}))}/></label>
    <label className="admin-field admin-product-image-field"><span>نشانی</span><input value={supplier.address} onChange={e=>setSupplier(v=>({...v,address:e.target.value}))}/></label>
    <label className="admin-field"><span>وضعیت اعتبارسنجی</span><select value={supplier.verification_status} onChange={e=>setSupplier(v=>({...v,verification_status:e.target.value as Supplier["verification_status"]}))}><option value="unverified">تأییدنشده</option><option value="contacted">تماس گرفته شده</option><option value="verified">تأییدشده</option><option value="rejected">ردشده</option></select></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت</span><textarea rows={2} value={supplier.notes} onChange={e=>setSupplier(v=>({...v,notes:e.target.value}))}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" disabled={busy} type="submit">{busy?"در حال ذخیره…":supplierId?"ذخیره ویرایش":"ثبت تأمین‌کننده"}</button><button className="admin-secondary" type="button" onClick={()=>{setSupplier(emptySupplier);setSupplierId(null);}}>پاک‌کردن فرم</button></div>
   </form>
   <div className="admin-product-list">{suppliers.map(s=><article className="admin-product-row" key={s.id}><div><b>{s.name}</b><small>{s.phone||"بدون تلفن"} · {s.verification_status==="verified"?"تأییدشده":s.verification_status==="contacted"?"تماس گرفته شده":s.verification_status==="rejected"?"ردشده":"تأییدنشده"}</small></div><button className="admin-secondary" type="button" onClick={()=>{setSupplierId(s.id);setSupplier({name:s.name,phone:s.phone||"",email:s.email||"",website:s.website||"",address:s.address||"",verification_status:s.verification_status,notes:s.notes||""});}}>ویرایش</button></article>)}</div>
  </>}
  {tab==="pages"&&<>
   <form className="admin-product-form" onSubmit={savePageForm}>
    <label className="admin-field"><span>عنوان صفحه *</span><input value={page.title} onChange={e=>setPage(v=>({...v,title:e.target.value,slug:pageId?v.slug:slug(e.target.value)}))} required/></label>
    <label className="admin-field"><span>نشانی کوتاه (Slug)</span><input value={page.slug} onChange={e=>setPage(v=>({...v,slug:e.target.value}))} placeholder="about-ko jachee"/></label>
    <label className="admin-field admin-product-image-field"><span>خلاصه</span><textarea rows={2} value={page.summary} onChange={e=>setPage(v=>({...v,summary:e.target.value}))}/></label>
    <label className="admin-field admin-product-image-field"><span>متن صفحه</span><textarea rows={7} value={page.body} onChange={e=>setPage(v=>({...v,body:e.target.value}))} placeholder="هر پاراگراف را با یک خط خالی جدا کن…"/></label>
    <label className="admin-field"><span>عنوان SEO</span><input value={page.seo_title} onChange={e=>setPage(v=>({...v,seo_title:e.target.value}))}/></label>
    <label className="admin-field"><span>توضیحات SEO</span><textarea rows={2} value={page.seo_description} onChange={e=>setPage(v=>({...v,seo_description:e.target.value}))}/></label>
    <label className="admin-field"><span>وضعیت</span><select value={page.status} onChange={e=>setPage(v=>({...v,status:e.target.value as Page["status"]}))}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option><option value="archived">بایگانی</option></select></label>
    <div className="admin-product-form-actions"><button className="admin-action" disabled={busy} type="submit">{busy?"در حال ذخیره…":pageId?"ذخیره ویرایش صفحه":"ایجاد صفحه"}</button><button className="admin-secondary" type="button" onClick={()=>{setPage(emptyPage);setPageId(null);}}>پاک‌کردن فرم</button></div>
   </form>
   <div className="admin-product-list">{pages.map(p=><article className="admin-product-row" key={p.id}><div><b>{p.title}</b><small>/{p.slug} · {p.status} · {new Date(p.updated_at).toLocaleDateString("fa-IR")}</small></div><button className="admin-secondary" type="button" onClick={()=>editPage(p)}>ویرایش</button>{p.status==="published"&&<a className="admin-secondary" href={window.location.origin+window.location.pathname+"?page="+encodeURIComponent(p.slug)} target="_blank" rel="noopener noreferrer">مشاهده عمومی</a>}<button className="admin-secondary" type="button" onClick={()=>{setPageId(p.id);setPage({title:p.title,slug:p.slug,summary:p.summary||"",body:(Array.isArray(p.content)?(p.content as Array<{text?:string}>).map(x=>x?.text||"").join("\n\n"):""),seo_title:p.seo_title||"",seo_description:p.seo_description||"",status:"archived"});}}>بایگانی</button></article>)}</div>
  </>}
  {tab==="finance"&&<>
   <div className="admin-overview">
    <div className="admin-overview-card"><b>حساب‌های فعال</b><strong>{financialAccounts.filter(a=>a.is_active).length}</strong><small>صندوق، بانک و کیف پول</small></div>
    <div className="admin-overview-card"><b>مانده تجمیعی</b><strong>{new Intl.NumberFormat("fa-IR").format(financialAccounts.reduce((sum,a)=>sum+a.opening_balance+financialTransactions.filter(t=>t.account_id===a.id).reduce((bal,t)=>bal+(t.direction==="in"?t.amount_toman:-t.amount_toman),0),0))}</strong><small>تومان · بر اساس دفتر ثبت‌شده</small></div>
    <div className="admin-overview-card"><b>هزینه‌های ثبت‌شده</b><strong>{expenses.length}</strong><small>تعداد اسناد هزینه</small></div>
   </div>
   <h4>ایجاد حساب مالی</h4>
   <form className="admin-product-form" onSubmit={saveAccountForm}>
    <label className="admin-field"><span>نام حساب *</span><input value={accountDraft.name} onChange={e=>setAccountDraft(v=>({...v,name:e.target.value}))} maxLength={100} required/></label>
    <label className="admin-field"><span>نوع حساب</span><select value={accountDraft.account_type} onChange={e=>setAccountDraft(v=>({...v,account_type:e.target.value as AccountDraft["account_type"]}))}><option value="cash">صندوق نقدی</option><option value="bank">حساب بانکی</option><option value="wallet">کیف پول</option><option value="other">سایر</option></select></label>
    <label className="admin-field"><span>موجودی افتتاحیه (تومان)</span><input type="number" min={0} step={1} value={accountDraft.opening_balance} onChange={e=>setAccountDraft(v=>({...v,opening_balance:e.target.value}))} required/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy}>ایجاد حساب</button></div>
   </form>
   <div className="admin-product-list">{financialAccounts.map(a=>{const balance=a.opening_balance+financialTransactions.filter(t=>t.account_id===a.id).reduce((sum,t)=>sum+(t.direction==="in"?t.amount_toman:-t.amount_toman),0);return <article className="admin-product-row" key={a.id}><div><b>{a.name}</b><small>{a.account_type==="cash"?"صندوق نقدی":a.account_type==="bank"?"حساب بانکی":a.account_type==="wallet"?"کیف پول":"سایر"} · {a.is_active?"فعال":"غیرفعال"}</small></div><strong>{new Intl.NumberFormat("fa-IR").format(balance)} تومان</strong></article>;})}</div>
   <h4>ثبت تراکنش مالی</h4>
   <form className="admin-product-form" onSubmit={saveTransactionForm}>
    <label className="admin-field"><span>حساب</span><select value={transactionDraft.account_id} onChange={e=>setTransactionDraft(v=>({...v,account_id:e.target.value}))} required><option value="">انتخاب حساب</option>{financialAccounts.filter(a=>a.is_active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    <label className="admin-field"><span>نوع تراکنش</span><select value={transactionDraft.direction} onChange={e=>setTransactionDraft(v=>({...v,direction:e.target.value as "in"|"out"}))}><option value="in">دریافت وجه</option><option value="out">پرداخت وجه</option></select></label>
    <label className="admin-field"><span>مبلغ (تومان)</span><input type="number" min={1} step={1} value={transactionDraft.amount_toman} onChange={e=>setTransactionDraft(v=>({...v,amount_toman:e.target.value}))} required/></label>
    <label className="admin-field"><span>دسته‌بندی</span><input value={transactionDraft.category} onChange={e=>setTransactionDraft(v=>({...v,category:e.target.value}))} maxLength={80} required/></label>
    <label className="admin-field admin-product-image-field"><span>شرح</span><input value={transactionDraft.description} onChange={e=>setTransactionDraft(v=>({...v,description:e.target.value}))} maxLength={500}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy||!financialAccounts.some(a=>a.id===transactionDraft.account_id&&a.is_active)}>ثبت تراکنش</button></div>
   </form>
   <h4>ثبت هزینه (همراه با خروج وجه از حساب)</h4>
   <form className="admin-product-form" onSubmit={saveExpenseForm}>
    <label className="admin-field"><span>حساب پرداخت‌کننده</span><select value={expenseDraft.account_id} onChange={e=>setExpenseDraft(v=>({...v,account_id:e.target.value}))} required><option value="">انتخاب حساب</option>{financialAccounts.filter(a=>a.is_active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    <label className="admin-field"><span>عنوان هزینه *</span><input value={expenseDraft.title} onChange={e=>setExpenseDraft(v=>({...v,title:e.target.value}))} maxLength={180} required/></label>
    <label className="admin-field"><span>دسته‌بندی</span><input value={expenseDraft.category} onChange={e=>setExpenseDraft(v=>({...v,category:e.target.value}))} maxLength={80} required/></label>
    <label className="admin-field"><span>مبلغ (تومان)</span><input type="number" min={1} step={1} value={expenseDraft.amount_toman} onChange={e=>setExpenseDraft(v=>({...v,amount_toman:e.target.value}))} required/></label>
    <label className="admin-field"><span>تاریخ هزینه</span><input type="date" value={expenseDraft.expense_date} onChange={e=>setExpenseDraft(v=>({...v,expense_date:e.target.value}))} required/></label>
    <label className="admin-field"><span>لینک رسید (اختیاری)</span><input type="url" value={expenseDraft.receipt_url} onChange={e=>setExpenseDraft(v=>({...v,receipt_url:e.target.value}))}/></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت</span><textarea rows={2} value={expenseDraft.notes} onChange={e=>setExpenseDraft(v=>({...v,notes:e.target.value}))}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy||!financialAccounts.some(a=>a.id===expenseDraft.account_id&&a.is_active)}>ثبت هزینه و تراکنش</button></div>
   </form>
   <h4>دفتر تراکنش‌ها</h4>
   <div className="admin-product-list">{financialTransactions.length===0?<p className="admin-save-note">هنوز تراکنش مالی ثبت نشده است.</p>:financialTransactions.map(t=><article className="admin-product-row" key={t.id}><div><b>{t.direction==="in"?"دریافت":"پرداخت"} · {t.category}</b><small>{t.financial_accounts?.name||financialAccounts.find(a=>a.id===t.account_id)?.name||"حساب"} · {t.description||"بدون شرح"} · {new Date(t.occurred_at).toLocaleString("fa-IR")}</small></div><strong>{t.direction==="in"?"+":"−"}{new Intl.NumberFormat("fa-IR").format(t.amount_toman)} تومان</strong></article>)}</div>
   <h4>اسناد هزینه</h4>
   <div className="admin-product-list">{expenses.length===0?<p className="admin-save-note">هنوز هزینه‌ای ثبت نشده است.</p>:expenses.map(e=><article className="admin-product-row" key={e.id}><div><b>{e.title}</b><small>{e.category} · {new Date(e.expense_date).toLocaleDateString("fa-IR")} · {e.notes||"بدون یادداشت"}</small></div><strong>{new Intl.NumberFormat("fa-IR").format(e.amount_toman)} تومان</strong></article>)}</div>
  </>}
  {tab==="inventory"&&<>
   <div className="admin-overview"><div className="admin-overview-card"><b>کالاهای دارای موجودی</b><strong>{inventoryProducts.length}</strong><small>محصولات غیرنمونه و غیربایگانی</small></div><div className="admin-overview-card"><b>نیازمند سفارش مجدد</b><strong>{reorderRows.length}</strong><small>بر اساس آستانه تعریف‌شده هر کالا</small></div></div>
   <form className="admin-product-form" onSubmit={async e=>{e.preventDefault();if(busy||!inventoryForm.product_id)return;const qty=Math.round(Number(inventoryForm.quantity));if(!Number.isSafeInteger(qty)||qty<=0){setNotice("تعداد باید عدد صحیح و بزرگ‌تر از صفر باشد.");return;}const negative=inventoryForm.movement_type==="sale"||inventoryForm.movement_type==="damage";const delta=inventoryForm.movement_type==="adjustment"?Number(inventoryForm.quantity):(negative?-qty:qty);if(!Number.isSafeInteger(delta)||delta===0){setNotice("مقدار اصلاح موجودی باید عدد صحیح و غیرصفر باشد.");return;}setBusy(true);setNotice("");try{await createInventoryMovement({product_id:inventoryForm.product_id,movement_type:inventoryForm.movement_type,quantity_delta:delta,note:inventoryForm.note});setInventoryForm(v=>({...v,quantity:"1",note:""}));setNotice("گردش موجودی ثبت شد؛ مانده کالا از دفتر گردش محاسبه و به‌روزرسانی شد.");await load();}catch(e){setNotice("ثبت گردش موجودی ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>
    <label className="admin-field admin-product-image-field"><span>کالا</span><select value={inventoryForm.product_id} onChange={e=>setInventoryForm(v=>({...v,product_id:e.target.value}))} required><option value="">انتخاب کالا</option>{inventoryProducts.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?" · "+p.sku:""} · موجودی {p.stock_quantity}</option>)}</select></label>
    <label className="admin-field"><span>نوع گردش</span><select value={inventoryForm.movement_type} onChange={e=>setInventoryForm(v=>({...v,movement_type:e.target.value as typeof v.movement_type}))}><option value="opening">موجودی اولیه (+)</option><option value="purchase_receipt">رسید خرید (+)</option><option value="return">مرجوعی (+)</option><option value="sale">خروج بابت فروش (−)</option><option value="damage">ضایعات (−)</option><option value="adjustment">اصلاح موجودی (با علامت + یا −)</option></select></label>
    <label className="admin-field"><span>{inventoryForm.movement_type==="adjustment"?"تغییر موجودی (مثلاً -2 یا 5)":"تعداد"}</span><input type="number" step="1" value={inventoryForm.quantity} onChange={e=>setInventoryForm(v=>({...v,quantity:e.target.value}))} required/></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت / مرجع</span><input value={inventoryForm.note} onChange={e=>setInventoryForm(v=>({...v,note:e.target.value}))} placeholder="مثلاً رسید خرید یا شمارش انبار"/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy||!inventoryForm.product_id}>ثبت گردش موجودی</button></div>
   </form>
   <h4>کالاهای نیازمند سفارش مجدد</h4>
   <div className="admin-product-list">{reorderRows.length===0?<p className="admin-save-note">در حال حاضر کالایی زیر آستانه سفارش مجدد نیست؛ یا هنوز آستانه/موجودی تعریف نشده است.</p>:reorderRows.map(p=><article className="admin-product-row" key={p.product_id}><div><b>{p.product_name}</b><small>موجودی: {p.stock_quantity} · آستانه: {p.reorder_threshold} · پیشنهاد سفارش: {p.suggested_reorder_quantity}</small></div></article>)}</div>
   <div className="admin-product-list">{inventoryProducts.map(p=><article className="admin-product-row" key={p.id}><div><b>{p.name}</b><small>{p.sku||"بدون SKU"} · موجودی فعلی: {p.stock_quantity} · آستانه: {p.low_stock_threshold}</small></div></article>)}</div>
  </>}
  {tab==="orders"&&<div className="admin-product-list">{orders.length===0?<p className="admin-save-note">هنوز سفارشی در دیتابیس ثبت نشده است. سفارش‌های آزمایشی ساخته نمی‌شوند.</p>:orders.map(order=>{const address=order.shipping_address||{};return <article className="admin-product-row" key={order.id}><div><b>سفارش #{new Intl.NumberFormat("fa-IR").format(order.order_number)}</b><small>{new Date(order.created_at).toLocaleString("fa-IR")} · {new Intl.NumberFormat("fa-IR").format(order.total_toman)} تومان · {order.payment_status==="paid"?"پرداخت‌شده":order.payment_status==="unpaid"?"پرداخت‌نشده":order.payment_status}</small><small>{String(address.recipient_name||"") } · {String(address.phone||"")} · {String(address.address||"")}</small><small>{order.order_items.map(item=>item.product_name_snapshot+" × "+item.quantity).join("، ")}</small>{order.status==="delivered"&&order.payment_status!=="paid"&&<div className="admin-inline-actions"><select aria-label="حساب دریافت وجه" value={paymentAccountId} onChange={e=>setPaymentAccountId(e.target.value)}><option value="">انتخاب حساب مالی</option>{financialAccounts.filter(a=>a.is_active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><button className="admin-secondary" type="button" disabled={busy||!paymentAccountId} onClick={async()=>{if(!window.confirm("دریافت وجه این سفارش تأیید و در دفتر مالی ثبت شود؟"))return;setBusy(true);setNotice("");try{await recordOrderPayment(order.id,paymentAccountId);setNotice("دریافت وجه ثبت شد و تراکنش درآمدی به دفتر مالی اضافه شد.");await load();}catch(e){setNotice("ثبت دریافت وجه ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>ثبت دریافت وجه</button></div>}</div><select aria-label="وضعیت سفارش" value={orderStatus[order.id]||order.status} onChange={e=>setOrderStatus(v=>({...v,[order.id]:e.target.value}))}><option value="pending">در انتظار بررسی</option><option value="confirmed">تأییدشده</option><option value="processing">در حال آماده‌سازی</option><option value="shipped">ارسال‌شده</option><option value="delivered">تحویل‌شده</option><option value="cancelled" disabled>لغوشده</option><option value="refunded" disabled>مرجوع‌شده</option></select><button className="admin-secondary" type="button" disabled={busy||orderStatus[order.id]===order.status} onClick={async()=>{setBusy(true);setNotice("");try{await updateOrderStatus(order.id,orderStatus[order.id] as "confirmed"|"processing"|"shipped"|"delivered");setNotice("وضعیت سفارش به‌روزرسانی شد.");await load();}catch(e){setNotice("تغییر وضعیت سفارش ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>ذخیره وضعیت</button>{order.status==="pending"&&<button className="admin-secondary" type="button" disabled={busy} onClick={async()=>{if(!window.confirm("سفارش لغو شود و موجودی کالاها به انبار بازگردد؟"))return;setBusy(true);setNotice("");try{await cancelPendingOrder(order.id);setNotice("سفارش لغو شد و موجودی کالاها بازگردانده شد.");await load();}catch(e){setNotice("لغو سفارش ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>لغو سفارش و بازگشت موجودی</button>}</article>})}</div>}
  {tab==="media"&&<>
   <form className="admin-product-form" onSubmit={upload}>
    <label className="admin-field admin-product-image-field"><span>انتخاب تصویر (حداکثر ۸ مگابایت)</span><input id="kojachee-media-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setFile(e.target.files?.[0]||null)} required/></label>
    <label className="admin-field"><span>متن جایگزین تصویر</span><input value={alt} onChange={e=>setAlt(e.target.value)} placeholder="توضیح کوتاه برای دسترس‌پذیری"/></label>
    <label className="admin-field admin-product-image-field"><span>شرح تصویر</span><textarea rows={2} value={caption} onChange={e=>setCaption(e.target.value)}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={!file||busy}>{busy?"در حال بارگذاری…":"بارگذاری در کتابخانه رسانه"}</button></div>
   </form>
   <div className="admin-product-list">{media.map(m=><article className="admin-product-row" key={m.id}>{m.public_url&&<img src={m.public_url} alt={m.alt_text||""}/>}<div><b>{m.file_name}</b><small>{m.alt_text||"بدون متن جایگزین"} · {m.size_bytes?Math.round(m.size_bytes/1024)+" KB":"اندازه نامشخص"}</small></div>{m.public_url&&<button className="admin-secondary" type="button" onClick={()=>void navigator.clipboard.writeText(m.public_url!)}>کپی لینک</button>}</article>)}</div>
  </>}

  {tab==="settings"&&<>
   <div className="admin-overview"><div className="admin-overview-card"><b>ذخیره تنظیمات</b><strong>پایگاه داده مرکزی</strong><small>تغییرات پس از ذخیره برای همه بازدیدکنندگان اعمال می‌شود</small></div><div className="admin-overview-card"><b>حالت نگهداری</b><strong>{settingsDraft.maintenanceMode?"فعال":"غیرفعال"}</strong><small>صفحه عمومی در حالت نگهداری بسته می‌شود؛ پنل مدیریت برای مدیر واردشده باز می‌ماند</small></div></div>
   <div className="admin-form-grid">
    <label className="admin-field"><span>نام برند</span><input value={settingsDraft.brandName} onChange={e=>updateSetting("brandName",e.target.value)} maxLength={60}/></label>
    <label className="admin-field"><span>شعار برند</span><input value={settingsDraft.tagline} onChange={e=>updateSetting("tagline",e.target.value)} maxLength={120}/></label>
    <label className="admin-field admin-product-image-field"><span>نشانی لوگو (URL کتابخانه رسانه)</span><input type="url" value={settingsDraft.logoUrl} onChange={e=>updateSetting("logoUrl",e.target.value)} placeholder="https://..."/></label>
    <label className="admin-field admin-product-image-field"><span>انتخاب لوگو از کتابخانه رسانه</span><select value={settingsDraft.logoUrl} onChange={e=>updateSetting("logoUrl",e.target.value)}><option value="">بدون لوگو / استفاده از نشان متنی</option>{media.filter(item=>item.public_url).map(item=><option key={item.id} value={item.public_url!}>{item.file_name}</option>)}</select><small>ابتدا تصویر را در تب «کتابخانه رسانه» بارگذاری کن؛ سپس از این فهرست انتخابش کن.</small></label>
    {settingsDraft.logoUrl && <div className="admin-media-preview"><img src={settingsDraft.logoUrl} alt="پیش‌نمایش لوگوی انتخاب‌شده" style={{maxWidth:160,maxHeight:90,objectFit:"contain"}}/></div>}
    <label className="admin-field"><span>رنگ اصلی برند</span><input type="color" value={settingsDraft.primaryColor} onChange={e=>updateSetting("primaryColor",e.target.value)}/></label>
    <label className="admin-field"><span>رنگ مکمل</span><input type="color" value={settingsDraft.accentColor} onChange={e=>updateSetting("accentColor",e.target.value)}/></label>
    <label className="admin-field"><span>رنگ پس‌زمینه</span><input type="color" value={settingsDraft.pageBackground} onChange={e=>updateSetting("pageBackground",e.target.value)}/></label>
    <label className="admin-field"><span>متن بالای صفحه اصلی</span><input value={settingsDraft.heroEyebrow} onChange={e=>updateSetting("heroEyebrow",e.target.value)}/></label>
    <label className="admin-field"><span>متن دکمه صفحه اصلی</span><input value={settingsDraft.heroButton} onChange={e=>updateSetting("heroButton",e.target.value)}/></label>
    <label className="admin-field"><span>عملکرد دکمه صفحه اصلی</span><select value={settingsDraft.heroButtonTarget} onChange={e=>updateSetting("heroButtonTarget",e.target.value as SiteSettings["heroButtonTarget"])}><option value="tourism">رفتن به گردشگری</option><option value="map">رفتن به نقشه ایران</option><option value="store">رفتن به فروشگاه</option><option value="trips">رفتن به برنامه سفر</option></select></label>
    <h4 className="admin-product-image-field">مدیریت عنوان‌های ناوبری</h4>
    <label className="admin-field"><span>عنوان خانه</span><input value={settingsDraft.navHomeLabel} onChange={e=>updateSetting("navHomeLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان گردشگری</span><input value={settingsDraft.navTourismLabel} onChange={e=>updateSetting("navTourismLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان نقشه ایران</span><input value={settingsDraft.navMapLabel} onChange={e=>updateSetting("navMapLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان فروشگاه</span><input value={settingsDraft.navStoreLabel} onChange={e=>updateSetting("navStoreLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان سفر من</span><input value={settingsDraft.navTripsLabel} onChange={e=>updateSetting("navTripsLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field admin-product-image-field"><span>عنوان اصلی صفحه نخست</span><textarea rows={2} value={settingsDraft.heroTitle} onChange={e=>updateSetting("heroTitle",e.target.value)}/><small>برای رفتن به خط بعد، Enter بزن.</small></label>
    <label className="admin-field admin-product-image-field"><span>توضیحات صفحه نخست</span><textarea rows={3} value={settingsDraft.heroDescription} onChange={e=>updateSetting("heroDescription",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>متن اطلاعیه عمومی</span><textarea rows={2} value={settingsDraft.announcement} onChange={e=>updateSetting("announcement",e.target.value)}/></label>
    <label className="admin-field"><span>متن پایین سایت</span><input value={settingsDraft.footerText} onChange={e=>updateSetting("footerText",e.target.value)}/></label>
    <label className="admin-field"><span>شماره تماس</span><input value={settingsDraft.contactPhone} onChange={e=>updateSetting("contactPhone",e.target.value)} placeholder="+98..."/></label>
    <label className="admin-field"><span>شماره واتساپ</span><input value={settingsDraft.whatsapp} onChange={e=>updateSetting("whatsapp",e.target.value)} placeholder="98912..."/></label>
    <label className="admin-field"><span>ایمیل پشتیبانی</span><input type="email" value={settingsDraft.supportEmail} onChange={e=>updateSetting("supportEmail",e.target.value)}/></label>
    <label className="admin-field"><span>هزینه ارسال (تومان)</span><input type="number" min={0} step={1000} value={settingsDraft.shippingFeeToman ?? ""} onChange={e=>updateSetting("shippingFeeToman",e.target.value===""?null:Math.max(0,Math.round(Number(e.target.value))))} placeholder="برای رایگان بودن، صفر وارد کن"/></label>
    <small className="admin-save-note">ثبت سفارش تا زمانی که هزینه ارسال را مشخص نکنی فعال نمی‌شود. صفر یعنی ارسال رایگان.</small>
    <label className="admin-field admin-product-image-field"><span>لینک اینستاگرام</span><input type="url" value={settingsDraft.instagramUrl} onChange={e=>updateSetting("instagramUrl",e.target.value)} placeholder="https://instagram.com/..."/></label>
    <label className="admin-field admin-product-image-field"><span>عنوان سئو</span><input value={settingsDraft.seoTitle} onChange={e=>updateSetting("seoTitle",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>توضیحات سئو</span><textarea rows={2} value={settingsDraft.seoDescription} onChange={e=>updateSetting("seoDescription",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>پیام حالت نگهداری</span><textarea rows={2} value={settingsDraft.maintenanceMessage} onChange={e=>updateSetting("maintenanceMessage",e.target.value)}/></label>
   </div>
   <div className="admin-form-grid">
    {([["enableTourism","نمایش بخش گردشگری"],["enableMap","نمایش نقشه ایران"],["enableStore","نمایش فروشگاه"],["enableTrips","نمایش بخش سفر من"],["showHomeHero","نمایش قهرمان صفحه اصلی"],["showHomeSearch","نمایش جست‌وجوی صفحه اصلی"],["showHomeDestinations","نمایش مقصدهای منتخب صفحه اصلی"],["showHomeFeatures","نمایش نوار مزیت‌ها"],["showHomeStore","نمایش بنر فروشگاه در صفحه اصلی"],["showHomePlanner","نمایش بنر برنامه‌ریزی سفر"],["maintenanceMode","فعال‌سازی پیام حالت نگهداری"]] as const).map(([key,label])=><label className="admin-field" key={key}><span>{label}</span><input type="checkbox" checked={settingsDraft[key]} onChange={e=>updateSetting(key,e.target.checked)}/></label>)}
   </div>
   <h4>ترتیب نمایش بخش‌های صفحه اصلی</h4>
   <div className="admin-product-list">{settingsDraft.homeSectionOrder.map((section,index)=><article className="admin-product-row" key={section}><div><b>{homeSectionLabels[section]}</b><small>جایگاه {index+1}</small></div><button className="admin-secondary" type="button" disabled={index===0} onClick={()=>updateSetting("homeSectionOrder",moveOrderedItem(settingsDraft.homeSectionOrder,section,-1))}>بالا ↑</button><button className="admin-secondary" type="button" disabled={index===settingsDraft.homeSectionOrder.length-1} onClick={()=>updateSetting("homeSectionOrder",moveOrderedItem(settingsDraft.homeSectionOrder,section,1))}>پایین ↓</button></article>)}</div>
   <h4>ترتیب آیتم‌های منوی اصلی</h4>
   <div className="admin-product-list">{settingsDraft.navOrder.map((item,index)=><article className="admin-product-row" key={item}><div><b>{navItemLabels[item]}</b><small>جایگاه {index+1}</small></div><button className="admin-secondary" type="button" disabled={index===0} onClick={()=>updateSetting("navOrder",moveOrderedItem(settingsDraft.navOrder,item,-1))}>بالا ↑</button><button className="admin-secondary" type="button" disabled={index===settingsDraft.navOrder.length-1} onClick={()=>updateSetting("navOrder",moveOrderedItem(settingsDraft.navOrder,item,1))}>پایین ↓</button></article>)}</div>
   <div className="admin-product-form-actions"><button className="admin-action" type="button" disabled={busy} onClick={()=>void saveSettings()}>{busy?"در حال ذخیره…":"ذخیره تنظیمات مرکزی اپ"}</button><button className="admin-secondary" type="button" disabled={busy} onClick={()=>setSettingsDraft(settings)}>بازگردانی تغییرات ذخیره‌نشده</button></div>
   <p className="admin-save-note">کنترل‌های صفحه اصلی اکنون مستقیماً بخش‌های خانه را نمایش یا پنهان می‌کنند. این بخش تنظیمات عمومی و غیرمحرمانه را ذخیره می‌کند. رمزها، کلیدهای API خصوصی، اطلاعات درگاه پرداخت و اسرار سرور نباید در این قسمت قرار بگیرند.</p>
  </>}

  {loading&&<p className="admin-save-note">در حال دریافت اطلاعات…</p>}
  {notice&&<p className="admin-inline-notice" role="status">{notice}</p>}
  <p className="admin-save-note">اطلاعات تأمین‌کنندگان محرمانه و فقط برای نقش‌های مجاز است. برای تصاویر، فقط محتوایی را بارگذاری کن که حق استفاده از آن را داری. ایجاد صفحه منتشرشده، ذخیره در CMS است و تا اتصال صفحه‌ساز عمومی، لزوماً به‌صورت خودکار در منوی سایت ظاهر نمی‌شود.</p>
 </section>;
}
