import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
const AdminSalesProfitReport = lazy(() => import("./AdminSalesProfitReport"));
const RuntimeErrorMonitor = lazy(() => import("./RuntimeErrorMonitor"));
const AdminProductProfitability = lazy(() => import("./AdminProductProfitability"));
const AdminProductReplenishment = lazy(() => import("./AdminProductReplenishment"));
const AdminProcurementWorkbench = lazy(() => import("./AdminProcurementWorkbench"));
const AdminProcurementAlerts = lazy(() => import("./AdminProcurementAlerts"));
const AdminPurchaseOrderTimeline = lazy(() => import("./AdminPurchaseOrderTimeline"));
const AdminSectionFallback = () => <p className="admin-save-note" role="status">در حال بارگذاری این بخش مدیریتی…</p>;
import { markPurchaseOrderSent } from "../lib/adminProcurement";
import { getAccessibleTextColor } from "../lib/color-contrast";
import { listAdminAuditLogs, listSuppliers, saveSupplier, listCustomers, saveCustomer, listContentPages, saveContentPage, listMediaAssets, updateMediaAsset, uploadMediaAsset, listOrders, listOrderStatusHistory, updateOrderStatus, updateOrderShipping, cancelPendingOrder, listInventoryProducts, listInventoryMovements, createInventoryMovement, getInventoryReorderReport, listFinancialAccounts, saveFinancialAccount, listFinancialTransactions, listExpenses, createFinancialTransaction, recordExpense, recordOrderPayment, listPurchaseOrders, listSupplierPurchaseBalances, recordSupplierPayment, listInventoryCostReport, createPurchaseOrder, receivePurchaseOrder, savePublicSiteSettings, type HomeSectionKey, type NavItemKey, type SiteSettings } from "../lib/adminData";

type Supplier = { id:string; name:string; phone:string|null; email:string|null; website:string|null; address:string|null; supplier_type:"manufacturer"|"importer"|"distributor"|"wholesaler"|"retailer"|"unknown"; source_url:string|null; contact_verification_status:"verified"|"unverified"|"needs_review"; last_verified_at:string|null; verification_status:"unverified"|"contacted"|"verified"|"rejected"; notes:string|null };
type Customer = {id:string;profile_id:string|null;full_name:string;phone:string|null;email:string|null;notes:string|null;created_at:string};
type Page = { id:string; title:string; slug:string; summary:string|null; content:unknown; seo_title:string|null; seo_description:string|null; status:"draft"|"published"|"archived"; updated_at:string };
type Media = { id:string; file_name:string; public_url:string|null; alt_text:string|null; caption:string|null; size_bytes:number|null; created_at:string };
type AdminAuditLog = {id:number;actor_id:string|null;action:string;entity_type:string;entity_id:string|null;metadata:Record<string,unknown>;created_at:string};
type Order = { id:string; order_number:number; status:string; payment_status:string; payment_method:string|null; subtotal_toman:number; shipping_toman:number; total_toman:number; discount_toman?:number; coupon_code?:string|null; shipping_address:Record<string,unknown>|null; customer_note:string|null; created_at:string; order_items:Array<{id:string;product_name_snapshot:string;quantity:number;unit_price_toman:number;line_total_toman:number;shipping_toman:number}> };
type InventoryProduct={id:string;sku:string|null;name:string;stock_quantity:number;low_stock_threshold:number;status:string};
type InventoryMovement={id:string;product_id:string;movement_type:string;quantity_delta:number;reference_type:string|null;reference_id:string|null;note:string|null;created_at:string;products:{name:string;sku:string|null}[]};
type ReorderRow={product_id:string;sku:string|null;product_name:string;stock_quantity:number;reorder_threshold:number;suggested_reorder_quantity:number};
type FinanceAccount={id:string;name:string;account_type:"cash"|"bank"|"wallet"|"other";currency:string;opening_balance:number;is_active:boolean};
type FinanceTransaction={id:string;account_id:string;direction:"in"|"out";amount_toman:number;category:string;reference_type:string|null;reference_id:string|null;description:string|null;occurred_at:string;financial_accounts?:{name:string}|null};
type Expense={id:string;title:string;category:string;amount_toman:number;expense_date:string;receipt_url:string|null;notes:string|null};
type PurchaseOrderItem={id:string;product_id:string;quantity_ordered:number;quantity_received:number;unit_cost_toman:number;products?:{name:string;sku:string|null}|null};
type PurchaseOrder={id:string;supplier_id:string;status:"draft"|"sent"|"partially_received"|"received"|"cancelled";total_toman:number;expected_at:string|null;notes:string|null;created_at:string;suppliers?:{name:string}|null;purchase_order_items:PurchaseOrderItem[]};
type SupplierPurchaseBalance={purchase_order_id:string;supplier_id:string;supplier_name:string;total_toman:number;paid_toman:number;outstanding_toman:number};
type InventoryCostRow={product_id:string;sku:string|null;product_name:string;stock_quantity:number;purchased_quantity:number;weighted_average_cost_toman:number|null;last_purchase_cost_toman:number|null;last_purchase_at:string|null;estimated_stock_value_toman:number|null};
type PurchaseDraft={supplier_id:string;expected_at:string;notes:string};
type PurchaseLine={product_id:string;quantity:string;unit_cost_toman:string};
const PAGE_SIZE=100;
const PAGINATED_ADMIN_KEYS=new Set(["orders","transactions","expenses","suppliers","customers","pages","media","audit","inventory","movements","purchaseOrders","accounts"]);
const appendUniqueRows=<T extends {id:string|number}>(current:T[],incoming:T[])=>{const seen=new Set(current.map(item=>item.id));return [...current,...incoming.filter(item=>!seen.has(item.id))];};
const withAdminTimeout=<T,>(task:Promise<T>,label:string)=>new Promise<T>((resolve,reject)=>{
 const timer=window.setTimeout(()=>reject(new Error("بارگذاری "+label+" بیش از ۱۲ ثانیه طول کشید.")),12000);
 task.then(value=>{window.clearTimeout(timer);resolve(value);},error=>{window.clearTimeout(timer);reject(error);});
});
const emptyPurchase:PurchaseDraft={supplier_id:"",expected_at:"",notes:""};
const emptyPurchaseLine:PurchaseLine={product_id:"",quantity:"1",unit_cost_toman:""};
type AccountDraft={name:string;account_type:FinanceAccount["account_type"];opening_balance:string};
type TransactionDraft={account_id:string;direction:"in"|"out";amount_toman:string;category:string;description:string};
type ExpenseDraft={account_id:string;title:string;category:string;amount_toman:string;expense_date:string;notes:string;receipt_url:string};
const emptyAccount:AccountDraft={name:"",account_type:"bank",opening_balance:"0"};
const emptyTransaction:TransactionDraft={account_id:"",direction:"in",amount_toman:"",category:"",description:""};
const emptyExpense:ExpenseDraft={account_id:"",title:"",category:"",amount_toman:"",expense_date:new Date().toISOString().slice(0,10),notes:"",receipt_url:""};
const errorText=(error:unknown)=>error instanceof Error?error.message:"خطای نامشخص";
const emptySupplier:SupplierDraft={name:"",phone:"",email:"",website:"",address:"",supplier_type:"unknown",source_url:"",contact_verification_status:"unverified",verification_status:"unverified",notes:""};
type SupplierDraft={name:string;phone:string;email:string;website:string;address:string;supplier_type:Supplier["supplier_type"];source_url:string;contact_verification_status:Supplier["contact_verification_status"];verification_status:Supplier["verification_status"];notes:string};
type CustomerDraft={full_name:string;phone:string;email:string;notes:string};
const emptyCustomer:CustomerDraft={full_name:"",phone:"",email:"",notes:""};
type PageDraft={title:string;slug:string;summary:string;seo_title:string;seo_description:string;status:Page["status"]};
type PageBlockType="heading"|"paragraph"|"quote"|"image"|"button"|"list";
type PageBlock={type:PageBlockType;text:string;url:string;alt:string};
const emptyPageBlock:PageBlock={type:"paragraph",text:"",url:"",alt:""};
const emptyPage:PageDraft={title:"",slug:"",summary:"",seo_title:"",seo_description:"",status:"draft"};
const pageBlockLabels:Record<PageBlockType,string>={heading:"عنوان بخش",paragraph:"پاراگراف",quote:"نقل‌قول",image:"تصویر",button:"دکمه پیونددار",list:"فهرست موارد"};
const safeContentUrl=(value:string)=>{try{const url=new URL(value,window.location.origin);return url.protocol==="https:"||url.protocol==="http:";}catch{return false;}};
const homeSectionLabels:Record<HomeSectionKey,string>={hero:"بخش معرفی و تصویر اصلی",search:"جست‌وجوی مقصد",destinations:"مقصدهای منتخب",features:"نوار مزیت‌ها",store:"بنر فروشگاه",planner:"بنر برنامه‌ریزی سفر"};
const navItemLabels:Record<NavItemKey,string>={home:"خانه",tourism:"گردشگری",map:"نقشه ایران",store:"فروشگاه",trips:"سفر من"};
function moveOrderedItem<T extends string>(items:T[],item:T,direction:number):T[]{
 const current=items.indexOf(item),target=current+direction;
 if(current<0||target<0||target>=items.length)return items;
 const next=[...items];[next[current],next[target]]=[next[target],next[current]];return next;
}
const slug=(value:string)=>{const s=value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");return s||"fa-"+Array.from(value.trim()).map(c=>(c.codePointAt(0)||0).toString(16)).join("-").slice(0,160)};
export default function AdminOperations({settings,onSettingsChange}:{settings:SiteSettings;onSettingsChange:(value:SiteSettings)=>void}){
 const [tab,setTab]=useState<"overview"|"suppliers"|"customers"|"pages"|"media"|"orders"|"inventory"|"purchasing"|"finance"|"reports"|"audit"|"runtime"|"settings">(()=>{const allowed=["overview","suppliers","customers","pages","media","orders","inventory","purchasing","finance","reports","audit","runtime","settings"];const requested=new URLSearchParams(window.location.search).get("adminTab");const stored=(()=>{try{return localStorage.getItem("kojachee:adminOperationsTab")||"";}catch{return "";}})();return allowed.includes(requested||"")?requested as any:allowed.includes(stored)?stored as any:"overview";});
 const [visibleRows,setVisibleRows]=useState(50);
 const [hasMoreByKey,setHasMoreByKey]=useState<Record<string,boolean>>({});
 const [loadingMore,setLoadingMore]=useState(false);
 useEffect(()=>{setVisibleRows(50);},[tab]);
 const [settingsDraft,setSettingsDraft]=useState<SiteSettings>(settings);
 const [draggingHomeSection,setDraggingHomeSection]=useState<HomeSectionKey|null>(null);
 const [suppliers,setSuppliers]=useState<Supplier[]>([]);
 const [customers,setCustomers]=useState<Customer[]>([]);
 const [customer,setCustomer]=useState<CustomerDraft>(emptyCustomer);
 const [customerId,setCustomerId]=useState<string|null>(null);
 const [pages,setPages]=useState<Page[]>([]);
 const [media,setMedia]=useState<Media[]>([]);
 const [mediaSearch,setMediaSearch]=useState("");
 const [editingMediaId,setEditingMediaId]=useState<string|null>(null);
 const [mediaAltDraft,setMediaAltDraft]=useState("");
 const [mediaCaptionDraft,setMediaCaptionDraft]=useState("");
 const [orders,setOrders]=useState<Order[]>([]);
 const [auditLogs,setAuditLogs]=useState<AdminAuditLog[]>([]);
 const [auditSearch,setAuditSearch]=useState("");
 const [auditAction,setAuditAction]=useState("all");
 const [auditEntity,setAuditEntity]=useState("all");
 const [auditFromDate,setAuditFromDate]=useState("");
 const [auditToDate,setAuditToDate]=useState("");
 const [inventoryProducts,setInventoryProducts]=useState<InventoryProduct[]>([]);
 const [inventoryMovements,setInventoryMovements]=useState<InventoryMovement[]>([]);
 const [inventoryMovementSearch,setInventoryMovementSearch]=useState("");
 const [reorderRows,setReorderRows]=useState<ReorderRow[]>([]);
 const [financialAccounts,setFinancialAccounts]=useState<FinanceAccount[]>([]);
 const [financialTransactions,setFinancialTransactions]=useState<FinanceTransaction[]>([]);
 const [expenses,setExpenses]=useState<Expense[]>([]);
 const [purchaseOrders,setPurchaseOrders]=useState<PurchaseOrder[]>([]);
 const [supplierPurchaseBalances,setSupplierPurchaseBalances]=useState<SupplierPurchaseBalance[]>([]);
 const [inventoryCostRows,setInventoryCostRows]=useState<InventoryCostRow[]>([]);
 const [supplierPaymentDrafts,setSupplierPaymentDrafts]=useState<Record<string,{account_id:string;amount_toman:string;description:string}>>({});
 const [purchaseDraft,setPurchaseDraft]=useState<PurchaseDraft>(emptyPurchase);
 const [purchaseLines,setPurchaseLines]=useState<PurchaseLine[]>([{...emptyPurchaseLine}]);
 const [purchaseReceiptDrafts,setPurchaseReceiptDrafts]=useState<Record<string,string>>({});
 const [accountDraft,setAccountDraft]=useState<AccountDraft>(emptyAccount);
 const [transactionDraft,setTransactionDraft]=useState<TransactionDraft>(emptyTransaction);
 const [expenseDraft,setExpenseDraft]=useState<ExpenseDraft>(emptyExpense);
 const [paymentAccountId,setPaymentAccountId]=useState("");
 const [inventoryForm,setInventoryForm]=useState({product_id:"",movement_type:"purchase_receipt" as "opening"|"purchase_receipt"|"sale"|"return"|"adjustment"|"damage",quantity:"1",note:""});
 const [orderStatus,setOrderStatus]=useState<Record<string,string>>({});
 const [orderHistory,setOrderHistory]=useState<Record<string,Awaited<ReturnType<typeof listOrderStatusHistory>>>>({});
 const [expandedOrderHistory,setExpandedOrderHistory]=useState<string[]>([]);
 const [orderShippingDraft,setOrderShippingDraft]=useState<Record<string,string>>({});
 const [supplier,setSupplier]=useState<SupplierDraft>(emptySupplier);
 const [page,setPage]=useState<PageDraft>(emptyPage);
 const [pageBlocks,setPageBlocks]=useState<PageBlock[]>([{...emptyPageBlock}]);
 const [newBlockType,setNewBlockType]=useState<PageBlockType>("paragraph");
 const [supplierId,setSupplierId]=useState<string|null>(null);
 const [pageId,setPageId]=useState<string|null>(null);
 const [file,setFile]=useState<File|null>(null);
 const [alt,setAlt]=useState("");
 const [caption,setCaption]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [notice,setNotice]=useState("");
 const [loadFailures,setLoadFailures]=useState<string[]>([]);
 useEffect(()=>{try{localStorage.setItem("kojachee:adminOperationsTab",tab);}catch{/* Keep active tab for this session. */}const url=new URL(window.location.href);url.searchParams.set("tab","management");url.searchParams.set("adminTab",tab);window.history.replaceState({...((window.history.state||{}) as object),tab:"management",adminTab:tab},"",url.pathname+url.search+url.hash);},[tab]);
 useEffect(()=>{const onPopState=()=>{const requested=new URLSearchParams(window.location.search).get("adminTab");const allowed=["overview","suppliers","customers","pages","media","orders","inventory","purchasing","finance","reports","audit","settings"];if(requested&&allowed.includes(requested))setTab(requested as typeof tab);};window.addEventListener("popstate",onPopState);return()=>window.removeEventListener("popstate",onPopState);},[]);
 const loadedTabs=useRef(new Set<string>());
 const loadSequence=useRef(0);
 const load=useCallback(async(force=false)=>{
  if(!force&&loadedTabs.current.has(tab)){setLoadFailures([]);setNotice("");setLoading(false);return;}
  const sequence=++loadSequence.current;
  setLoadFailures([]);setNotice("");setLoading(true);
  const requests:Array<{key:string;label:string;run:()=>Promise<unknown>} >=[];
  const add=(key:string,label:string,run:()=>Promise<unknown>)=>requests.push({key,label,run});
  // Fetch only the active workspace. Large operational tables are never downloaded just to open the admin panel.
  if(tab==="overview"){
   add("orders","سفارش‌ها",()=>listOrders(0,PAGE_SIZE));
   add("reorder","گزارش سفارش مجدد",getInventoryReorderReport);
  }else if(tab==="reports"){
   add("orders","سفارش‌ها",()=>listOrders(0,PAGE_SIZE));
   add("transactions","تراکنش‌های مالی",()=>listFinancialTransactions(0,PAGE_SIZE));
   add("expenses","هزینه‌ها",()=>listExpenses(0,PAGE_SIZE));
   add("inventoryCost","گزارش بهای خرید و ارزش تقریبی انبار",()=>listInventoryCostReport());
  }else if(tab==="suppliers")add("suppliers","تأمین‌کنندگان",()=>listSuppliers(0,PAGE_SIZE));
  else if(tab==="customers")add("customers","مشتریان",()=>listCustomers(0,PAGE_SIZE));
  else if(tab==="pages")add("pages","صفحات محتوا",()=>listContentPages(0,PAGE_SIZE));
  else if(tab==="media")add("media","کتابخانه رسانه",()=>listMediaAssets(0,PAGE_SIZE));
  else if(tab==="orders")add("orders","سفارش‌ها",()=>listOrders(0,PAGE_SIZE));
  else if(tab==="audit")add("audit","گزارش رخدادهای مدیریتی",()=>listAdminAuditLogs(0,PAGE_SIZE));
  else if(tab==="inventory"){
   add("inventory","کالاهای انبار",()=>listInventoryProducts(0,PAGE_SIZE));
   add("reorder","گزارش سفارش مجدد",getInventoryReorderReport);
   add("movements","دفتر گردش انبار",()=>listInventoryMovements(0,PAGE_SIZE));
  }else if(tab==="purchasing"){
   add("suppliers","تأمین‌کنندگان",()=>listSuppliers(0,PAGE_SIZE));
   add("inventory","کالاهای انبار",()=>listInventoryProducts(0,PAGE_SIZE));
   add("purchaseOrders","سفارش‌های خرید",()=>listPurchaseOrders(0,PAGE_SIZE));
   add("supplierBalances","مانده بدهی تأمین‌کنندگان",()=>listSupplierPurchaseBalances());
   add("accounts","حساب‌های مالی",()=>listFinancialAccounts(0,PAGE_SIZE));
  }else if(tab==="finance"){
   add("accounts","حساب‌های مالی",()=>listFinancialAccounts(0,PAGE_SIZE));
   add("transactions","تراکنش‌های مالی",()=>listFinancialTransactions(0,PAGE_SIZE));
   add("expenses","هزینه‌ها",()=>listExpenses(0,PAGE_SIZE));
   add("supplierBalances","مانده بدهی تأمین‌کنندگان",listSupplierPurchaseBalances);
  }
  if(!requests.length){loadedTabs.current.add(tab);setLoadFailures([]);setLoading(false);return;}
  const results=await Promise.allSettled(requests.map(item=>withAdminTimeout(item.run(),item.label)));
  if(sequence!==loadSequence.current)return;
  const values:Record<string,unknown>={};
  const nextHasMore:Record<string,boolean>={};
  const failed:string[]=[];
  results.forEach((result,index)=>{
   const item=requests[index];
   if(result.status==="fulfilled"){
    values[item.key]=result.value;
    if(PAGINATED_ADMIN_KEYS.has(item.key))nextHasMore[item.key]=Array.isArray(result.value)&&(result.value as unknown[]).length===PAGE_SIZE;
   }else failed.push(item.label);
  });
  setHasMoreByKey(current=>({...current,...nextHasMore}));
  if("suppliers" in values){const data=values.suppliers as Supplier[];setSuppliers(data);setPurchaseDraft(v=>({...v,supplier_id:v.supplier_id||(data[0]?.id??"")}));}
  if("customers" in values)setCustomers(values.customers as Customer[]);
  if("pages" in values)setPages(values.pages as Page[]);
  if("media" in values)setMedia(values.media as Media[]);
  if("orders" in values){const data=values.orders as Order[];setOrders(data);setOrderStatus(Object.fromEntries(data.map(order=>[order.id,order.status])));setOrderShippingDraft(Object.fromEntries(data.map(order=>[order.id,String(order.shipping_toman)])));}
  if("audit" in values)setAuditLogs(values.audit as AdminAuditLog[]);
  if("inventory" in values){const data=values.inventory as InventoryProduct[];setInventoryProducts(data);setInventoryForm(v=>({...v,product_id:v.product_id||(data[0]?.id??"")}));setPurchaseLines(v=>v.map(line=>({...line,product_id:line.product_id||(data[0]?.id??"")})));}
  if("reorder" in values)setReorderRows(values.reorder as ReorderRow[]);
  if("movements" in values)setInventoryMovements(values.movements as InventoryMovement[]);
  if("accounts" in values){const data=values.accounts as FinanceAccount[];setFinancialAccounts(data);setPaymentAccountId(v=>v||(data.find(a=>a.is_active)?.id??""));setTransactionDraft(v=>({...v,account_id:v.account_id||(data[0]?.id??"")}));setExpenseDraft(v=>({...v,account_id:v.account_id||(data[0]?.id??"")}));}
  if("transactions" in values)setFinancialTransactions(values.transactions as FinanceTransaction[]);
  if("expenses" in values)setExpenses(values.expenses as Expense[]);
  if("purchaseOrders" in values)setPurchaseOrders(values.purchaseOrders as PurchaseOrder[]);
  if("supplierBalances" in values)setSupplierPurchaseBalances(values.supplierBalances as SupplierPurchaseBalance[]);
  if("inventoryCost" in values)setInventoryCostRows(values.inventoryCost as InventoryCostRow[]);
  const failedSections=failed;
  setLoadFailures(failedSections);
  if(failedSections.length===0)loadedTabs.current.add(tab);
  setNotice(failedSections.length?("بارگذاری "+failedSections.length+" بخش ناموفق بود؛ بخش‌های سالم همچنان در دسترس‌اند. داده خالی به معنی نبود رکورد نیست. بخش‌های ناموفق: "+failedSections.join("، ")+". اتصال و مجوزها را بررسی و دوباره بارگذاری کن."):"");
  setLoading(false);
 },[tab]);
 const loadMoreActiveTab=async()=>{
  if(loadingMore)return;
  const pageRequests:Array<{key:string;label:string;offset:number;run:()=>Promise<unknown>} >=[];
  const addPage=(key:string,label:string,offset:number,run:(from:number,size:number)=>Promise<unknown>)=>{if(hasMoreByKey[key])pageRequests.push({key,label,offset,run:()=>run(offset,PAGE_SIZE)});};
  if(tab==="orders"||tab==="overview")addPage("orders","سفارش‌ها",orders.length,listOrders);
  if(tab==="reports"){addPage("orders","سفارش‌ها",orders.length,listOrders);addPage("transactions","تراکنش‌های مالی",financialTransactions.length,listFinancialTransactions);addPage("expenses","هزینه‌ها",expenses.length,listExpenses);}
  if(tab==="suppliers"||tab==="purchasing")addPage("suppliers","تأمین‌کنندگان",suppliers.length,listSuppliers);
  if(tab==="customers")addPage("customers","مشتریان",customers.length,listCustomers);
  if(tab==="pages")addPage("pages","صفحات محتوا",pages.length,listContentPages);
  if(tab==="media")addPage("media","کتابخانه رسانه",media.length,listMediaAssets);
  if(tab==="audit")addPage("audit","رخدادها",auditLogs.length,listAdminAuditLogs);
  if(tab==="inventory"||tab==="purchasing")addPage("inventory","کالاهای انبار",inventoryProducts.length,listInventoryProducts);
  if(tab==="inventory")addPage("movements","دفتر گردش انبار",inventoryMovements.length,listInventoryMovements);
  if(tab==="purchasing")addPage("purchaseOrders","سفارش‌های خرید",purchaseOrders.length,listPurchaseOrders);
  if(tab==="purchasing"||tab==="finance")addPage("accounts","حساب‌های مالی",financialAccounts.length,listFinancialAccounts);
  if(tab==="finance"||tab==="reports"){addPage("transactions","تراکنش‌های مالی",financialTransactions.length,listFinancialTransactions);addPage("expenses","هزینه‌ها",expenses.length,listExpenses);}
  if(!pageRequests.length)return;
  setLoadingMore(true);
  try{
   const results=await Promise.allSettled(pageRequests.map(item=>withAdminTimeout(item.run(),item.label)));
   const failed:string[]=[];
   results.forEach((result,index)=>{
    const item=pageRequests[index];
    if(result.status!=="fulfilled"){failed.push(item.label);return;}
    const rows=result.value as Array<{id:string|number}>;
    setHasMoreByKey(current=>({...current,[item.key]:rows.length===PAGE_SIZE}));
    if(item.key==="orders")setOrders(current=>appendUniqueRows(current,rows as Order[]));
    if(item.key==="transactions")setFinancialTransactions(current=>appendUniqueRows(current,rows as FinanceTransaction[]));
    if(item.key==="expenses")setExpenses(current=>appendUniqueRows(current,rows as Expense[]));
    if(item.key==="suppliers")setSuppliers(current=>appendUniqueRows(current,rows as Supplier[]));
    if(item.key==="customers")setCustomers(current=>appendUniqueRows(current,rows as Customer[]));
    if(item.key==="pages")setPages(current=>appendUniqueRows(current,rows as Page[]));
    if(item.key==="media")setMedia(current=>appendUniqueRows(current,rows as Media[]));
    if(item.key==="audit")setAuditLogs(current=>appendUniqueRows(current,rows as AdminAuditLog[]));
    if(item.key==="inventory")setInventoryProducts(current=>appendUniqueRows(current,rows as InventoryProduct[]));
    if(item.key==="movements")setInventoryMovements(current=>appendUniqueRows(current,rows as InventoryMovement[]));
    if(item.key==="purchaseOrders")setPurchaseOrders(current=>appendUniqueRows(current,rows as PurchaseOrder[]));
    if(item.key==="accounts")setFinancialAccounts(current=>appendUniqueRows(current,rows as FinanceAccount[]));
   });
   if(failed.length)setNotice("بارگذاری صفحه بعد برای این بخش‌ها ناموفق بود: "+failed.join("، "));
   else setVisibleRows(value=>value+50);
  }finally{setLoadingMore(false);}
 };
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{setSettingsDraft(settings);},[settings]);
 const reorderHomeSection=(from:HomeSectionKey,to:HomeSectionKey)=>{const items=[...settingsDraft.homeSectionOrder];const source=items.indexOf(from),target=items.indexOf(to);if(source<0||target<0||source===target)return;const [moved]=items.splice(source,1);items.splice(target,0,moved);updateSetting("homeSectionOrder",items);};
 const updateSetting=<K extends keyof SiteSettings,>(key:K,value:SiteSettings[K])=>setSettingsDraft(current=>{const next={...current,[key]:value};if(key==="primaryColor"&&typeof value==="string"){next.heroTone=value;next.buttonTone=value;}if(key==="accentColor"&&typeof value==="string"){next.goldTone=value;next.borderTone=value;}if(key==="pageBackground"&&typeof value==="string")next.luxuryBackground=value;if(key==="luxuryBackground"&&typeof value==="string")next.pageBackground=value;return next;});
 const settingsDirty=JSON.stringify(settingsDraft)!==JSON.stringify(settings);
 const inventoryMovementQuery=inventoryMovementSearch.trim().toLocaleLowerCase("fa-IR");
 const filteredInventoryMovements=inventoryMovements.filter(item=>[item.products?.[0]?.name||"",item.products?.[0]?.sku||"",item.movement_type,item.note||"",item.reference_type||"",item.reference_id||""].some(value=>value.toLocaleLowerCase("fa-IR").includes(inventoryMovementQuery)));
 const movementLabels:Record<string,string>={opening:"موجودی اولیه",purchase_receipt:"رسید خرید",return:"مرجوعی",sale:"خروج بابت فروش",damage:"ضایعات",adjustment:"اصلاح موجودی"};
 const filteredAuditLogs=auditLogs.filter(item=>{
  const haystack=[item.action,item.entity_type,item.entity_id||"",item.actor_id||"",JSON.stringify(item.metadata||{})].join(" ").toLocaleLowerCase("fa-IR");
  const matchesSearch=haystack.includes(auditSearch.trim().toLocaleLowerCase("fa-IR"));
  const matchesAction=auditAction==="all"||item.action===auditAction;
  const matchesEntity=auditEntity==="all"||item.entity_type===auditEntity;
  const day=item.created_at.slice(0,10);
  return matchesSearch&&matchesAction&&matchesEntity&&(!auditFromDate||day>=auditFromDate)&&(!auditToDate||day<=auditToDate);
 });
 const auditEntityOptions=Array.from(new Set(auditLogs.map(item=>item.entity_type))).sort();
 const filteredMedia=media.filter(item=>[item.file_name,item.alt_text||"",item.caption||""].some(value=>value.toLocaleLowerCase("fa-IR").includes(mediaSearch.trim().toLocaleLowerCase("fa-IR"))));
 const activeTabCount=tab==="audit"?filteredAuditLogs.length:
  tab==="customers"?customers.length:
  tab==="suppliers"?suppliers.length:
  tab==="pages"?pages.length:
  tab==="media"?filteredMedia.length:
  tab==="orders"?orders.length:
  tab==="inventory"?Math.max(inventoryProducts.length,filteredInventoryMovements.length,reorderRows.length,inventoryCostRows.length):
  tab==="purchasing"?Math.max(purchaseOrders.length,suppliers.length,inventoryProducts.length,supplierPurchaseBalances.length,financialAccounts.length):
  tab==="finance"?Math.max(financialAccounts.length,financialTransactions.length,expenses.length):
  tab==="reports"?Math.max(inventoryCostRows.length,financialTransactions.length,expenses.length,orders.length):0;
 const activeTabHasMore=tab==="orders"?Boolean(hasMoreByKey.orders):
  tab==="customers"?Boolean(hasMoreByKey.customers):
  tab==="suppliers"?Boolean(hasMoreByKey.suppliers):
  tab==="pages"?Boolean(hasMoreByKey.pages):
  tab==="media"?Boolean(hasMoreByKey.media):
  tab==="audit"?Boolean(hasMoreByKey.audit):
  tab==="inventory"?Boolean(hasMoreByKey.inventory||hasMoreByKey.movements):
  tab==="purchasing"?Boolean(hasMoreByKey.suppliers||hasMoreByKey.inventory||hasMoreByKey.purchaseOrders||hasMoreByKey.accounts):
  tab==="finance"?Boolean(hasMoreByKey.accounts||hasMoreByKey.transactions||hasMoreByKey.expenses):
  tab==="reports"?Boolean(hasMoreByKey.orders||hasMoreByKey.transactions||hasMoreByKey.expenses):false;
 const activeOrders=orders.filter(order=>order.status!=="cancelled");
 const orderValue=activeOrders.reduce((sum,order)=>sum+Number(order.total_toman||0),0);
 const shippingValue=activeOrders.reduce((sum,order)=>sum+Number(order.shipping_toman||0),0);
 const pendingCount=orders.filter(order=>["pending","confirmed","processing"].includes(order.status)).length;
 const incomingTotal=financialTransactions.filter(item=>item.direction==="in").reduce((sum,item)=>sum+Number(item.amount_toman||0),0);
 const outgoingTotal=financialTransactions.filter(item=>item.direction==="out").reduce((sum,item)=>sum+Number(item.amount_toman||0),0);
 const expenseTotal=expenses.reduce((sum,item)=>sum+Number(item.amount_toman||0),0);
 const money=(amount:number)=>Math.round(amount).toLocaleString("fa-IR")+" تومان";
 const statusLabels:Record<string,string>={pending:"در انتظار",confirmed:"تأییدشده",processing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده",cancelled:"لغوشده",refunded:"مرجوع‌شده"};
 const allowedNextStatuses:Record<string,string[]>={pending:["confirmed"],confirmed:["processing"],processing:["shipped"],shipped:["delivered"],delivered:[],cancelled:[],refunded:[]};
 const toggleOrderHistory=async(orderId:string)=>{
  if(expandedOrderHistory.includes(orderId)){setExpandedOrderHistory(current=>current.filter(id=>id!==orderId));return;}
  setExpandedOrderHistory(current=>[...current,orderId]);
  if(orderId in orderHistory)return;
  try{const rows=await listOrderStatusHistory(orderId);setOrderHistory(current=>({...current,[orderId]:rows}));}
  catch(error){setNotice("دریافت تاریخچه سفارش ناموفق بود؛ migration تاریخچه باید روی پایگاه داده اجرا شده باشد: "+errorText(error));setExpandedOrderHistory(current=>current.filter(id=>id!==orderId));}
 };
 const updateSocialLink=(id:string,patch:Partial<{platform:string;label:string;url:string;enabled:boolean}>)=>updateSetting("customSocialLinks",(settingsDraft.customSocialLinks||[]).map(link=>link.id===id?{...link,...patch}:link));
 const addSocialLink=()=>updateSetting("customSocialLinks",[...(settingsDraft.customSocialLinks||[]),{id:"social-"+Date.now(),platform:"instagram",label:"اینستاگرام",url:"https://",enabled:true}]);
 const removeSocialLink=(id:string)=>updateSetting("customSocialLinks",(settingsDraft.customSocialLinks||[]).filter(link=>link.id!==id));
 const moveSocialLink=(id:string,direction:number)=>{const links=[...(settingsDraft.customSocialLinks||[])];const index=links.findIndex(link=>link.id===id),target=index+direction;if(index<0||target<0||target>=links.length)return;[links[index],links[target]]=[links[target],links[index]];updateSetting("customSocialLinks",links);};
 const updateNavLink=(id:string,patch:Partial<{label:string;url:string;enabled:boolean;target:"same"|"new";group:string;parentId?:string}>)=>updateSetting("customNavLinks",(settingsDraft.customNavLinks||[]).map(link=>link.id===id?{...link,...patch}:link));
 const addNavLink=()=>updateSetting("customNavLinks",[...(settingsDraft.customNavLinks||[]),{id:"nav-"+Date.now(),label:"پیوند جدید",url:"https://",enabled:true,target:"new",group:""}]);
 const removeNavLink=(id:string)=>updateSetting("customNavLinks",(settingsDraft.customNavLinks||[]).filter(link=>link.id!==id));
 const moveNavLink=(id:string,direction:number)=>{const links=[...(settingsDraft.customNavLinks||[])];const index=links.findIndex(link=>link.id===id),target=index+direction;if(index<0||target<0||target>=links.length)return;[links[index],links[target]]=[links[target],links[index]];updateSetting("customNavLinks",links);};
 const updateFooterLink=(id:string,patch:Partial<{label:string;url:string;enabled:boolean;target:"same"|"new"}>)=>updateSetting("customFooterLinks",(settingsDraft.customFooterLinks||[]).map(link=>link.id===id?{...link,...patch}:link));
 const addFooterLink=()=>updateSetting("customFooterLinks",[...(settingsDraft.customFooterLinks||[]),{id:"footer-"+Date.now(),label:"پیوند جدید",url:"https://",enabled:true,target:"new"}]);
 const removeFooterLink=(id:string)=>updateSetting("customFooterLinks",(settingsDraft.customFooterLinks||[]).filter(link=>link.id!==id));
 const moveFooterLink=(id:string,direction:number)=>{const links=[...(settingsDraft.customFooterLinks||[])];const index=links.findIndex(link=>link.id===id),target=index+direction;if(index<0||target<0||target>=links.length)return;[links[index],links[target]]=[links[target],links[index]];updateSetting("customFooterLinks",links);};
 const saveSettings=async()=>{if(busy)return;const start=settingsDraft.announcementStartAt?Date.parse(settingsDraft.announcementStartAt):null;const end=settingsDraft.announcementEndAt?Date.parse(settingsDraft.announcementEndAt):null;if((start!==null&&!Number.isFinite(start))||(end!==null&&!Number.isFinite(end))||(start!==null&&end!==null&&start>=end)){setNotice("بازه زمانی اطلاعیه معتبر نیست؛ زمان پایان باید بعد از زمان شروع باشد.");return;}if(Boolean(settingsDraft.announcementLink||settingsDraft.announcementLinkLabel)&&(!settingsDraft.announcementLink?.trim()||!settingsDraft.announcementLinkLabel?.trim()||!safeContentUrl(settingsDraft.announcementLink)||settingsDraft.announcementLinkLabel.length>40)){setNotice("برای دکمه اطلاعیه، عنوان حداکثر ۴۰ نویسه و نشانی معتبر HTTP یا HTTPS وارد کن.");return;}const invalidFooter=(settingsDraft.customFooterLinks||[]).find(link=>!link.label.trim()||!safeContentUrl(link.url));const invalidNav=(settingsDraft.customNavLinks||[]).find(link=>!link.label.trim()||!safeContentUrl(link.url));const invalidSocial=(settingsDraft.customSocialLinks||[]).find(link=>!link.label.trim()||!safeContentUrl(link.url));if(invalidFooter||invalidNav||invalidSocial){setNotice("برای هر پیوند سفارشی سربرگ، پابرگ یا شبکه اجتماعی، عنوان و نشانی معتبر HTTP یا HTTPS وارد کن.");return;}setBusy(true);setNotice("");try{await savePublicSiteSettings(settingsDraft);onSettingsChange(settingsDraft);setNotice("تنظیمات اپ در پایگاه داده مرکزی ذخیره و برای همه کاربران قابل دریافت شد.");}catch(e){setNotice("ذخیره تنظیمات انجام نشد: "+errorText(e));}finally{setBusy(false);}};
 const saveOrderShipping=async(order:Order)=>{
  const shipping=Number(orderShippingDraft[order.id]??order.shipping_toman);
  if(!Number.isSafeInteger(shipping)||shipping<0||shipping>1000000000000){setNotice("هزینه ارسال سفارش باید عدد صحیح و غیرمنفی باشد.");return;}
  setBusy(true);setNotice("");
  try{await updateOrderShipping(order.id,shipping);setNotice("هزینه ارسال این سفارش و مبلغ نهایی آن به‌روزرسانی شد.");await load(true);}
  catch(e){setNotice("ویرایش هزینه ارسال سفارش ناموفق بود: "+errorText(e));}
  finally{setBusy(false);}
 };
 const savePurchaseForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;if(!purchaseDraft.supplier_id){setNotice("ابتدا یک تأمین‌کننده ثبت کن.");return;}const items=purchaseLines.map(line=>({product_id:line.product_id,quantity:Math.round(Number(line.quantity)),unit_cost_toman:Math.round(Number(line.unit_cost_toman))}));if(items.some(item=>!item.product_id||!Number.isSafeInteger(item.quantity)||item.quantity<1||!Number.isSafeInteger(item.unit_cost_toman)||item.unit_cost_toman<0)){setNotice("هر ردیف خرید باید کالا، تعداد معتبر و بهای واحد غیرمنفی داشته باشد.");return;}setBusy(true);setNotice("");try{await createPurchaseOrder({supplier_id:purchaseDraft.supplier_id,expected_at:purchaseDraft.expected_at||null,notes:purchaseDraft.notes,items});setPurchaseDraft(v=>({...emptyPurchase,supplier_id:v.supplier_id}));setPurchaseLines([{...emptyPurchaseLine,product_id:inventoryProducts[0]?.id??""}]);setNotice("سفارش خرید ایجاد شد. با ثبت رسید، موجودی انبار افزایش پیدا می‌کند.");await load(true);}catch(e){setNotice("ایجاد سفارش خرید ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveSupplierPayment=async(order:PurchaseOrder,balance:SupplierPurchaseBalance)=>{
   const draft=supplierPaymentDrafts[order.id]??{account_id:financialAccounts.find(a=>a.is_active)?.id??"",amount_toman:"",description:""};
   const amount=Number(draft.amount_toman);
   if(!draft.account_id){setNotice("برای ثبت پرداخت، حساب مالی فعال انتخاب کن.");return;}
   if(!Number.isSafeInteger(amount)||amount<=0||amount>balance.outstanding_toman){setNotice("مبلغ پرداخت باید عدد صحیح، مثبت و حداکثر برابر مانده بدهی سفارش باشد.");return;}
   if(!window.confirm("پرداخت "+money(amount)+" به "+balance.supplier_name+" از حساب انتخاب‌شده ثبت شود؟"))return;
   setBusy(true);setNotice("");
   try{const remaining=await recordSupplierPayment({purchase_order_id:order.id,account_id:draft.account_id,amount_toman:amount,description:draft.description});setSupplierPaymentDrafts(v=>({...v,[order.id]:{...draft,amount_toman:"",description:""}}));setNotice("پرداخت تأمین‌کننده به‌صورت اتمیک در دفتر مالی ثبت شد. مانده بدهی این سفارش: "+money(remaining)+".");await load(true);}
   catch(e){setNotice("ثبت پرداخت تأمین‌کننده ناموفق بود: "+errorText(e));}
   finally{setBusy(false);}
  };
  const receivePurchaseSelection=async(order:PurchaseOrder)=>{
  const items=order.purchase_order_items.map(item=>({purchase_order_item_id:item.id,quantity:Number(purchaseReceiptDrafts[item.id]??0)})).filter(item=>item.quantity>0);
  if(!items.length){setNotice("برای ثبت رسید، مقدار دریافتی حداقل یک قلم را وارد کن.");return;}
  const invalid=items.some(receipt=>{const line=order.purchase_order_items.find(item=>item.id===receipt.purchase_order_item_id);return !line||!Number.isSafeInteger(receipt.quantity)||receipt.quantity<=0||receipt.quantity>line.quantity_ordered-line.quantity_received;});
  if(invalid){setNotice("مقدار دریافتی نمی‌تواند از مانده سفارش بیشتر باشد.");return;}
  const summary=items.map(receipt=>{const line=order.purchase_order_items.find(item=>item.id===receipt.purchase_order_item_id)!;return (line.products?.name||inventoryProducts.find(p=>p.id===line.product_id)?.name||"کالا")+" × "+receipt.quantity;}).join("، ");
  if(!window.confirm("رسید اقلام انتخاب‌شده ثبت شود؟\n"+summary+"\nفقط همین تعداد به موجودی انبار اضافه می‌شود."))return;
  setBusy(true);setNotice("");
  try{const complete=await receivePurchaseOrder(order.id,items);setPurchaseReceiptDrafts(current=>{const next={...current};for(const receipt of items)delete next[receipt.purchase_order_item_id];return next;});setNotice(complete?"رسید ثبت شد؛ سفارش به‌طور کامل دریافت شد.":"رسید مرحله‌ای ثبت شد؛ مانده سفارش برای دریافت بعدی باز است.");await load(true);}
  catch(e){setNotice("ثبت رسید خرید ناموفق بود: "+errorText(e));}
  finally{setBusy(false);}
 };
 const saveAccountForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const opening=Math.round(Number(accountDraft.opening_balance));if(!Number.isSafeInteger(opening)||opening<0){setNotice("موجودی افتتاحیه باید عدد صحیح و غیرمنفی باشد.");return;}setBusy(true);setNotice("");try{await saveFinancialAccount({name:accountDraft.name,account_type:accountDraft.account_type,opening_balance:opening,currency:"IRT",is_active:true});setAccountDraft(emptyAccount);setNotice("حساب مالی ایجاد شد.");await load(true);}catch(e){setNotice("ایجاد حساب مالی ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveTransactionForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const amount=Math.round(Number(transactionDraft.amount_toman));if(!Number.isSafeInteger(amount)||amount<=0){setNotice("مبلغ تراکنش باید عدد صحیح و بزرگ‌تر از صفر باشد.");return;}setBusy(true);setNotice("");try{await createFinancialTransaction({...transactionDraft,amount_toman:amount});setTransactionDraft(v=>({...emptyTransaction,account_id:v.account_id}));setNotice("تراکنش مالی در دفتر ثبت شد.");await load(true);}catch(e){setNotice("ثبت تراکنش مالی ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveExpenseForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const amount=Math.round(Number(expenseDraft.amount_toman));if(!Number.isSafeInteger(amount)||amount<=0){setNotice("مبلغ هزینه باید عدد صحیح و بزرگ‌تر از صفر باشد.");return;}setBusy(true);setNotice("");try{await recordExpense({...expenseDraft,amount_toman:amount});setExpenseDraft(v=>({...emptyExpense,account_id:v.account_id,expense_date:new Date().toISOString().slice(0,10)}));setNotice("هزینه و خروج وجه به‌صورت اتمیک ثبت شد.");await load(true);}catch(e){setNotice("ثبت هزینه ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveCustomerForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setNotice("");try{await saveCustomer({...customer,id:customerId??undefined});setCustomer(emptyCustomer);setCustomerId(null);setNotice("اطلاعات مشتری در CRM ذخیره شد.");await load(true);}catch(e){setNotice("ذخیره مشتری ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const editCustomer=(item:Customer)=>{setCustomerId(item.id);setCustomer({full_name:item.full_name,phone:item.phone||"",email:item.email||"",notes:item.notes||""});setTab("customers");};
 const saveSupplierForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setNotice("");try{await saveSupplier({...supplier,id:supplierId??undefined});setSupplier(emptySupplier);setSupplierId(null);setNotice("اطلاعات تأمین‌کننده در دیتابیس ذخیره شد.");await load(true);}catch(e){setNotice("ذخیره تأمین‌کننده ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const savePageForm=async(e:FormEvent)=>{e.preventDefault();if(busy)return;const content=pageBlocks.map(block=>({...block,text:block.text.trim(),url:block.url.trim(),alt:block.alt.trim()})).filter(block=>block.text||block.url);if(!content.length){setNotice("حداقل یک بلوک محتوایی اضافه کن.");return;}for(const block of content){if((block.type==="image"||block.type==="button")&&!safeContentUrl(block.url)){setNotice("برای تصویر یا دکمه، نشانی معتبر HTTP یا HTTPS وارد کن.");return;}if(block.type==="image"&&!block.alt){setNotice("برای هر تصویر، متن جایگزین (Alt) بنویس تا دسترس‌پذیر باشد.");return;}if(block.type==="button"&&!block.text){setNotice("متن دکمه را وارد کن.");return;}}setBusy(true);setNotice("");try{await saveContentPage({id:pageId??undefined,title:page.title,slug:page.slug.trim()||slug(page.title),summary:page.summary||null,content,seo_title:page.seo_title||null,seo_description:page.seo_description||null,status:page.status});setPage(emptyPage);setPageBlocks([{...emptyPageBlock}]);setPageId(null);setNotice("صفحه و بلوک‌های محتوایی ذخیره شدند.");await load(true);}catch(e){setNotice("ذخیره صفحه ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const saveMediaMetadata=async(e:FormEvent)=>{e.preventDefault();if(!editingMediaId||busy)return;setBusy(true);setNotice("");try{const updated=await updateMediaAsset(editingMediaId,{alt_text:mediaAltDraft,caption:mediaCaptionDraft});setMedia(items=>items.map(item=>item.id===editingMediaId?{...item,alt_text:updated.alt_text,caption:updated.caption}:item));setEditingMediaId(null);setNotice("متن جایگزین و شرح تصویر ذخیره شد.");}catch(e){setNotice("ویرایش اطلاعات تصویر ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const editMedia=(item:Media)=>{setEditingMediaId(item.id);setMediaAltDraft(item.alt_text||"");setMediaCaptionDraft(item.caption||"");};
 const upload=async(e:FormEvent)=>{e.preventDefault();if(!file||busy)return;setBusy(true);setNotice("");try{await uploadMediaAsset(file,alt,caption);setFile(null);setAlt("");setCaption("");const input=document.getElementById("kojachee-media-file") as HTMLInputElement|null;if(input)input.value="";setNotice("تصویر در فضای ذخیره‌سازی بارگذاری و در کتابخانه ثبت شد.");await load(true);}catch(e){setNotice("بارگذاری تصویر ناموفق بود: "+errorText(e));}finally{setBusy(false);}};
 const editPage=(item:Page)=>{const content=Array.isArray(item.content)?item.content as Array<{type?:string;text?:string;url?:string;alt?:string}>:[];const allowed:PageBlockType[]=["heading","paragraph","quote","image","button","list"];const blocks=content.map(x=>({type:allowed.includes(x.type as PageBlockType)?x.type as PageBlockType:"paragraph",text:x.text||"",url:x.url||"",alt:x.alt||""}));setPageId(item.id);setPage({title:item.title,slug:item.slug,summary:item.summary||"",seo_title:item.seo_title||"",seo_description:item.seo_description||"",status:item.status});setPageBlocks(blocks.length?blocks:[{...emptyPageBlock}]);setTab("pages");};
 return <section className="admin-catalog">
  <div className="admin-catalog-head"><div><h3>مدیریت عملیات و محتوا</h3><p>مشتریان، تأمین‌کنندگان، صفحه‌ساز، رسانه، سفارش‌ها، انبار، خرید و تأمین، مالی و تنظیمات مرکزی در یک پنل.</p></div><button className="admin-secondary" type="button" onClick={()=>void load(true)} disabled={loading||busy}>بازخوانی</button></div>{loadFailures.length>0&&<div className="admin-load-warning" role="alert"><b>برخی داده‌ها دریافت نشدند</b><span>{loadFailures.join(" · ")}</span><button type="button" className="admin-secondary" onClick={()=>void load()} disabled={loading||busy}>تلاش مجدد</button></div>}
  <div className="admin-tabs admin-operations-tabs" role="group" aria-label="بخش‌های پنل مدیریت"><button type="button" className={tab==="overview"?"active":""} aria-pressed={tab==="overview"} onClick={()=>setTab("overview")}>نمای کلی</button><button type="button" className={tab==="reports"?"active":""} aria-pressed={tab==="reports"} onClick={()=>setTab("reports")}>گزارش‌ها</button><button type="button" className={tab==="suppliers"?"active":""} aria-pressed={tab==="suppliers"} onClick={()=>setTab("suppliers")}>تأمین‌کنندگان ({suppliers.length})</button><button type="button" className={tab==="customers"?"active":""} aria-pressed={tab==="customers"} onClick={()=>setTab("customers")}>مشتریان ({customers.length})</button><button type="button" className={tab==="pages"?"active":""} aria-pressed={tab==="pages"} onClick={()=>setTab("pages")}>صفحات محتوا ({pages.length})</button><button type="button" className={tab==="media"?"active":""} aria-pressed={tab==="media"} onClick={()=>setTab("media")}>کتابخانه رسانه ({media.length})</button><button type="button" className={tab==="orders"?"active":""} aria-pressed={tab==="orders"} onClick={()=>setTab("orders")}>سفارش‌ها ({orders.length})</button><button type="button" className={tab==="inventory"?"active":""} aria-pressed={tab==="inventory"} onClick={()=>setTab("inventory")}>انبار ({inventoryProducts.length})</button><button type="button" className={tab==="purchasing"?"active":""} aria-pressed={tab==="purchasing"} onClick={()=>setTab("purchasing")}>خرید و تأمین ({purchaseOrders.length})</button><button type="button" className={tab==="finance"?"active":""} aria-pressed={tab==="finance"} onClick={()=>setTab("finance")}>مالی ({financialTransactions.length})</button><button type="button" className={tab==="audit"?"active":""} aria-pressed={tab==="audit"} onClick={()=>setTab("audit")}>رخدادها ({auditLogs.length})</button><button type="button" className={tab==="runtime"?"active":""} aria-pressed={tab==="runtime"} onClick={()=>setTab("runtime")}>خطاها و پایش</button><button type="button" className={tab==="settings"?"active":""} aria-pressed={tab==="settings"} onClick={()=>setTab("settings")}>تنظیمات اپ</button></div>
  {activeTabCount>visibleRows?<button type="button" className="admin-secondary admin-load-more" onClick={()=>setVisibleRows(value=>value+50)}>نمایش ۵۰ مورد بیشتر در فهرست این بخش ({visibleRows.toLocaleString("fa-IR")} از {activeTabCount.toLocaleString("fa-IR")})</button>:activeTabHasMore&&tab!=="overview"&&<button type="button" className="admin-secondary admin-load-more" onClick={()=>void loadMoreActiveTab()} disabled={loadingMore}>{loadingMore?"در حال دریافت صفحه بعد…":"بارگذاری ۱۰۰ رکورد بعدی از سرور"}</button>}
  {tab==="overview"&&<section className="admin-insights">
   <div className="admin-insights-heading"><div><span className="eyebrow">مرکز فرمان کجاچی</span><h3>نمای کلی کسب‌وکار</h3><p>شاخص‌ها از اطلاعات موجود در پنل استخراج شده‌اند؛ با افزودن داده واقعی، این داشبورد به‌روز می‌شود.</p></div><button className="admin-secondary" type="button" onClick={()=>void load()} disabled={loading||busy}>به‌روزرسانی داده‌ها</button></div>
   <div className="admin-metric-grid">
    <article className="admin-metric-card"><span>ارزش سفارش‌های غیرلغوشده</span><b>{money(orderValue)}</b><small>{activeOrders.length.toLocaleString("fa-IR")} سفارش</small></article>
    <article className="admin-metric-card"><span>سفارش‌های نیازمند اقدام</span><b>{pendingCount.toLocaleString("fa-IR")}</b><small>در انتظار، تأیید یا آماده‌سازی</small></article>
    <article className="admin-metric-card"><span>هزینه ارسال سفارش‌ها</span><b>{money(shippingValue)}</b><small>مجموع سفارش‌های غیرلغوشده</small></article>
    <article className="admin-metric-card"><span>هشدار موجودی</span><b>{reorderRows.length.toLocaleString("fa-IR")}</b><small>کالاهای رسیده به نقطه سفارش</small></article>
   </div>
   <div className="admin-insights-columns">
    <div className="admin-insights-panel"><h4>نیازمند پیگیری</h4>{pendingCount===0&&reorderRows.length===0?<p className="admin-save-note">در داده‌های فعلی موردی برای پیگیری فوری ثبت نشده است.</p>:<div className="admin-alert-list">{orders.filter(order=>["pending","confirmed","processing"].includes(order.status)).slice(0,5).map(order=><div key={order.id}><b>سفارش #{order.order_number}</b><small>{statusLabels[order.status]||order.status} · {money(Number(order.total_toman))}</small><button type="button" className="admin-secondary" onClick={()=>setTab("orders")}>مشاهده</button></div>)}{reorderRows.slice(0,5).map(item=><div key={item.product_id}><b>{item.product_name}</b><small>موجودی: {item.stock_quantity.toLocaleString("fa-IR")} · پیشنهاد تأمین: {item.suggested_reorder_quantity.toLocaleString("fa-IR")}</small><button type="button" className="admin-secondary" onClick={()=>setTab("inventory")}>انبار</button></div>)}</div>}</div>
    <div className="admin-insights-panel"><h4>دسترسی سریع</h4><div className="admin-quick-actions"><button type="button" onClick={()=>setTab("orders")}>مدیریت سفارش‌ها</button><button type="button" onClick={()=>setTab("inventory")}>کنترل انبار</button><button type="button" onClick={()=>setTab("purchasing")}>ثبت خرید از تأمین‌کننده</button><button type="button" onClick={()=>setTab("finance")}>دفتر مالی</button><button type="button" onClick={()=>setTab("customers")}>مدیریت مشتریان</button><button type="button" onClick={()=>setTab("settings")}>تنظیمات و ظاهر اپ</button></div></div>
   </div>
  </section>}
  {tab==="runtime"&&<Suspense fallback={<AdminSectionFallback/>}><RuntimeErrorMonitor/></Suspense>}
  {tab==="audit"&&<section className="admin-audit-center">
   <div className="admin-insights-heading"><div><span className="eyebrow">ردیابی عملیات</span><h3>گزارش رخدادهای مدیریتی</h3><p>آخرین ۲۰۰ رخداد ثبت‌شده در عملیات سفارش، محصول، مقصد، خرید، تأمین‌کننده، رسانه، محتوا و مالی. مشاهده فقط برای مدیران مجاز است.</p></div><button className="admin-secondary" type="button" onClick={()=>void load(true)} disabled={loading||busy}>به‌روزرسانی</button></div>
   <div className="admin-audit-filters">
    <label className="admin-field"><span>جست‌وجو</span><input type="search" value={auditSearch} onChange={event=>setAuditSearch(event.target.value)} placeholder="شناسه، نوع رخداد، موجودیت یا شناسه کاربر…"/></label>
    <label className="admin-field"><span>عملیات</span><select value={auditAction} onChange={event=>setAuditAction(event.target.value)}><option value="all">همه عملیات</option><option value="insert">ایجاد</option><option value="update">ویرایش</option><option value="delete">حذف</option></select></label>
    <label className="admin-field"><span>بخش</span><select value={auditEntity} onChange={event=>setAuditEntity(event.target.value)}><option value="all">همه بخش‌ها</option>{auditEntityOptions.map(entity=><option key={entity} value={entity}>{entity}</option>)}</select></label>
    <label className="admin-field"><span>از تاریخ</span><input type="date" value={auditFromDate} onChange={event=>setAuditFromDate(event.target.value)}/></label>
    <label className="admin-field"><span>تا تاریخ</span><input type="date" value={auditToDate} onChange={event=>setAuditToDate(event.target.value)}/></label>
    <span className="admin-audit-count">{filteredAuditLogs.length.toLocaleString("fa-IR")} از {auditLogs.length.toLocaleString("fa-IR")} رخداد</span>
   </div>
   <div className="admin-product-list">{filteredAuditLogs.length?filteredAuditLogs.slice(0,visibleRows).map(item=><article className="admin-audit-row" key={item.id}>
    <div><b>{({insert:"ایجاد",update:"ویرایش",delete:"حذف"} as Record<string,string>)[item.action]||item.action} · {item.entity_type}</b><small>شناسه رکورد: {item.entity_id||"ثبت نشده"} · کاربر: {item.actor_id?item.actor_id.slice(0,8)+"…":"عملیات سیستمی"}</small><small>{new Date(item.created_at).toLocaleString("fa-IR")}</small>{Object.keys(item.metadata||{}).length>0&&<small>جزئیات: {JSON.stringify(item.metadata)}</small>}</div>
   </article>):<p className="admin-save-note">{auditLogs.length?"با فیلترهای فعلی رخدادی پیدا نشد.":"هنوز رخداد مدیریتی در پایگاه داده ثبت نشده است؛ داده نمونه نمایش داده نمی‌شود."}</p>}</div>
  </section>}
  {tab==="reports"&&<section className="admin-insights">
   <div className="admin-insights-heading"><div><span className="eyebrow">تحلیل عملکرد</span><h3>گزارش‌های مدیریتی</h3><p>گزارش‌ها بر اساس حداکثر ۲۰۰ سفارش، ۳۰۰ تراکنش و ۳۰۰ هزینه اخیرِ بارگذاری‌شده محاسبه می‌شوند؛ حسابداری رسمی یا گزارش مالیاتی نیستند.</p></div></div>
   <div className="admin-metric-grid">
    <article className="admin-metric-card"><span>میانگین ارزش هر سفارش فعال</span><b>{money(activeOrders.length?orderValue/activeOrders.length:0)}</b><small>بدون سفارش‌های لغوشده</small></article>
    <article className="admin-metric-card"><span>دریافتی‌های ثبت‌شده</span><b>{money(incomingTotal)}</b><small>دفتر تراکنش‌های بارگذاری‌شده</small></article>
    <article className="admin-metric-card"><span>پرداختی‌های ثبت‌شده</span><b>{money(outgoingTotal)}</b><small>دفتر تراکنش‌های بارگذاری‌شده</small></article>
    <article className="admin-metric-card"><span>هزینه‌های ثبت‌شده</span><b>{money(expenseTotal)}</b><small>فهرست هزینه‌های بارگذاری‌شده</small></article>
   </div>
   <Suspense fallback={<AdminSectionFallback />}><AdminSalesProfitReport /></Suspense>
   <Suspense fallback={<AdminSectionFallback />}><AdminProductProfitability /></Suspense>
   <Suspense fallback={<AdminSectionFallback />}><AdminProductReplenishment /></Suspense>
   <section className="admin-inventory-cost-report">
     <div className="admin-insights-heading"><div><h4>بهای خرید و ارزش تقریبی موجودی انبار</h4><p>میانگین موزون از مقدار واقعی رسیدهای خرید و قیمت ثبت‌شده در سفارش‌ها محاسبه می‌شود.</p></div><span>{inventoryCostRows.length.toLocaleString("fa-IR")} کالا</span></div>
     {loadFailures.includes("گزارش بهای خرید و ارزش تقریبی انبار")?<p className="admin-save-note">دریافت گزارش بهای خرید ناموفق بود؛ برای جلوگیری از نمایش برآورد نادرست، دوباره بارگذاری کن.</p>:inventoryCostRows.length===0?<p className="admin-save-note">هنوز کالای واقعی برای محاسبه بهای خرید ثبت نشده است.</p>:<div className="admin-inventory-cost-list">{inventoryCostRows.slice(0,visibleRows).map(item=><article className="admin-inventory-cost-row" key={item.product_id}><div><b>{item.product_name}</b><small>{item.sku||"بدون SKU"} · موجودی فعلی: {item.stock_quantity.toLocaleString("fa-IR")} · تعداد خرید دریافت‌شده: {item.purchased_quantity.toLocaleString("fa-IR")}</small></div><div><span>میانگین موزون خرید</span><strong>{item.weighted_average_cost_toman===null?"فاقد سابقه خرید":money(item.weighted_average_cost_toman)}</strong></div><div><span>آخرین بهای خرید</span><strong>{item.last_purchase_cost_toman===null?"—":money(item.last_purchase_cost_toman)}</strong><small>{item.last_purchase_at?new Date(item.last_purchase_at).toLocaleDateString("fa-IR"):"بدون تاریخ رسید"}</small></div><div><span>ارزش تقریبی موجودی</span><strong>{item.estimated_stock_value_toman===null?"قابل محاسبه نیست":money(item.estimated_stock_value_toman)}</strong></div></article>)}</div>}
     <p className="admin-save-note">مهم: این برآورد بر اساس میانگین موزون قیمت خریدِ رسیدهای ثبت‌شده است؛ برای کالاهای دارای موجودی اولیه یا اصلاح دستی بدون بهای ثبت‌شده، ارزش نهایی کامل نیست و هنوز جایگزین حسابداری رسمی یا بهای تمام‌شده حسابرسی‌شده نیست.</p>
    </section>
 <div className="admin-insights-columns">
    <div className="admin-insights-panel"><h4>ترکیب وضعیت سفارش‌ها</h4><div className="admin-status-report">{Object.entries(statusLabels).map(([key,label])=>{const count=orders.filter(order=>order.status===key).length;const width=orders.length?Math.round(count/orders.length*100):0;return <div key={key}><span>{label}</span><div><i style={{width:width+"%"}}/></div><b>{count.toLocaleString("fa-IR")}</b></div>})}</div></div>
    <div className="admin-insights-panel"><h4>خلاصه جریان نقدی ثبت‌شده</h4><div className="admin-cash-summary"><p><span>ورودی‌ها</span><b>{money(incomingTotal)}</b></p><p><span>خروجی‌ها</span><b>{money(outgoingTotal)}</b></p><p><span>خالص تراکنش‌های بارگذاری‌شده</span><b>{money(incomingTotal-outgoingTotal)}</b></p><small>این جمع‌ها مانده حساب بانکی نیستند و فقط تراکنش‌های دریافت‌شده از فهرست اخیر را نشان می‌دهند.</small></div></div>
   </div>
  </section>}
  {tab==="customers"&&<>
   <form className="admin-product-form" onSubmit={saveCustomerForm}>
    <label className="admin-field"><span>نام مشتری *</span><input value={customer.full_name} onChange={e=>setCustomer(v=>({...v,full_name:e.target.value}))} minLength={2} maxLength={120} required/></label>
    <label className="admin-field"><span>شماره تماس</span><input type="tel" value={customer.phone} onChange={e=>setCustomer(v=>({...v,phone:e.target.value}))} maxLength={30}/></label>
    <label className="admin-field"><span>ایمیل</span><input type="email" value={customer.email} onChange={e=>setCustomer(v=>({...v,email:e.target.value}))} maxLength={254}/></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت مشتری</span><textarea rows={3} value={customer.notes} onChange={e=>setCustomer(v=>({...v,notes:e.target.value}))} maxLength={2000}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy}>{busy?"در حال ذخیره…":customerId?"ذخیره ویرایش مشتری":"ثبت مشتری"}</button><button className="admin-secondary" type="button" onClick={()=>{setCustomer(emptyCustomer);setCustomerId(null);}}>پاک‌کردن فرم</button></div>
   </form>
   <div className="admin-product-list">{customers.length===0?<p className="admin-save-note">هنوز مشتری‌ای ثبت نشده است. با ثبت‌نام مشتری یا اولین سفارش، اطلاعات او به‌صورت خودکار وارد CRM می‌شود.</p>:customers.slice(0,visibleRows).map(item=><article className="admin-product-row" key={item.id}><div><b>{item.full_name}</b><small>{item.phone||"بدون شماره"} · {item.email||"بدون ایمیل"} · {item.profile_id?"متصل به حساب کاربری":"ثبت دستی"}</small><small>{item.notes||"بدون یادداشت"} · {new Date(item.created_at).toLocaleDateString("fa-IR")}</small></div><button className="admin-secondary" type="button" onClick={()=>editCustomer(item)}>ویرایش</button></article>)}</div>
  </>}
  {tab==="suppliers"&&<>
   <form className="admin-product-form" onSubmit={saveSupplierForm}>
    <label className="admin-field"><span>نام تأمین‌کننده *</span><input value={supplier.name} onChange={e=>setSupplier(v=>({...v,name:e.target.value}))} required/></label>
    <label className="admin-field"><span>شماره تماس</span><input value={supplier.phone} onChange={e=>setSupplier(v=>({...v,phone:e.target.value}))}/></label>
    <label className="admin-field"><span>ایمیل</span><input type="email" value={supplier.email} onChange={e=>setSupplier(v=>({...v,email:e.target.value}))}/></label>
    <label className="admin-field"><span>وب‌سایت</span><input type="url" placeholder="https://" value={supplier.website} onChange={e=>setSupplier(v=>({...v,website:e.target.value}))}/></label>
    <label className="admin-field admin-product-image-field"><span>نشانی</span><input value={supplier.address} onChange={e=>setSupplier(v=>({...v,address:e.target.value}))}/></label>
    <label className="admin-field"><span>نوع تأمین‌کننده</span><select value={supplier.supplier_type} onChange={e=>setSupplier(v=>({...v,supplier_type:e.target.value as Supplier["supplier_type"]}))}><option value="manufacturer">تولیدکننده</option><option value="importer">واردکننده</option><option value="distributor">توزیع‌کننده</option><option value="wholesaler">عمده‌فروش</option><option value="retailer">خرده‌فروش</option><option value="unknown">نامشخص</option></select></label>
    <label className="admin-field"><span>منبع قابل پیگیری *</span><input type="url" placeholder="https://" value={supplier.source_url} onChange={e=>setSupplier(v=>({...v,source_url:e.target.value}))}/></label>
    <label className="admin-field"><span>وضعیت تأیید راه تماس</span><select value={supplier.contact_verification_status} onChange={e=>setSupplier(v=>({...v,contact_verification_status:e.target.value as Supplier["contact_verification_status"]}))}><option value="unverified">تأییدنشده</option><option value="needs_review">نیازمند بازبینی</option><option value="verified">تماس مستقیماً تأیید شده</option></select></label>
    <label className="admin-field"><span>وضعیت اعتبارسنجی تأمین‌کننده</span><select value={supplier.verification_status} onChange={e=>setSupplier(v=>({...v,verification_status:e.target.value as Supplier["verification_status"]}))}><option value="unverified">تأییدنشده</option><option value="contacted">تماس گرفته شده</option><option value="verified">تأیید نهایی</option><option value="rejected">ردشده</option></select></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت</span><textarea rows={2} value={supplier.notes} onChange={e=>setSupplier(v=>({...v,notes:e.target.value}))}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" disabled={busy} type="submit">{busy?"در حال ذخیره…":supplierId?"ذخیره ویرایش":"ثبت تأمین‌کننده"}</button><button className="admin-secondary" type="button" onClick={()=>{setSupplier(emptySupplier);setSupplierId(null);}}>پاک‌کردن فرم</button></div>
   </form>
   <div className="admin-product-list">{suppliers.slice(0,visibleRows).map(s=><article className="admin-product-row" key={s.id}><div><b>{s.name}</b><small>{s.phone||"بدون تلفن"} · {s.supplier_type==="manufacturer"?"تولیدکننده":s.supplier_type==="importer"?"واردکننده":s.supplier_type==="distributor"?"توزیع‌کننده":s.supplier_type==="wholesaler"?"عمده‌فروش":s.supplier_type==="retailer"?"خرده‌فروش":"نوع نامشخص"} · {s.contact_verification_status==="verified"?"راه تماس تأییدشده":"راه تماس تأییدنشده"} · {s.verification_status==="verified"?"تأیید نهایی":s.verification_status==="contacted"?"تماس گرفته شده":s.verification_status==="rejected"?"ردشده":"تأییدنشده"}</small></div><button className="admin-secondary" type="button" onClick={()=>{setSupplierId(s.id);setSupplier({name:s.name,phone:s.phone||"",email:s.email||"",website:s.website||"",address:s.address||"",supplier_type:s.supplier_type||"unknown",source_url:s.source_url||"",contact_verification_status:s.contact_verification_status||"unverified",verification_status:s.verification_status,notes:s.notes||""});}}>ویرایش</button></article>)}</div>
  </>}
  {tab==="pages"&&<>
   <form className="admin-product-form" onSubmit={savePageForm}>
    <label className="admin-field"><span>عنوان صفحه *</span><input value={page.title} onChange={e=>setPage(v=>({...v,title:e.target.value,slug:pageId?v.slug:slug(e.target.value)}))} required/></label>
    <label className="admin-field"><span>نشانی کوتاه (Slug)</span><input value={page.slug} onChange={e=>setPage(v=>({...v,slug:e.target.value}))} placeholder="about-ko jachee"/></label>
    <label className="admin-field admin-product-image-field"><span>خلاصه</span><textarea rows={2} value={page.summary} onChange={e=>setPage(v=>({...v,summary:e.target.value}))}/></label>
    <div className="page-builder">
     <h4>صفحه‌ساز بلوکی</h4><p className="admin-save-note">بلوک‌ها را اضافه کن، نوع و ترتیبشان را تغییر بده و تصویر یا دکمه را به نشانی معتبر وصل کن.</p>
     {pageBlocks.map((block,index)=><article className="page-block-editor" key={index}>
      <div className="page-block-head"><b>بلوک {index+1} · {pageBlockLabels[block.type]}</b><div><button className="admin-secondary" type="button" disabled={index===0} onClick={()=>setPageBlocks(v=>{const n=[...v];[n[index-1],n[index]]=[n[index],n[index-1]];return n;})}>↑</button><button className="admin-secondary" type="button" disabled={index===pageBlocks.length-1} onClick={()=>setPageBlocks(v=>{const n=[...v];[n[index+1],n[index]]=[n[index],n[index+1]];return n;})}>↓</button><button className="admin-secondary" type="button" aria-label="تکثیر بلوک" onClick={()=>setPageBlocks(v=>[...v.slice(0,index+1),{...v[index]},...v.slice(index+1)])}>کپی</button><button className="admin-secondary danger" type="button" onClick={()=>setPageBlocks(v=>v.filter((_,i)=>i!==index))}>حذف</button></div></div>
      <label className="admin-field"><span>نوع بلوک</span><select value={block.type} onChange={e=>setPageBlocks(v=>v.map((item,i)=>i===index?{...item,type:e.target.value as PageBlockType}:item))}><option value="heading">عنوان بخش</option><option value="paragraph">پاراگراف</option><option value="quote">نقل‌قول</option><option value="image">تصویر</option><option value="button">دکمه پیونددار</option><option value="list">فهرست موارد</option></select></label>
      <label className="admin-field"><span>{block.type==="button"?"متن دکمه":block.type==="image"?"زیرنویس تصویر (اختیاری)":block.type==="list"?"هر مورد را در یک خط بنویس":block.type==="heading"?"عنوان":block.type==="quote"?"متن نقل‌قول":"متن بلوک"}</span><textarea rows={block.type==="paragraph"||block.type==="list"?4:2} value={block.text} onChange={e=>setPageBlocks(v=>v.map((item,i)=>i===index?{...item,text:e.target.value}:item))}/></label>
      {(block.type==="image"||block.type==="button")&&<label className="admin-field"><span>نشانی پیوند / تصویر</span><input type="url" value={block.url} onChange={e=>setPageBlocks(v=>v.map((item,i)=>i===index?{...item,url:e.target.value}:item))} placeholder="https://..."/></label>}
      {block.type==="image"&&<label className="admin-field"><span>متن جایگزین تصویر (Alt)</span><input value={block.alt} onChange={e=>setPageBlocks(v=>v.map((item,i)=>i===index?{...item,alt:e.target.value}:item))} maxLength={200}/></label>}
      {block.type==="image"&&block.url&&safeContentUrl(block.url)&&<img className="admin-image-preview" src={block.url} alt={block.alt||"پیش‌نمایش تصویر"}/>}
      <div className="page-block-live-preview"><small>پیش‌نمایش بلوک</small>{block.type==="heading"?<h3>{block.text||"عنوان بخش"}</h3>:block.type==="quote"?<blockquote>{block.text||"متن نقل‌قول"}</blockquote>:block.type==="image"?<div>{block.url&&safeContentUrl(block.url)?<img src={block.url} alt={block.alt||""}/>:<span>تصویر انتخاب نشده است</span>}{block.text&&<small>{block.text}</small>}</div>:block.type==="button"?<a href={safeContentUrl(block.url)?block.url:"#"} target="_blank" rel="noopener noreferrer">{block.text||"متن دکمه"}</a>:block.type==="list"?<ul>{block.text.split("\n").filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul>:<p>{block.text||"متن پاراگراف"}</p>}</div>
     </article>)}
     <div className="admin-product-form-actions"><select value={newBlockType} onChange={e=>setNewBlockType(e.target.value as PageBlockType)}><option value="heading">عنوان بخش</option><option value="paragraph">پاراگراف</option><option value="quote">نقل‌قول</option><option value="image">تصویر</option><option value="button">دکمه پیونددار</option><option value="list">فهرست موارد</option></select><button className="admin-secondary" type="button" onClick={()=>setPageBlocks(v=>[...v,{...emptyPageBlock,type:newBlockType}])}>افزودن بلوک +</button></div>
    </div>
    <label className="admin-field"><span>عنوان SEO</span><input value={page.seo_title} onChange={e=>setPage(v=>({...v,seo_title:e.target.value}))}/></label>
    <label className="admin-field"><span>توضیحات SEO</span><textarea rows={2} value={page.seo_description} onChange={e=>setPage(v=>({...v,seo_description:e.target.value}))}/></label>
    <label className="admin-field"><span>وضعیت</span><select value={page.status} onChange={e=>setPage(v=>({...v,status:e.target.value as Page["status"]}))}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option><option value="archived">بایگانی</option></select></label>
    <div className="admin-product-form-actions"><button className="admin-action" disabled={busy} type="submit">{busy?"در حال ذخیره…":pageId?"ذخیره ویرایش صفحه":"ایجاد صفحه"}</button><button className="admin-secondary" type="button" onClick={()=>{setPage(emptyPage);setPageId(null);}}>پاک‌کردن فرم</button></div>
   </form>
   <div className="admin-product-list">{pages.slice(0,visibleRows).map(p=><article className="admin-product-row" key={p.id}><div><b>{p.title}</b><small>/{p.slug} · {p.status} · {new Date(p.updated_at).toLocaleDateString("fa-IR")}</small></div><button className="admin-secondary" type="button" onClick={()=>editPage(p)}>ویرایش</button>{p.status==="published"&&<a className="admin-secondary" href={window.location.origin+window.location.pathname+"?page="+encodeURIComponent(p.slug)} target="_blank" rel="noopener noreferrer">مشاهده عمومی</a>}<button className="admin-secondary" type="button" onClick={()=>{editPage(p);setPage(v=>({...v,status:"archived"}));}}>بایگانی</button></article>)}</div>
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
   <div className="admin-product-list">{financialAccounts.slice(0,visibleRows).map(a=>{const balance=a.opening_balance+financialTransactions.filter(t=>t.account_id===a.id).reduce((sum,t)=>sum+(t.direction==="in"?t.amount_toman:-t.amount_toman),0);return <article className="admin-product-row" key={a.id}><div><b>{a.name}</b><small>{a.account_type==="cash"?"صندوق نقدی":a.account_type==="bank"?"حساب بانکی":a.account_type==="wallet"?"کیف پول":"سایر"} · {a.is_active?"فعال":"غیرفعال"}</small></div><strong>{new Intl.NumberFormat("fa-IR").format(balance)} تومان</strong></article>;})}</div>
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
   <div className="admin-product-list">{financialTransactions.length===0?<p className="admin-save-note">هنوز تراکنش مالی ثبت نشده است.</p>:financialTransactions.slice(0,visibleRows).map(t=><article className="admin-product-row" key={t.id}><div><b>{t.direction==="in"?"دریافت":"پرداخت"} · {t.category==="supplier_payment"?"پرداخت تأمین‌کننده":t.category}</b><small>{t.financial_accounts?.name||financialAccounts.find(a=>a.id===t.account_id)?.name||"حساب"} · {t.description||"بدون شرح"} · {new Date(t.occurred_at).toLocaleString("fa-IR")}</small></div><strong>{t.direction==="in"?"+":"−"}{new Intl.NumberFormat("fa-IR").format(t.amount_toman)} تومان</strong></article>)}</div>
   <h4>اسناد هزینه</h4>
   <div className="admin-product-list">{expenses.length===0?<p className="admin-save-note">هنوز هزینه‌ای ثبت نشده است.</p>:expenses.slice(0,visibleRows).map(e=><article className="admin-product-row" key={e.id}><div><b>{e.title}</b><small>{e.category} · {new Date(e.expense_date).toLocaleDateString("fa-IR")} · {e.notes||"بدون یادداشت"}</small></div><strong>{new Intl.NumberFormat("fa-IR").format(e.amount_toman)} تومان</strong></article>)}</div>
  </>}
  {tab==="purchasing"&&<>
   <Suspense fallback={<AdminSectionFallback />}><AdminProcurementAlerts /></Suspense>
   <div className="admin-overview"><div className="admin-overview-card"><b>تأمین‌کنندگان ثبت‌شده</b><strong>{suppliers.length}</strong><small>قابل انتخاب در سفارش خرید</small></div><div className="admin-overview-card"><b>سفارش‌های باز خرید</b><strong>{purchaseOrders.filter(p=>p.status==="draft"||p.status==="sent"||p.status==="partially_received").length}</strong><small>نیازمند ارسال یا دریافت</small></div><div className="admin-overview-card"><b>کالاهای قابل خرید</b><strong>{inventoryProducts.length}</strong><small>محصولات غیرنمونه و غیربایگانی</small></div><div className="admin-overview-card"><b>بدهی باز به تأمین‌کنندگان</b><strong>{loadFailures.includes("مانده بدهی تأمین‌کنندگان")?"نامشخص":money(supplierPurchaseBalances.reduce((sum,b)=>sum+b.outstanding_toman,0))}</strong><small>{loadFailures.includes("مانده بدهی تأمین‌کنندگان")?"خطای دریافت داده؛ عدد صفر نمایش داده نمی‌شود":"مانده واقعی سفارش‌های غیرلغوشده"}</small></div></div>
   <form className="admin-product-form" onSubmit={savePurchaseForm}>
    <label className="admin-field"><span>تأمین‌کننده *</span><select value={purchaseDraft.supplier_id} onChange={e=>setPurchaseDraft(v=>({...v,supplier_id:e.target.value}))} required><option value="">انتخاب تأمین‌کننده</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="admin-field"><span>تاریخ مورد انتظار</span><input type="date" value={purchaseDraft.expected_at} onChange={e=>setPurchaseDraft(v=>({...v,expected_at:e.target.value}))}/></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت سفارش خرید</span><textarea rows={2} value={purchaseDraft.notes} onChange={e=>setPurchaseDraft(v=>({...v,notes:e.target.value}))}/></label>
    <h4>اقلام سفارش</h4>
    {purchaseLines.map((line,index)=><div className="admin-product-row purchase-line" key={index}>
      <label className="admin-field"><span>کالا</span><select value={line.product_id} onChange={e=>setPurchaseLines(v=>v.map((item,i)=>i===index?{...item,product_id:e.target.value}:item))} required><option value="">انتخاب کالا</option>{inventoryProducts.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?" · "+p.sku:""}</option>)}</select></label>
      <label className="admin-field"><span>تعداد</span><input type="number" min={1} max={10000} step={1} value={line.quantity} onChange={e=>setPurchaseLines(v=>v.map((item,i)=>i===index?{...item,quantity:e.target.value}:item))} required/></label>
      <label className="admin-field"><span>بهای واحد (تومان)</span><input type="number" min={0} step={1} value={line.unit_cost_toman} onChange={e=>setPurchaseLines(v=>v.map((item,i)=>i===index?{...item,unit_cost_toman:e.target.value}:item))} required/></label>
      <button className="admin-secondary" type="button" disabled={purchaseLines.length===1} onClick={()=>setPurchaseLines(v=>v.filter((_,i)=>i!==index))}>حذف ردیف</button>
    </div>)}
    <div className="admin-product-form-actions"><button className="admin-secondary" type="button" disabled={!inventoryProducts.length||purchaseLines.length>=50} onClick={()=>setPurchaseLines(v=>[...v,{...emptyPurchaseLine,product_id:inventoryProducts[0]?.id??""}])}>افزودن ردیف کالا +</button><button className="admin-action" type="submit" disabled={busy||!suppliers.length||!inventoryProducts.length}>ایجاد سفارش خرید</button></div>
   </form>
   <p className="admin-save-note">ایجاد سفارش خرید به‌تنهایی موجودی را تغییر نمی‌دهد. با «ثبت رسید باقی‌مانده»، گردش انبار به‌صورت سروری ثبت و موجودی کالا افزایش می‌یابد. پرداخت به تأمین‌کننده از همین‌جا ثبت می‌شود و به‌صورت خودکار به دفتر مالی و مانده بدهی همان سفارش متصل خواهد شد.</p>
   <div className="admin-product-list">{purchaseOrders.length===0?<p className="admin-save-note">هنوز سفارش خریدی ثبت نشده است.</p>:purchaseOrders.slice(0,visibleRows).map(order=><article className="admin-product-row purchase-order-row" key={order.id}><div><b>سفارش خرید {order.id.slice(0,8).toUpperCase()} · {order.suppliers?.name||suppliers.find(s=>s.id===order.supplier_id)?.name||"تأمین‌کننده"}</b><small>{order.status==="draft"?"پیش‌نویس":order.status==="sent"?"ارسال‌شده":order.status==="partially_received"?"دریافت جزئی":order.status==="received"?"دریافت کامل":"لغوشده"} · {order.expected_at?"موعد "+new Date(order.expected_at).toLocaleDateString("fa-IR"):"بدون موعد"} · {new Intl.NumberFormat("fa-IR").format(order.total_toman)} تومان</small><div className="purchase-order-lines">{order.purchase_order_items.map(item=>{const remaining=item.quantity_ordered-item.quantity_received;return <div className="purchase-order-line" key={item.id}><span>{item.products?.name||inventoryProducts.find(p=>p.id===item.product_id)?.name||"کالا"} <small>{item.quantity_received.toLocaleString("fa-IR")} از {item.quantity_ordered.toLocaleString("fa-IR")} دریافت · مانده {remaining.toLocaleString("fa-IR")}</small></span>{remaining>0&&order.status!=="cancelled"&&<label>دریافت این مرحله<input aria-label={"تعداد دریافتی "+(item.products?.name||"کالا")} type="number" min={0} max={remaining} step={1} value={purchaseReceiptDrafts[item.id]??"0"} onChange={e=>setPurchaseReceiptDrafts(v=>({...v,[item.id]:e.target.value}))}/></label>}</div>;})}</div><Suspense fallback={<AdminSectionFallback />}><AdminPurchaseOrderTimeline orderId={order.id}/></Suspense></div>{order.status==="draft"&&<button className="admin-secondary" type="button" disabled={busy} onClick={async()=>{if(!window.confirm("ارسال سفارش به تأمین‌کننده ثبت شود؟"))return;setBusy(true);setNotice("");try{await markPurchaseOrderSent(order.id);setNotice("ارسال سفارش ثبت شد و در تاریخچه ذخیره گردید.");await load(true);}catch(e){setNotice("ثبت ارسال ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>ثبت ارسال به تأمین‌کننده</button>}{order.status!=="received"&&order.status!=="cancelled"&&<button className="admin-secondary" type="button" disabled={busy||!order.purchase_order_items.some(item=>item.quantity_received<item.quantity_ordered)} onClick={()=>void receivePurchaseSelection(order)}>ثبت رسید مقدار واردشده</button>}{order.status!=="cancelled"&&(()=>{const balance=supplierPurchaseBalances.find(item=>item.purchase_order_id===order.id);if(!balance)return <div className="purchase-order-payment"><small>{loadFailures.includes("مانده بدهی تأمین‌کنندگان")?"دریافت مانده بدهی ناموفق بود؛ برای جلوگیری از نمایش مبلغ نادرست، پرداخت این سفارش موقتاً غیرفعال است.":"در حال دریافت مانده بدهی سفارش…"}</small></div>;const draft=supplierPaymentDrafts[order.id]??{account_id:financialAccounts.find(a=>a.is_active)?.id??"",amount_toman:"",description:""};return <div className="purchase-order-payment"><div><b>حساب تأمین‌کننده</b><small>مبلغ سفارش: {money(balance.total_toman)} · پرداخت‌شده: {money(balance.paid_toman)} · مانده: {money(balance.outstanding_toman)}</small></div>{balance.outstanding_toman>0&&<div className="purchase-order-payment-fields"><label>حساب پرداخت‌کننده<select value={draft.account_id} onChange={e=>setSupplierPaymentDrafts(v=>({...v,[order.id]:{...draft,account_id:e.target.value}}))}><option value="">انتخاب حساب فعال</option>{financialAccounts.filter(a=>a.is_active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>مبلغ پرداخت (تومان)<input type="number" min={1} max={balance.outstanding_toman} step={1} value={draft.amount_toman} onChange={e=>setSupplierPaymentDrafts(v=>({...v,[order.id]:{...draft,amount_toman:e.target.value}}))}/></label><label className="purchase-payment-description">شرح پرداخت (اختیاری)<input value={draft.description} maxLength={500} onChange={e=>setSupplierPaymentDrafts(v=>({...v,[order.id]:{...draft,description:e.target.value}}))}/></label><button className="admin-secondary" type="button" disabled={busy||!draft.account_id||!financialAccounts.some(a=>a.id===draft.account_id&&a.is_active)} onClick={()=>void saveSupplierPayment(order,balance)}>ثبت پرداخت و کاهش بدهی</button></div>}{balance.outstanding_toman===0&&<strong className="purchase-order-paid">تسویه کامل</strong>}</div>;})()}</article>)}</div>
   <Suspense fallback={<AdminSectionFallback />}><AdminProcurementWorkbench onChanged={()=>void load()}/></Suspense>
  </>}
  {tab==="inventory"&&<>
   <div className="admin-overview"><div className="admin-overview-card"><b>کالاهای دارای موجودی</b><strong>{inventoryProducts.length}</strong><small>محصولات غیرنمونه و غیربایگانی</small></div><div className="admin-overview-card"><b>نیازمند سفارش مجدد</b><strong>{reorderRows.length}</strong><small>بر اساس آستانه تعریف‌شده هر کالا</small></div></div>
   <form className="admin-product-form" onSubmit={async e=>{e.preventDefault();if(busy||!inventoryForm.product_id)return;const qty=Math.round(Number(inventoryForm.quantity));if(!Number.isSafeInteger(qty)||qty<=0){setNotice("تعداد باید عدد صحیح و بزرگ‌تر از صفر باشد.");return;}const negative=inventoryForm.movement_type==="sale"||inventoryForm.movement_type==="damage";const delta=inventoryForm.movement_type==="adjustment"?Number(inventoryForm.quantity):(negative?-qty:qty);if(!Number.isSafeInteger(delta)||delta===0){setNotice("مقدار اصلاح موجودی باید عدد صحیح و غیرصفر باشد.");return;}setBusy(true);setNotice("");try{await createInventoryMovement({product_id:inventoryForm.product_id,movement_type:inventoryForm.movement_type,quantity_delta:delta,note:inventoryForm.note});setInventoryForm(v=>({...v,quantity:"1",note:""}));setNotice("گردش موجودی ثبت شد؛ مانده کالا از دفتر گردش محاسبه و به‌روزرسانی شد.");await load(true);}catch(e){setNotice("ثبت گردش موجودی ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>
    <label className="admin-field admin-product-image-field"><span>کالا</span><select value={inventoryForm.product_id} onChange={e=>setInventoryForm(v=>({...v,product_id:e.target.value}))} required><option value="">انتخاب کالا</option>{inventoryProducts.map(p=><option key={p.id} value={p.id}>{p.name}{p.sku?" · "+p.sku:""} · موجودی {p.stock_quantity}</option>)}</select></label>
    <label className="admin-field"><span>نوع گردش</span><select value={inventoryForm.movement_type} onChange={e=>setInventoryForm(v=>({...v,movement_type:e.target.value as typeof v.movement_type}))}><option value="opening">موجودی اولیه (+)</option><option value="purchase_receipt">رسید خرید (+)</option><option value="return">مرجوعی (+)</option><option value="sale">خروج بابت فروش (−)</option><option value="damage">ضایعات (−)</option><option value="adjustment">اصلاح موجودی (با علامت + یا −)</option></select></label>
    <label className="admin-field"><span>{inventoryForm.movement_type==="adjustment"?"تغییر موجودی (مثلاً -2 یا 5)":"تعداد"}</span><input type="number" step="1" value={inventoryForm.quantity} onChange={e=>setInventoryForm(v=>({...v,quantity:e.target.value}))} required/></label>
    <label className="admin-field admin-product-image-field"><span>یادداشت / مرجع</span><input value={inventoryForm.note} onChange={e=>setInventoryForm(v=>({...v,note:e.target.value}))} placeholder="مثلاً رسید خرید یا شمارش انبار"/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy||!inventoryForm.product_id}>ثبت گردش موجودی</button></div>
   </form>
   <h4>کالاهای نیازمند سفارش مجدد</h4>
   <div className="admin-product-list">{reorderRows.length===0?<p className="admin-save-note">در حال حاضر کالایی زیر آستانه سفارش مجدد نیست؛ یا هنوز آستانه/موجودی تعریف نشده است.</p>:reorderRows.slice(0,visibleRows).map(p=><article className="admin-product-row" key={p.product_id}><div><b>{p.product_name}</b><small>موجودی: {p.stock_quantity} · آستانه: {p.reorder_threshold} · پیشنهاد سفارش: {p.suggested_reorder_quantity}</small></div></article>)}</div>
   <section className="admin-inventory-ledger">
    <div className="admin-inventory-ledger-head"><div><h4>دفتر گردش انبار</h4><p>آخرین ۲۰۰ گردش ثبت‌شده در دیتابیس؛ هر تغییر موجودی به‌صورت ثبت‌شده در دفتر گردش، با تاریخ و مرجع قابل پیگیری است.</p></div><span>{filteredInventoryMovements.length.toLocaleString("fa-IR")} از {inventoryMovements.length.toLocaleString("fa-IR")} گردش</span></div>
    <label className="admin-field"><span>جست‌وجو در گردش‌های انبار</span><input type="search" value={inventoryMovementSearch} onChange={e=>setInventoryMovementSearch(e.target.value)} placeholder="نام کالا، SKU، نوع گردش، یادداشت یا شناسه مرجع…"/></label>
    <div className="admin-inventory-ledger-list">{filteredInventoryMovements.length===0?(loadFailures.includes("دفتر گردش انبار")?<p className="admin-save-note">دریافت دفتر گردش انبار ناموفق بود؛ برای جلوگیری از نمایش وضعیت اشتباه، خالی بودن فهرست به‌عنوان نبود گردش تفسیر نمی‌شود. <button className="admin-secondary" type="button" onClick={()=>void load()} disabled={loading}>تلاش دوباره</button></p>:<p className="admin-save-note">{inventoryMovements.length===0?"هنوز گردش انباری در دفتر ثبت نشده است.":"گردشی با این عبارت پیدا نشد."}</p>):filteredInventoryMovements.slice(0,visibleRows).map(item=><article className="admin-inventory-movement" key={item.id}>
      <div className="admin-inventory-movement-main"><b>{item.products?.[0]?.name||"کالای حذف‌شده یا نامشخص"}</b><small>{item.products?.[0]?.sku||"بدون SKU"} · {movementLabels[item.movement_type]||item.movement_type}</small>{item.note&&<small>{item.note}</small>}</div>
      <strong className={item.quantity_delta>0?"is-increase":"is-decrease"}>{item.quantity_delta>0?"+":""}{item.quantity_delta.toLocaleString("fa-IR")}</strong>
      <div className="admin-inventory-movement-meta"><small>{new Date(item.created_at).toLocaleString("fa-IR")}</small>{item.reference_type&&<small>مرجع: {item.reference_type}{item.reference_id?" · "+item.reference_id.slice(0,8):""}</small>}</div>
    </article>)}</div>
    <p className="admin-save-note">نمایش محدود به ۲۰۰ گردش اخیر است. مجموع موجودی از ثبت‌های دفتر گردش در سمت پایگاه داده کنترل می‌شود.</p>
   </section>
   <div className="admin-product-list">{inventoryProducts.slice(0,visibleRows).map(p=><article className="admin-product-row" key={p.id}><div><b>{p.name}</b><small>{p.sku||"بدون SKU"} · موجودی فعلی: {p.stock_quantity} · آستانه: {p.low_stock_threshold}</small></div></article>)}</div>
  </>}
  {tab==="orders"&&<div className="admin-product-list">{orders.length===0?<p className="admin-save-note">هنوز سفارشی در دیتابیس ثبت نشده است. سفارش‌های آزمایشی ساخته نمی‌شوند.</p>:orders.slice(0,visibleRows).map(order=>{const address=order.shipping_address||{};return <article className="admin-product-row" key={order.id}><div><b>سفارش #{new Intl.NumberFormat("fa-IR").format(order.order_number)}</b><small>{new Date(order.created_at).toLocaleString("fa-IR")} · {new Intl.NumberFormat("fa-IR").format(order.total_toman)} تومان · {order.payment_status==="paid"?"پرداخت‌شده":order.payment_status==="unpaid"?"پرداخت‌نشده":order.payment_status}</small><small>{String(address.recipient_name||"") } · {String(address.phone||"")} · {String(address.address||"")}</small><small>{order.order_items.map(item=>item.product_name_snapshot+" × "+item.quantity).join("، ")}</small><small>هزینه ارسال نهایی: {new Intl.NumberFormat("fa-IR").format(order.shipping_toman)} تومان · جمع کالاها: {new Intl.NumberFormat("fa-IR").format(order.subtotal_toman)} تومان</small>{Number(order.discount_toman||0)>0&&<small>کد تخفیف {order.coupon_code||""} · تخفیف: {money(Number(order.discount_toman))}</small>}{["pending","confirmed","processing"].includes(order.status)&&<div className="admin-inline-actions"><label>هزینه ارسال این سفارش (تومان)<input type="number" min="0" step="1000" value={orderShippingDraft[order.id]??String(order.shipping_toman)} onChange={e=>setOrderShippingDraft(v=>({...v,[order.id]:e.target.value}))}/></label><button className="admin-secondary" type="button" disabled={busy} onClick={()=>void saveOrderShipping(order)}>ذخیره هزینه این سفارش</button></div>}{order.status==="delivered"&&order.payment_status!=="paid"&&<div className="admin-inline-actions"><select aria-label="حساب دریافت وجه" value={paymentAccountId} onChange={e=>setPaymentAccountId(e.target.value)}><option value="">انتخاب حساب مالی</option>{financialAccounts.filter(a=>a.is_active).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><button className="admin-secondary" type="button" disabled={busy||!paymentAccountId} onClick={async()=>{if(!window.confirm("دریافت وجه این سفارش تأیید و در دفتر مالی ثبت شود؟"))return;setBusy(true);setNotice("");try{await recordOrderPayment(order.id,paymentAccountId);setNotice("دریافت وجه ثبت شد و تراکنش درآمدی به دفتر مالی اضافه شد.");await load(true);}catch(e){setNotice("ثبت دریافت وجه ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>ثبت دریافت وجه</button></div>}</div><select aria-label="وضعیت سفارش" value={orderStatus[order.id]||order.status} onChange={e=>setOrderStatus(v=>({...v,[order.id]:e.target.value}))}><option value={order.status}>{statusLabels[order.status]||order.status}</option>{(allowedNextStatuses[order.status]||[]).map(status=><option key={status} value={status}>{statusLabels[status]}</option>)}</select><button className="admin-secondary" type="button" disabled={busy||!((allowedNextStatuses[order.status]||[]).includes(orderStatus[order.id]||""))} onClick={async()=>{setBusy(true);setNotice("");try{await updateOrderStatus(order.id,orderStatus[order.id] as "confirmed"|"processing"|"shipped"|"delivered");setNotice("وضعیت سفارش به‌روزرسانی شد.");await load(true);}catch(e){setNotice("تغییر وضعیت سفارش ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>ذخیره وضعیت</button><button className="admin-secondary" type="button" onClick={()=>void toggleOrderHistory(order.id)}>{expandedOrderHistory.includes(order.id)?"بستن تاریخچه":"تاریخچه وضعیت"}</button>{expandedOrderHistory.includes(order.id)&&<div className="admin-order-history" aria-live="polite">{(orderHistory[order.id]||[]).length?(orderHistory[order.id]||[]).map(entry=><div key={entry.id}><b>{entry.from_status?((statusLabels[entry.from_status]||entry.from_status)+" ← "):"ثبت اولیه سفارش · "}{statusLabels[entry.to_status]||entry.to_status}</b><small>{new Date(entry.changed_at).toLocaleString("fa-IR")}</small></div>):<small>هنوز رویدادی ثبت نشده است.</small>}</div>}{order.status==="pending"&&<button className="admin-secondary" type="button" disabled={busy} onClick={async()=>{if(!window.confirm("سفارش لغو شود و موجودی کالاها به انبار بازگردد؟"))return;setBusy(true);setNotice("");try{await cancelPendingOrder(order.id);setNotice("سفارش لغو شد و موجودی کالاها بازگردانده شد.");await load(true);}catch(e){setNotice("لغو سفارش ناموفق بود: "+errorText(e));}finally{setBusy(false);}}}>لغو سفارش و بازگشت موجودی</button>}</article>})}</div>}
  {tab==="media"&&<>
   <div className="admin-media-library-toolbar">
    <label className="admin-field"><span>جست‌وجو در کتابخانه رسانه</span><input type="search" value={mediaSearch} onChange={e=>setMediaSearch(e.target.value)} placeholder="نام فایل، متن جایگزین یا شرح تصویر…"/></label>
    <span>{filteredMedia.length.toLocaleString("fa-IR")} از {media.length.toLocaleString("fa-IR")} تصویر</span>
   </div>
   <form className="admin-product-form" onSubmit={upload}>
    <label className="admin-field admin-product-image-field"><span>انتخاب تصویر (حداکثر ۸ مگابایت)</span><input id="kojachee-media-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setFile(e.target.files?.[0]||null)} required/></label>
    <label className="admin-field"><span>متن جایگزین تصویر</span><input value={alt} onChange={e=>setAlt(e.target.value)} placeholder="توضیح کوتاه برای دسترس‌پذیری"/></label>
    <label className="admin-field admin-product-image-field"><span>شرح تصویر</span><textarea rows={2} value={caption} onChange={e=>setCaption(e.target.value)}/></label>
    <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={!file||busy}>{busy?"در حال بارگذاری…":"بارگذاری در کتابخانه رسانه"}</button></div>
   </form>
   <div className="admin-product-list">{filteredMedia.slice(0,visibleRows).map(m=><article className="admin-media-card" key={m.id}>{m.public_url&&<a href={m.public_url} target="_blank" rel="noreferrer" aria-label={"نمایش تصویر "+m.file_name}><img src={m.public_url} alt={m.alt_text||""} loading="lazy"/></a>}<div className="admin-media-card-info"><b>{m.file_name}</b><small>{m.alt_text||"بدون متن جایگزین"} · {m.size_bytes?Math.round(m.size_bytes/1024)+" KB":"اندازه نامشخص"}</small>{m.caption&&<p>{m.caption}</p>}<div className="admin-media-card-actions"><button className="admin-secondary" type="button" disabled={!m.public_url} onClick={()=>{if(m.public_url)void navigator.clipboard.writeText(m.public_url);setNotice("نشانی تصویر کپی شد.");}}>کپی نشانی تصویر</button><button className="admin-secondary" type="button" onClick={()=>editMedia(m)}>ویرایش مشخصات</button></div>{editingMediaId===m.id&&<form className="admin-media-edit-form" onSubmit={saveMediaMetadata}><label className="admin-field"><span>متن جایگزین</span><input value={mediaAltDraft} maxLength={300} onChange={e=>setMediaAltDraft(e.target.value)}/></label><label className="admin-field"><span>شرح تصویر</span><textarea rows={3} maxLength={1000} value={mediaCaptionDraft} onChange={e=>setMediaCaptionDraft(e.target.value)}/></label><div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={busy}>{busy?"در حال ذخیره…":"ذخیره مشخصات"}</button><button className="admin-secondary" type="button" disabled={busy} onClick={()=>setEditingMediaId(null)}>انصراف</button></div></form>}</div></article>)}{filteredMedia.length===0&&<p className="admin-save-note">{media.length?"تصویری با این عبارت پیدا نشد.":"هنوز تصویری در کتابخانه بارگذاری نشده است."}</p>}</div>
  </>}

  {tab==="settings"&&<>
   <div className="admin-overview"><div className="admin-overview-card"><b>ذخیره تنظیمات</b><strong>پایگاه داده مرکزی</strong><small>تغییرات پس از ذخیره برای همه بازدیدکنندگان اعمال می‌شود</small></div><div className="admin-overview-card"><b>وضعیت ویرایش</b><strong aria-live="polite">{settingsDirty?"تغییر ذخیره‌نشده":"همگام با تنظیمات ذخیره‌شده"}</strong><small>{settingsDirty?"پیش‌نمایش زیر فقط تغییرات فعلی را نشان می‌دهد؛ برای انتشار ذخیره کن.":"تنظیمات فعلی با نسخه مرکزی یکسان است."}</small></div><div className="admin-overview-card"><b>حالت نگهداری</b><strong>{settingsDraft.maintenanceMode?"فعال":"غیرفعال"}</strong><small>صفحه عمومی در حالت نگهداری بسته می‌شود؛ پنل مدیریت برای مدیر واردشده باز می‌ماند</small></div></div>
   <section className="admin-live-preview" aria-label="پیش‌نمایش زنده ظاهر صفحه نخست">
    <div className="admin-live-preview-head"><div><b>پیش‌نمایش زنده ظاهر کجاچی</b><small>با تغییر لوگو، رنگ‌ها، تصویر و متن‌ها، این نمونه فوراً به‌روزرسانی می‌شود؛ هنوز چیزی منتشر نشده است.</small></div><span>پیش‌نمایش</span></div>
    <div className="admin-live-preview-nav" style={{backgroundColor:settingsDraft.primaryColor}}>
     <div className="admin-live-preview-brand">{settingsDraft.logoUrl&&safeContentUrl(settingsDraft.logoUrl)?<img src={settingsDraft.logoUrl} alt="لوگوی پیش‌نمایش"/>:<span className="admin-live-preview-monogram">{settingsDraft.brandName.trim().slice(0,1)||"ک"}</span>}<div><b>{settingsDraft.brandName||"نام برند"}</b><small>{settingsDraft.tagline||"شعار برند"}</small></div></div>
     <span>خانه　 گردشگری　 نقشه　 فروشگاه</span>
    </div>
    <div className="admin-live-preview-hero" style={{color:getAccessibleTextColor(settingsDraft.heroTextColor||"#fffaf1",safeContentUrl(settingsDraft.heroBackgroundImageUrl||"")?"#10291d":settingsDraft.heroTone||settingsDraft.primaryColor||"#173b2c"),backgroundColor:settingsDraft.heroTone||settingsDraft.primaryColor,backgroundImage:safeContentUrl(settingsDraft.heroBackgroundImageUrl||"")?'linear-gradient(115deg, rgba(8,28,20,.86), rgba(8,28,20,.52)), url("'+settingsDraft.heroBackgroundImageUrl+'")':undefined,backgroundSize:"cover",backgroundPosition:"center"}}>
     <div><small>{settingsDraft.heroEyebrow||"متن بالای عنوان"}</small><h3>{settingsDraft.heroTitle||"عنوان صفحه نخست"}</h3><p>{settingsDraft.heroDescription||"توضیح کوتاه صفحه نخست"}</p><span style={{backgroundColor:settingsDraft.accentColor}}>{settingsDraft.heroButton||"دکمه اصلی"}</span></div>
    </div>
    <div className="admin-live-preview-colors"><span><i style={{backgroundColor:settingsDraft.primaryColor}}/> رنگ اصلی <b>{settingsDraft.primaryColor}</b></span><span><i style={{backgroundColor:settingsDraft.accentColor}}/> رنگ مکمل <b>{settingsDraft.accentColor}</b></span><span><i style={{backgroundColor:settingsDraft.pageBackground}}/> پس‌زمینه <b>{settingsDraft.pageBackground}</b></span></div>
   </section>
   <div className="admin-form-grid">
    <label className="admin-field"><span>نام برند</span><input value={settingsDraft.brandName} onChange={e=>updateSetting("brandName",e.target.value)} maxLength={60}/></label>
    <label className="admin-field"><span>شعار برند</span><input value={settingsDraft.tagline} onChange={e=>updateSetting("tagline",e.target.value)} maxLength={120}/></label>
    <label className="admin-field admin-product-image-field"><span>نشانی لوگو (URL کتابخانه رسانه)</span><input type="url" value={settingsDraft.logoUrl} onChange={e=>updateSetting("logoUrl",e.target.value)} placeholder="https://..."/></label>
    <label className="admin-field admin-product-image-field"><span>انتخاب لوگو از کتابخانه رسانه</span><select value={settingsDraft.logoUrl} onChange={e=>updateSetting("logoUrl",e.target.value)}><option value="">بدون لوگو / استفاده از نشان متنی</option>{media.filter(item=>item.public_url).map(item=><option key={item.id} value={item.public_url!}>{item.file_name}</option>)}</select><small>ابتدا تصویر را در تب «کتابخانه رسانه» بارگذاری کن؛ سپس از این فهرست انتخابش کن.</small></label>
    {settingsDraft.logoUrl && <div className="admin-media-preview"><img src={settingsDraft.logoUrl} alt="پیش‌نمایش لوگوی انتخاب‌شده" style={{maxWidth:160,maxHeight:90,objectFit:"contain"}}/></div>}
    <label className="admin-field admin-product-image-field"><span>تصویر اصلی صفحه نخست</span><select value={settingsDraft.heroImageUrl} onChange={e=>updateSetting("heroImageUrl",e.target.value)}><option value="">تصویر پیش‌فرض</option>{media.filter(item=>item.public_url).map(item=><option key={item.id} value={item.public_url!}>{item.file_name}</option>)}</select></label>
    {settingsDraft.heroImageUrl&&<div className="admin-media-preview"><img src={settingsDraft.heroImageUrl} alt="پیش‌نمایش تصویر اصلی" style={{maxWidth:"100%",maxHeight:160,objectFit:"cover",borderRadius:12}}/></div>}
    <label className="admin-field admin-product-image-field"><span>تصویر بنر فروشگاه صفحه نخست</span><select value={settingsDraft.homeShopImageUrl} onChange={e=>updateSetting("homeShopImageUrl",e.target.value)}><option value="">تصویر پیش‌فرض</option>{media.filter(item=>item.public_url).map(item=><option key={item.id} value={item.public_url!}>{item.file_name}</option>)}</select></label>
    {settingsDraft.homeShopImageUrl&&<div className="admin-media-preview"><img src={settingsDraft.homeShopImageUrl} alt="پیش‌نمایش بنر فروشگاه" style={{maxWidth:"100%",maxHeight:160,objectFit:"cover",borderRadius:12}}/></div>}
    <label className="admin-field"><span>رنگ اصلی برند</span><input type="color" value={settingsDraft.primaryColor} onChange={e=>updateSetting("primaryColor",e.target.value)}/></label>
    <label className="admin-field"><span>رنگ مکمل</span><input type="color" value={settingsDraft.accentColor} onChange={e=>updateSetting("accentColor",e.target.value)}/></label>
    <label className="admin-field"><span>رنگ پس‌زمینه</span><input type="color" value={settingsDraft.pageBackground} onChange={e=>updateSetting("pageBackground",e.target.value)}/></label>
    <label className="admin-field"><span>متن بالای صفحه اصلی</span><input value={settingsDraft.heroEyebrow} onChange={e=>updateSetting("heroEyebrow",e.target.value)}/></label>
    <label className="admin-field"><span>رنگ متن بخش سبز صفحه اصلی</span><input type="color" value={settingsDraft.heroTextColor||"#fffaf1"} onChange={e=>updateSetting("heroTextColor",e.target.value)}/><small>برای خوانایی متن روی پس‌زمینه سبز، رنگ روشن پیشنهاد می‌شود.</small></label>
    <label className="admin-field"><span>رنگ پس‌زمینه بخش معرفی</span><input type="color" value={settingsDraft.heroTone||"#173b2c"} onChange={e=>updateSetting("heroTone",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>تصویر پس‌زمینه بخش سبز (URL)</span><input type="url" value={settingsDraft.heroBackgroundImageUrl||""} onChange={e=>updateSetting("heroBackgroundImageUrl",e.target.value)} placeholder="https://..."/></label>
    <label className="admin-field admin-product-image-field"><span>انتخاب تصویر پس‌زمینه از کتابخانه رسانه</span><select value={settingsDraft.heroBackgroundImageUrl||""} onChange={e=>updateSetting("heroBackgroundImageUrl",e.target.value)}><option value="">استفاده از پس‌زمینه رنگی</option>{media.filter(item=>item.public_url).map(item=><option key={item.id} value={item.public_url!}>{item.file_name}</option>)}</select></label>
    {settingsDraft.heroBackgroundImageUrl&&safeContentUrl(settingsDraft.heroBackgroundImageUrl||"")&&<div className="admin-product-image-field admin-media-preview"><img src={settingsDraft.heroBackgroundImageUrl} alt="پیش‌نمایش تصویر پس‌زمینه بخش معرفی" loading="lazy"/><button type="button" className="admin-button secondary" onClick={()=>updateSetting("heroBackgroundImageUrl","")}>حذف تصویر و بازگشت به رنگ</button></div>}
    <label className="admin-field"><span>متن دکمه صفحه اصلی</span><input value={settingsDraft.heroButton} onChange={e=>updateSetting("heroButton",e.target.value)}/></label>
    <label className="admin-field"><span>عملکرد دکمه صفحه اصلی</span><select value={settingsDraft.heroButtonTarget} onChange={e=>updateSetting("heroButtonTarget",e.target.value as SiteSettings["heroButtonTarget"])}><option value="tourism">رفتن به گردشگری</option><option value="map">رفتن به نقشه ایران</option><option value="store">رفتن به فروشگاه</option><option value="trips">رفتن به برنامه سفر</option></select></label>
    <h4 className="admin-product-image-field">ویرایش متن بخش‌های صفحه اصلی</h4>
    <label className="admin-field"><span>جای‌نگهدار جست‌وجوی مقصد</span><input value={settingsDraft.homeSearchPlaceholder} onChange={e=>updateSetting("homeSearchPlaceholder",e.target.value)}/></label>
    <label className="admin-field"><span>متن دکمه جست‌وجو</span><input value={settingsDraft.homeSearchButton} onChange={e=>updateSetting("homeSearchButton",e.target.value)}/></label>
    <label className="admin-field"><span>برچسب بخش مقصدها</span><input value={settingsDraft.homeDestinationsEyebrow} onChange={e=>updateSetting("homeDestinationsEyebrow",e.target.value)}/></label>
    <label className="admin-field"><span>عنوان بخش مقصدها</span><input value={settingsDraft.homeDestinationsTitle} onChange={e=>updateSetting("homeDestinationsTitle",e.target.value)}/></label>
    <label className="admin-field"><span>متن دکمه مقصدها</span><input value={settingsDraft.homeDestinationsButton} onChange={e=>updateSetting("homeDestinationsButton",e.target.value)}/></label>
    <label className="admin-field"><span>مقصد دکمه مقصدها</span><select value={settingsDraft.homeDestinationsButtonTarget} onChange={e=>updateSetting("homeDestinationsButtonTarget",e.target.value as SiteSettings["homeDestinationsButtonTarget"])}><option value="tourism">گردشگری</option><option value="map">نقشه ایران</option><option value="store">فروشگاه</option><option value="trips">سفر من</option></select></label>
    <label className="admin-field"><span>عنوان مزیت اول</span><input value={settingsDraft.homeFeature1Title} onChange={e=>updateSetting("homeFeature1Title",e.target.value)}/></label>
    <label className="admin-field"><span>توضیح مزیت اول</span><input value={settingsDraft.homeFeature1Description} onChange={e=>updateSetting("homeFeature1Description",e.target.value)}/></label>
    <label className="admin-field"><span>عنوان مزیت دوم</span><input value={settingsDraft.homeFeature2Title} onChange={e=>updateSetting("homeFeature2Title",e.target.value)}/></label>
    <label className="admin-field"><span>توضیح مزیت دوم</span><input value={settingsDraft.homeFeature2Description} onChange={e=>updateSetting("homeFeature2Description",e.target.value)}/></label>
    <label className="admin-field"><span>عنوان مزیت سوم</span><input value={settingsDraft.homeFeature3Title} onChange={e=>updateSetting("homeFeature3Title",e.target.value)}/></label>
    <label className="admin-field"><span>توضیح مزیت سوم</span><input value={settingsDraft.homeFeature3Description} onChange={e=>updateSetting("homeFeature3Description",e.target.value)}/></label>
    <label className="admin-field"><span>برچسب بنر فروشگاه</span><input value={settingsDraft.homeShopEyebrow} onChange={e=>updateSetting("homeShopEyebrow",e.target.value)}/></label>
    <label className="admin-field"><span>عنوان بنر فروشگاه</span><input value={settingsDraft.homeShopTitle} onChange={e=>updateSetting("homeShopTitle",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>توضیح بنر فروشگاه</span><textarea rows={2} value={settingsDraft.homeShopDescription} onChange={e=>updateSetting("homeShopDescription",e.target.value)}/></label>
    <label className="admin-field"><span>متن دکمه فروشگاه</span><input value={settingsDraft.homeShopButton} onChange={e=>updateSetting("homeShopButton",e.target.value)}/></label>
    <label className="admin-field"><span>مقصد دکمه فروشگاه</span><select value={settingsDraft.homeShopButtonTarget} onChange={e=>updateSetting("homeShopButtonTarget",e.target.value as SiteSettings["homeShopButtonTarget"])}><option value="store">فروشگاه</option><option value="tourism">گردشگری</option><option value="map">نقشه ایران</option><option value="trips">سفر من</option></select></label>
    <label className="admin-field"><span>برچسب برنامه‌ریزی سفر</span><input value={settingsDraft.homePlannerEyebrow} onChange={e=>updateSetting("homePlannerEyebrow",e.target.value)}/></label>
    <label className="admin-field"><span>عنوان برنامه‌ریزی سفر</span><input value={settingsDraft.homePlannerTitle} onChange={e=>updateSetting("homePlannerTitle",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>توضیح برنامه‌ریزی سفر</span><textarea rows={2} value={settingsDraft.homePlannerDescription} onChange={e=>updateSetting("homePlannerDescription",e.target.value)}/></label>
    <label className="admin-field"><span>متن دکمه برنامه‌ریزی</span><input value={settingsDraft.homePlannerButton} onChange={e=>updateSetting("homePlannerButton",e.target.value)}/></label>
    <label className="admin-field"><span>مقصد دکمه برنامه‌ریزی</span><select value={settingsDraft.homePlannerButtonTarget} onChange={e=>updateSetting("homePlannerButtonTarget",e.target.value as SiteSettings["homePlannerButtonTarget"])}><option value="trips">سفر من</option><option value="tourism">گردشگری</option><option value="map">نقشه ایران</option><option value="store">فروشگاه</option></select></label>
    <h4 className="admin-product-image-field">متن معرفی صفحات</h4>
    <label className="admin-field admin-product-image-field"><span>توضیح صفحه گردشگری</span><textarea rows={2} value={settingsDraft.tourismIntro} onChange={e=>updateSetting("tourismIntro",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>توضیح صفحه نقشه ایران</span><textarea rows={2} value={settingsDraft.mapIntro} onChange={e=>updateSetting("mapIntro",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>توضیح صفحه فروشگاه</span><textarea rows={2} value={settingsDraft.storeIntro} onChange={e=>updateSetting("storeIntro",e.target.value)}/></label>
    <h4 className="admin-product-image-field">مدیریت عنوان‌های ناوبری</h4>
    <label className="admin-field"><span>عنوان خانه</span><input value={settingsDraft.navHomeLabel} onChange={e=>updateSetting("navHomeLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان گردشگری</span><input value={settingsDraft.navTourismLabel} onChange={e=>updateSetting("navTourismLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان نقشه ایران</span><input value={settingsDraft.navMapLabel} onChange={e=>updateSetting("navMapLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان فروشگاه</span><input value={settingsDraft.navStoreLabel} onChange={e=>updateSetting("navStoreLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field"><span>عنوان سفر من</span><input value={settingsDraft.navTripsLabel} onChange={e=>updateSetting("navTripsLabel",e.target.value)} maxLength={24}/></label>
    <label className="admin-field admin-product-image-field"><span>عنوان اصلی صفحه نخست</span><textarea rows={2} value={settingsDraft.heroTitle} onChange={e=>updateSetting("heroTitle",e.target.value)}/><small>برای رفتن به خط بعد، Enter بزن.</small></label>
    <label className="admin-field admin-product-image-field"><span>توضیحات صفحه نخست</span><textarea rows={3} value={settingsDraft.heroDescription} onChange={e=>updateSetting("heroDescription",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>متن اطلاعیه عمومی</span><textarea rows={2} maxLength={240} value={settingsDraft.announcement} onChange={e=>updateSetting("announcement",e.target.value)}/></label>
    <div className="admin-announcement-cta"><label>عنوان دکمه اختیاری<input maxLength={40} value={settingsDraft.announcementLinkLabel||""} onChange={e=>updateSetting("announcementLinkLabel",e.target.value)}/></label><label>نشانی مقصد دکمه<input type="url" placeholder="https://..." value={settingsDraft.announcementLink||""} aria-invalid={Boolean(settingsDraft.announcementLink&&!safeContentUrl(settingsDraft.announcementLink))} onChange={e=>updateSetting("announcementLink",e.target.value)}/></label><small>با تکمیل هر دو فیلد، دکمه اقدام در کنار اطلاعیه نمایش داده می‌شود.</small></div>
    <div className="admin-announcement-schedule"><label><input type="checkbox" checked={settingsDraft.announcementEnabled!==false} onChange={e=>updateSetting("announcementEnabled",e.target.checked)}/>فعال‌بودن اطلاعیه</label><label>زمان شروع نمایش<input type="datetime-local" value={settingsDraft.announcementStartAt||""} onChange={e=>updateSetting("announcementStartAt",e.target.value)}/></label><label>زمان پایان نمایش<input type="datetime-local" value={settingsDraft.announcementEndAt||""} onChange={e=>updateSetting("announcementEndAt",e.target.value)}/></label><small>اگر زمان شروع یا پایان خالی باشد، محدودیتی برای آن سمت اعمال نمی‌شود.</small></div>
    <label className="admin-field"><span>متن پایین سایت</span><input value={settingsDraft.footerText} onChange={e=>updateSetting("footerText",e.target.value)}/></label>
    <div className="admin-footer-link-manager"><div><b>مدیریت پیوندهای پابرگ</b><button type="button" className="admin-secondary" onClick={addFooterLink}>افزودن پیوند</button></div>{(settingsDraft.customFooterLinks||[]).length===0?<small>هنوز پیوند سفارشی اضافه نشده است.</small>:(settingsDraft.customFooterLinks||[]).map((link,index)=><article key={link.id}><label>عنوان<input value={link.label} onChange={e=>updateFooterLink(link.id,{label:e.target.value})}/></label><label>نشانی کامل<input type="url" value={link.url} aria-invalid={!safeContentUrl(link.url)} onChange={e=>updateFooterLink(link.id,{url:e.target.value})}/></label><label className="admin-footer-link-enabled"><input type="checkbox" checked={link.enabled} onChange={e=>updateFooterLink(link.id,{enabled:e.target.checked})}/>نمایش در سایت</label><label>نحوه بازشدن<select value={link.target||"new"} onChange={e=>updateFooterLink(link.id,{target:e.target.value as "same"|"new"})}><option value="new">زبانه جدید</option><option value="same">همین زبانه</option></select></label><div><button type="button" className="admin-secondary" disabled={index===0} onClick={()=>moveFooterLink(link.id,-1)}>بالا ↑</button><button type="button" className="admin-secondary" disabled={index===(settingsDraft.customFooterLinks||[]).length-1} onClick={()=>moveFooterLink(link.id,1)}>پایین ↓</button><button type="button" className="admin-secondary danger" onClick={()=>removeFooterLink(link.id)}>حذف</button></div></article>)}</div>
    <label className="admin-field"><span>شماره تماس</span><input value={settingsDraft.contactPhone} onChange={e=>updateSetting("contactPhone",e.target.value)} placeholder="+98..."/></label>
    <label className="admin-field"><span>شماره واتساپ</span><input value={settingsDraft.whatsapp} onChange={e=>updateSetting("whatsapp",e.target.value)} placeholder="98912..."/></label>
    <label className="admin-field"><span>ایمیل پشتیبانی</span><input type="email" value={settingsDraft.supportEmail} onChange={e=>updateSetting("supportEmail",e.target.value)}/></label>
    <div className="admin-save-note">هزینه ارسال دیگر سراسری نیست. برای هر محصول، «هزینه پایه ارسال» و «هزینه هر واحد اضافه» را در مدیریت محصولات تعیین کن. مبلغ هر سفارش از روی اقلام سبد محاسبه می‌شود و در زمان ثبت سفارش در دیتابیس دوباره کنترل و ذخیره می‌شود.</div>
    <label className="admin-field admin-product-image-field"><span>لینک اینستاگرام</span><input type="url" value={settingsDraft.instagramUrl} onChange={e=>updateSetting("instagramUrl",e.target.value)} placeholder="https://instagram.com/..."/></label>
    <div className="admin-custom-social-manager"><div><b>مدیریت شبکه‌های اجتماعی</b><button type="button" className="admin-secondary" onClick={addSocialLink}>افزودن شبکه</button></div>{(settingsDraft.customSocialLinks||[]).length===0?<small>پیوندهای شبکه‌های اجتماعی و کانال‌های رسمی را اینجا اضافه کن.</small>:(settingsDraft.customSocialLinks||[]).map((link,index)=><article key={link.id}><label>شبکه<select value={link.platform} onChange={e=>updateSocialLink(link.id,{platform:e.target.value})}><option value="instagram">اینستاگرام</option><option value="telegram">تلگرام</option><option value="youtube">یوتیوب</option><option value="tiktok">تیک‌تاک</option><option value="aparat">آپارات</option><option value="x">ایکس</option><option value="linkedin">لینکدین</option><option value="other">سایر</option></select></label><label>عنوان نمایشی<input value={link.label} onChange={e=>updateSocialLink(link.id,{label:e.target.value})}/></label><label>نشانی کامل<input type="url" value={link.url} aria-invalid={!safeContentUrl(link.url)} onChange={e=>updateSocialLink(link.id,{url:e.target.value})}/></label><label className="admin-footer-link-enabled"><input type="checkbox" checked={link.enabled} onChange={e=>updateSocialLink(link.id,{enabled:e.target.checked})}/>نمایش در سایت</label><div><button type="button" className="admin-secondary" disabled={index===0} onClick={()=>moveSocialLink(link.id,-1)}>بالا ↑</button><button type="button" className="admin-secondary" disabled={index===(settingsDraft.customSocialLinks||[]).length-1} onClick={()=>moveSocialLink(link.id,1)}>پایین ↓</button><button type="button" className="admin-secondary danger" onClick={()=>removeSocialLink(link.id)}>حذف</button></div></article>)}</div>
    <label className="admin-field admin-product-image-field"><span>عنوان سئو</span><input value={settingsDraft.seoTitle} onChange={e=>updateSetting("seoTitle",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>توضیحات سئو</span><textarea rows={2} value={settingsDraft.seoDescription} onChange={e=>updateSetting("seoDescription",e.target.value)}/></label>
    <label className="admin-field admin-product-image-field"><span>پیام حالت نگهداری</span><textarea rows={2} value={settingsDraft.maintenanceMessage} onChange={e=>updateSetting("maintenanceMessage",e.target.value)}/></label>
   </div>
   <div className="admin-form-grid">
    {([["enableTourism","نمایش بخش گردشگری"],["enableMap","نمایش نقشه ایران"],["enableStore","نمایش فروشگاه"],["enableTrips","نمایش بخش سفر من"],["showHomeHero","نمایش قهرمان صفحه اصلی"],["showHomeSearch","نمایش جست‌وجوی صفحه اصلی"],["showHomeDestinations","نمایش مقصدهای منتخب صفحه اصلی"],["showHomeFeatures","نمایش نوار مزیت‌ها"],["showHomeStore","نمایش بنر فروشگاه در صفحه اصلی"],["showHomePlanner","نمایش بنر برنامه‌ریزی سفر"],["maintenanceMode","فعال‌سازی پیام حالت نگهداری"]] as const).map(([key,label])=><label className="admin-field" key={key}><span>{label}</span><input type="checkbox" checked={settingsDraft[key]} onChange={e=>updateSetting(key,e.target.checked)}/></label>)}
   </div>
   <h4>ترتیب نمایش بخش‌های صفحه اصلی</h4>
   <div className="admin-product-list admin-home-section-sortable">{settingsDraft.homeSectionOrder.map((section,index)=><article className={"admin-product-row"+(draggingHomeSection===section?" is-dragging":"")} key={section} draggable onDragStart={()=>setDraggingHomeSection(section)} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(draggingHomeSection)reorderHomeSection(draggingHomeSection,section);setDraggingHomeSection(null);}} onDragEnd={()=>setDraggingHomeSection(null)}><div><b><span aria-hidden="true">⠿ </span>{homeSectionLabels[section]}</b><small>جایگاه {index+1} · برای جابه‌جایی بکش و رها کن</small></div><button className="admin-secondary" type="button" aria-label="انتقال بخش به بالا" disabled={index===0} onClick={()=>updateSetting("homeSectionOrder",moveOrderedItem(settingsDraft.homeSectionOrder,section,-1))}>بالا ↑</button><button className="admin-secondary" type="button" aria-label="انتقال بخش به پایین" disabled={index===settingsDraft.homeSectionOrder.length-1} onClick={()=>updateSetting("homeSectionOrder",moveOrderedItem(settingsDraft.homeSectionOrder,section,1))}>پایین ↓</button></article>)}</div>
   <h4>ترتیب آیتم‌های منوی اصلی</h4>
   <div className="admin-product-list">{settingsDraft.navOrder.map((item,index)=><article className="admin-product-row" key={item}><div><b>{navItemLabels[item]}</b><small>جایگاه {index+1}</small></div><button className="admin-secondary" type="button" disabled={index===0} onClick={()=>updateSetting("navOrder",moveOrderedItem(settingsDraft.navOrder,item,-1))}>بالا ↑</button><button className="admin-secondary" type="button" disabled={index===settingsDraft.navOrder.length-1} onClick={()=>updateSetting("navOrder",moveOrderedItem(settingsDraft.navOrder,item,1))}>پایین ↓</button></article>)}</div>
   <div className="admin-custom-nav-manager"><div><b>پیوندهای سفارشی سربرگ</b><button type="button" className="admin-secondary" onClick={addNavLink}>افزودن پیوند</button></div>{(settingsDraft.customNavLinks||[]).length===0?<small>پیوندهای بیرونی یا اختصاصی را از اینجا به منوی اصلی اضافه کن.</small>:(settingsDraft.customNavLinks||[]).map((link,index)=><article key={link.id}><label>عنوان<input value={link.label} onChange={e=>updateNavLink(link.id,{label:e.target.value})}/></label><label>نشانی<input type="url" value={link.url} aria-invalid={!safeContentUrl(link.url)} onChange={e=>updateNavLink(link.id,{url:e.target.value})}/></label><label>گروه منو (اختیاری)<input value={link.group||""} maxLength={32} placeholder="مثلاً درباره کجاچی" onChange={e=>updateNavLink(link.id,{group:e.target.value})}/></label><label>زیرمنوی کدام پیوند اصلی؟<select value={link.parentId||""} onChange={e=>updateNavLink(link.id,{parentId:e.target.value||undefined,group:e.target.value?"":link.group||""})}><option value="">پیوند مستقل / سرگروه</option>{(settingsDraft.customNavLinks||[]).filter(parent=>parent.id!==link.id&&!parent.parentId).map(parent=><option key={parent.id} value={parent.id}>{parent.label||"پیوند بدون عنوان"}</option>)}</select></label><label className="admin-footer-link-enabled"><input type="checkbox" checked={link.enabled} onChange={e=>updateNavLink(link.id,{enabled:e.target.checked})}/>نمایش در منو</label><label>نحوه بازشدن<select value={link.target||"new"} onChange={e=>updateNavLink(link.id,{target:e.target.value as "same"|"new"})}><option value="new">زبانه جدید</option><option value="same">همین زبانه</option></select></label><div><button type="button" className="admin-secondary" disabled={index===0} onClick={()=>moveNavLink(link.id,-1)}>بالا ↑</button><button type="button" className="admin-secondary" disabled={index===(settingsDraft.customNavLinks||[]).length-1} onClick={()=>moveNavLink(link.id,1)}>پایین ↓</button><button type="button" className="admin-secondary danger" onClick={()=>removeNavLink(link.id)}>حذف</button></div></article>)}</div>
   <div className="admin-product-form-actions"><button className="admin-action" type="button" disabled={busy||!settingsDirty} onClick={()=>void saveSettings()}>{busy?"در حال ذخیره…":settingsDirty?"ذخیره و انتشار تنظیمات مرکزی اپ":"تنظیمات ذخیره شده‌اند"}</button><button className="admin-secondary" type="button" disabled={busy||!settingsDirty} onClick={()=>setSettingsDraft(settings)}>بازگردانی تغییرات ذخیره‌نشده</button></div>
   <p className="admin-save-note">کنترل‌های صفحه اصلی اکنون مستقیماً بخش‌های خانه را نمایش یا پنهان می‌کنند. این بخش تنظیمات عمومی و غیرمحرمانه را ذخیره می‌کند. رمزها، کلیدهای API خصوصی، اطلاعات درگاه پرداخت و اسرار سرور نباید در این قسمت قرار بگیرند.</p>
  </>}

  {loading&&<p className="admin-save-note">در حال دریافت اطلاعات…</p>}
  {notice&&<p className="admin-inline-notice" role="status">{notice}</p>}
  <p className="admin-save-note">اطلاعات تأمین‌کنندگان فقط برای نقش‌های مجاز است. برای تصاویر، فقط محتوایی را بارگذاری کن که حق استفاده از آن را داری. صفحه‌های منتشرشده در سایت عمومی از طریق پیوندهای پایین سایت در دسترس قرار می‌گیرند.</p>
 </section>;
}
