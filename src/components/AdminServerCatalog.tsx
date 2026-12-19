import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { listMediaAssets, uploadMediaAsset } from "../lib/adminData";
import { parseBulkProductSpecifications, settleInBatches } from "../lib/bulk-product-specs";
import AdminMarketplace from "./AdminMarketplace";

type ProductRow = {
  id: string; name: string; slug: string; description: string | null;
  price_toman: number; compare_at_price_toman: number | null; shipping_fee_toman: number; shipping_additional_unit_toman: number; status: string; is_demo: boolean; gallery_urls: string[];
  sku: string | null; brand: string | null; barcode: string | null; unit: string; low_stock_threshold: number;
  category_id: string | null; updated_at: string;
  categories?: { name?: string } | null;
};
type MediaAsset = {id:string;file_name:string;public_url:string;mime_type:string|null};
type ContentPageRow = {id:string;title:string;slug:string;summary:string|null;status:string;updated_at:string};
type DestinationRow = {
  id: string; name: string; slug: string; province: string; region: string | null;
  description: string | null; cover_image_url: string | null; status: string;
  is_demo: boolean; best_seasons: string[]; difficulty: string | null;
  latitude: number | null; longitude: number | null; visit_duration_minutes: number | null;
  verification_status: string; official_source_url: string | null; source_verified_at: string | null;
  access_notes: string | null; safety_notes: string | null; tags: string[] | null;
  updated_at: string;
};
const slugFor = (value: string) => {
  const latin = value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (latin) return latin;
  const encoded = Array.from(value.trim()).map(char => (char.codePointAt(0) || 0).toString(16)).join("-");
  return "fa-" + encoded.slice(0, 180);
};
const errorText = (error: unknown) => error instanceof Error ? error.message : "خطای نامشخص";
const PAGE_SIZE = 100;
type CatalogImportKind = "products" | "destinations";
type CatalogImportPreviewRow = { line: number; name: string; valid: boolean; error: string; values: Record<string, string> };
function parseCatalogCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const input = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell); if (row.some(value => value.trim())) rows.push(row); row = []; cell = ""; }
    else if (char !== "\r") cell += char;
  }
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}
const isHttpUrl = (value: string) => {
  if (!value.trim()) return true;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; } catch { return false; }
};


export default function AdminServerCatalog() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [destinations, setDestinations] = useState<DestinationRow[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [contentPages, setContentPages] = useState<ContentPageRow[]>([]);
  const [unifiedSearch, setUnifiedSearch] = useState("");
  const [catalogImportKind, setCatalogImportKind] = useState<CatalogImportKind>("products");
  const [catalogImportFileName, setCatalogImportFileName] = useState("");
  const [catalogImportRows, setCatalogImportRows] = useState<CatalogImportPreviewRow[]>([]);

  const [section, setSection] = useState<"products" | "destinations">("products");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingProductImage, setUploadingProductImage] = useState(false);
  const [notice, setNotice] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [visibleProductCount, setVisibleProductCount] = useState(50);
  const [productHasMore, setProductHasMore] = useState(false);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkMediaUrl, setBulkMediaUrl] = useState("");
  const [bulkBrand, setBulkBrand] = useState("");
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkUnit, setBulkUnit] = useState("");
  const [bulkLowStock, setBulkLowStock] = useState("");
  const [bulkStatus, setBulkStatus] = useState("");
  const [bulkSpecifications, setBulkSpecifications] = useState("");

  const [visibleDestinationCount, setVisibleDestinationCount] = useState(50);
  const [destinationHasMore, setDestinationHasMore] = useState(false);
  const [loadingMoreDestinations, setLoadingMoreDestinations] = useState(false);
  const [productStatusFilter, setProductStatusFilter] = useState("all");
  const [destinationSearch, setDestinationSearch] = useState("");
  const [destinationStatusFilter, setDestinationStatusFilter] = useState("all");
  const [destinationVerificationFilter, setDestinationVerificationFilter] = useState("all");
  const [productId, setProductId] = useState<string | null>(null);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [product, setProduct] = useState({ name: "", category: "تجهیزات سفر", price: "0", compareAtPrice: "", shippingFee: "", shippingAdditionalUnitFee: "0", sku: "", brand: "", barcode: "", unit: "عدد", lowStockThreshold: "5", description: "", image: "", status: "draft" });
  const [destination, setDestination] = useState({ name: "", province: "", region: "مرکز", description: "", image: "", seasons: "بهار، پاییز", difficulty: "easy", status: "draft", verificationStatus: "unverified", officialSourceUrl: "", latitude: "", longitude: "", visitDuration: "", accessNotes: "", safetyNotes: "", tags: "" });

  const load = useCallback(async () => {
    if (!supabase) { setNotice("اتصال پایگاه داده در این نسخه تنظیم نشده است."); setLoading(false); return; }
    setLoading(true);
    try {
      const [p, d, media, pages] = await Promise.all([
        supabase.from("products").select("id,name,slug,description,price_toman,compare_at_price_toman,shipping_fee_toman,shipping_additional_unit_toman,sku,brand,barcode,unit,low_stock_threshold,status,is_demo,gallery_urls,category_id,updated_at,categories(name)").order("updated_at", { ascending: false }).range(0, PAGE_SIZE - 1).abortSignal(AbortSignal.timeout(12000)),
        supabase.from("destinations").select("id,name,slug,province,region,description,cover_image_url,status,is_demo,best_seasons,difficulty,latitude,longitude,visit_duration_minutes,verification_status,official_source_url,source_verified_at,access_notes,safety_notes,tags,updated_at").order("updated_at", { ascending: false }).range(0, PAGE_SIZE - 1).abortSignal(AbortSignal.timeout(12000)),
        listMediaAssets().catch(() => []),
        supabase.from("content_pages").select("id,title,slug,summary,status,updated_at").order("updated_at", { ascending: false }).limit(500).abortSignal(AbortSignal.timeout(12000))
      ]);
      setMediaAssets(media as MediaAsset[]);
      setContentPages((pages.data ?? []) as ContentPageRow[]);
      if (p.error || d.error || pages.error) setNotice("دریافت اطلاعات ناموفق بود: " + (p.error?.message || d.error?.message || pages.error?.message));
      else {
        setProducts((p.data ?? []) as ProductRow[]);
        setDestinations((d.data ?? []) as DestinationRow[]);
        setProductHasMore((p.data ?? []).length === PAGE_SIZE);
        setDestinationHasMore((d.data ?? []).length === PAGE_SIZE);
        setVisibleProductCount(50); setVisibleDestinationCount(50);
        setNotice("");
      }
    } catch (error) {
      setNotice("دریافت اطلاعات ناموفق بود: " + errorText(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadMoreProducts = async () => {
    if (!supabase || loadingMoreProducts || !productHasMore) return;
    setLoadingMoreProducts(true);
    try {
      const from = products.length;
      const { data, error } = await supabase.from("products")
        .select("id,name,slug,description,price_toman,compare_at_price_toman,shipping_fee_toman,shipping_additional_unit_toman,sku,brand,barcode,unit,low_stock_threshold,status,is_demo,gallery_urls,category_id,updated_at,categories(name)")
        .order("updated_at", { ascending: false }).range(from, from + PAGE_SIZE - 1).abortSignal(AbortSignal.timeout(12000));
      if (error) throw error;
      const rows = (data ?? []) as ProductRow[];
      setProducts(current => { const seen = new Set(current.map(item => item.id)); return [...current, ...rows.filter(item => !seen.has(item.id))]; });
      setProductHasMore(rows.length === PAGE_SIZE);
    } catch (error) { setNotice("بارگذاری ادامه محصولات ناموفق بود: " + errorText(error)); }
    finally { setLoadingMoreProducts(false); }
  };

  const loadMoreDestinations = async () => {
    if (!supabase || loadingMoreDestinations || !destinationHasMore) return;
    setLoadingMoreDestinations(true);
    try {
      const from = destinations.length;
      const { data, error } = await supabase.from("destinations")
        .select("id,name,slug,province,region,description,cover_image_url,status,is_demo,best_seasons,difficulty,latitude,longitude,visit_duration_minutes,verification_status,official_source_url,source_verified_at,access_notes,safety_notes,tags,updated_at")
        .order("updated_at", { ascending: false }).range(from, from + PAGE_SIZE - 1).abortSignal(AbortSignal.timeout(12000));
      if (error) throw error;
      const rows = (data ?? []) as DestinationRow[];
      setDestinations(current => { const seen = new Set(current.map(item => item.id)); return [...current, ...rows.filter(item => !seen.has(item.id))]; });
      setDestinationHasMore(rows.length === PAGE_SIZE);
    } catch (error) { setNotice("بارگذاری ادامه مقصدها ناموفق بود: " + errorText(error)); }
    finally { setLoadingMoreDestinations(false); }
  };

  const handleProductImageUpload = async (file?: File) => {
    if (!file || uploadingProductImage) return;
    setUploadingProductImage(true);
    setNotice("");
    try {
      const asset = await uploadMediaAsset(file, product.name.trim() || "تصویر محصول", "تصویر محصول کجاچی");
      setMediaAssets(current => [{ id: asset.id, file_name: asset.file_name, public_url: asset.public_url, mime_type: asset.mime_type || file.type }, ...current.filter(item => item.id !== asset.id)].slice(0, 200));
      setProduct(current => ({ ...current, image: asset.public_url }));
      setNotice("تصویر محصول بارگذاری و به کتابخانه رسانه اضافه شد.");
    } catch (error) {
      setNotice("بارگذاری تصویر محصول انجام نشد: " + errorText(error));
    } finally {
      setUploadingProductImage(false);
    }
  };

  const normalizedSearch = (value: string) => value.trim().toLocaleLowerCase("fa-IR");
  const productQuery = normalizedSearch(productSearch);
  const filteredProducts = products.filter(item => {
    const matchesSearch = !productQuery || [item.name, item.brand, item.sku, item.barcode, item.categories?.name]
      .some(value => normalizedSearch(value || "").includes(productQuery));
    return matchesSearch && (productStatusFilter === "all" || item.status === productStatusFilter);
  });
  const visibleProducts = filteredProducts.slice(0, visibleProductCount);
  const toggleProductSelection=(id:string,checked:boolean)=>setSelectedProductIds(current=>checked?[...new Set([...current,id])]:current.filter(value=>value!==id));
  const selectVisibleProducts=()=>setSelectedProductIds(current=>[...new Set([...current,...visibleProducts.map(item=>item.id)])]);
  const clearProductSelection=()=>setSelectedProductIds([]);
  const attachMediaToSelectedProducts=async()=>{
    if(!supabase||saving)return;
    const db=supabase;
    const url=bulkMediaUrl.trim();
    const selected=products.filter(item=>selectedProductIds.includes(item.id));
    if(!selected.length){setNotice("ابتدا حداقل یک محصول را انتخاب کن.");return;}
    if(!url||!isHttpUrl(url)){setNotice("یک تصویر معتبر از کتابخانه رسانه انتخاب کن.");return;}
    if(selected.length>50){setNotice("در هر عملیات حداکثر ۵۰ محصول قابل پردازش است.");return;}
    if(!window.confirm("تصویر انتخاب‌شده به گالری "+selected.length.toLocaleString("fa-IR")+" محصول اضافه شود؟ تصاویر قبلی حفظ می‌شوند."))return;
    setSaving(true);setNotice("");
    const results=await Promise.allSettled(selected.map(async item=>{
      const gallery=Array.isArray(item.gallery_urls)?item.gallery_urls:[];
      if(gallery.includes(url))return "skipped" as const;
      const {data,error}=await db.from("products").update({gallery_urls:[...gallery,url]}).eq("id",item.id).select("id").single();
      if(error)throw error;
      if(!data?.id)throw new Error("مجوز یا رکورد محصول در دسترس نیست: "+item.name);
      return "updated" as const;
    }));
    const updated=results.filter(result=>result.status==="fulfilled"&&result.value==="updated").length;
    const skipped=results.filter(result=>result.status==="fulfilled"&&result.value==="skipped").length;
    const failed=results.length-updated-skipped;
    const failedIds=selected.filter((item,index)=>results[index].status==="rejected").map(item=>item.id);
    setSelectedProductIds(failedIds);
    await load();
    setNotice(updated.toLocaleString("fa-IR")+" محصول به‌روزرسانی شد؛ "+skipped.toLocaleString("fa-IR")+" مورد از قبل تصویر داشت و "+failed.toLocaleString("fa-IR")+" مورد ناموفق بود. "+(failed?"محصولات ناموفق همچنان انتخاب شده‌اند.":""));
    setSaving(false);
  };


  const updateSelectedProductMetadata = async () => {
    if (!supabase || saving) return;
    const selected = products.filter(item => selectedProductIds.includes(item.id));
    if (!selected.length) { setNotice("ابتدا حداقل یک محصول را انتخاب کن."); return; }
    if (selected.length > 50) { setNotice("در هر عملیات حداکثر ۵۰ محصول قابل پردازش است."); return; }
    const parsedSpecifications = parseBulkProductSpecifications(bulkSpecifications);
    const specs = parsedSpecifications.specs;
    if (parsedSpecifications.error) { setNotice(parsedSpecifications.error); return; }
    const patch: Record<string, unknown> = {};
    if (bulkBrand.trim()) patch.brand = bulkBrand.trim().slice(0, 100);
    if (bulkCategory.trim()) {
      if (bulkCategory.trim().length > 100) { setNotice("نام دسته‌بندی حداکثر ۱۰۰ نویسه است."); return; }
    }
    if (bulkUnit.trim()) patch.unit = bulkUnit.trim().slice(0, 30);
    if (bulkLowStock.trim()) {
      const threshold = Number(bulkLowStock);
      if (!Number.isSafeInteger(threshold) || threshold < 0 || threshold > 100000) { setNotice("آستانه موجودی باید عدد صحیح بین صفر تا ۱۰۰٬۰۰۰ باشد."); return; }
      patch.low_stock_threshold = threshold;
    }
    if (bulkStatus === "published" && selected.some(item => !Array.isArray(item.gallery_urls) || !item.gallery_urls.some(url => isHttpUrl(url)))) { setNotice("انتشار گروهی ممکن نیست؛ ابتدا برای تمام محصولات منتخب تصویر معتبر ثبت کن."); return; }
    if (bulkStatus) {
      patch.status = bulkStatus;
      patch.published_at = bulkStatus === "published" ? new Date().toISOString() : null;
    }
    if (!Object.keys(patch).length && !specs.length) { setNotice("حداقل یک مشخصه برای به‌روزرسانی وارد کن."); return; }
    if (!window.confirm("اطلاعات " + selected.length.toLocaleString("fa-IR") + " محصول به‌روزرسانی شود؟ مشخصات فنی واردشده با مشخصات هم‌نام جایگزین می‌شوند و سایر موارد حفظ می‌شوند.")) return;
    setSaving(true); setNotice("");
    const db = supabase;
    if (bulkCategory.trim()) {
      try {
        const categorySlug = slugFor(bulkCategory.trim());
        const { data: category, error: categoryError } = await db.from("categories").upsert({ name: bulkCategory.trim(), slug: categorySlug }, { onConflict: "slug" }).select("id").single();
        if (categoryError) throw categoryError;
        if (!category?.id) throw new Error("دسته‌بندی جدید یا موجود شناسه معتبر ندارد.");
        patch.category_id = category.id;
      } catch (error) {
        setSaving(false);
        setNotice("دسته‌بندی گروهی ذخیره نشد: " + errorText(error));
        return;
      }
    }
    const results = await settleInBatches(selected, async item => {
      if (Object.keys(patch).length) {
        const { data, error } = await db.from("products").update(patch).eq("id", item.id).abortSignal(AbortSignal.timeout(15000)).select("id").single();
        if (error) throw error;
        if (!data?.id) throw new Error("به‌روزرسانی محصول مجاز نبود: " + item.name);
      }
      if (specs.length) {
        const rows = specs.map(spec => ({ product_id: item.id, ...spec }));
        const { error } = await db.from("product_specifications").upsert(rows, { onConflict: "product_id,label" }).abortSignal(AbortSignal.timeout(15000));
        if (error) throw error;
      }
    }, 5);
    const failedIds = selected.filter((item, index) => results[index].status === "rejected").map(item => item.id);
    const succeeded = results.length - failedIds.length;
    setSelectedProductIds(failedIds);
    await load();
    setNotice(succeeded.toLocaleString("fa-IR") + " محصول با موفقیت به‌روزرسانی شد؛ " + failedIds.length.toLocaleString("fa-IR") + " مورد ناموفق بود." + (failedIds.length ? " موارد ناموفق همچنان انتخاب شده‌اند." : ""));
    setSaving(false);
  };

  const searchKey = (value: string) => value.normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[ۀة]/g,"ه").replace(/[\u064B-\u065F\u0670]/g,"").replace(/[\u200c\u200f]/g," ").replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\s+/g," ").trim().toLocaleLowerCase("fa-IR");
  const unifiedQuery = searchKey(unifiedSearch);
  const unifiedResults = unifiedQuery.length < 2 ? [] : [
    ...products.filter(item => [item.name,item.brand,item.sku,item.barcode,item.categories?.name].some(value=>searchKey(value||"").includes(unifiedQuery))).map(item=>({kind:"product" as const,id:item.id,title:item.name,detail:[item.brand,item.sku].filter(Boolean).join(" · "),status:item.status})),
    ...destinations.filter(item => [item.name,item.province,item.region,...(item.tags||[])].some(value=>searchKey(value||"").includes(unifiedQuery))).map(item=>({kind:"destination" as const,id:item.id,title:item.name,detail:[item.province,item.region].filter(Boolean).join(" · "),status:item.status})),
    ...contentPages.filter(item => [item.title,item.slug,item.summary].some(value=>searchKey(value||"").includes(unifiedQuery))).map(item=>({kind:"page" as const,id:item.id,title:item.title,detail:"/"+item.slug,status:item.status}))
  ].slice(0,40);
  const destinationQuery = normalizedSearch(destinationSearch);
  const filteredDestinations = destinations.filter(item => {
    const matchesSearch = !destinationQuery || [item.name, item.province, item.region, ...(item.tags || [])]
      .some(value => normalizedSearch(value || "").includes(destinationQuery));
    const matchesStatus = destinationStatusFilter === "all" || item.status === destinationStatusFilter;
    const matchesVerification = destinationVerificationFilter === "all" || item.verification_status === destinationVerificationFilter;
    return matchesSearch && matchesStatus && matchesVerification;
  });
  const visibleDestinations = filteredDestinations.slice(0, visibleDestinationCount);


  const downloadCatalogTemplate = () => {
    const headers = catalogImportKind === "products"
      ? "name,category,price_toman,compare_at_price_toman,shipping_fee_toman,shipping_additional_unit_toman,sku,brand,barcode,unit,low_stock_threshold,description,image_url,status"
      : "name,province,region,description,image_url,best_seasons,difficulty,latitude,longitude,visit_duration_minutes,verification_status,official_source_url,access_notes,safety_notes,tags,status";
    const sample = catalogImportKind === "products"
      ? "چراغ کمپینگ,روشنایی کمپینگ,1250000,,0,0,KC-LAMP-01,کجاچی,,عدد,5,چراغ شارژی مناسب سفر,,draft"
      : "دریاچه نمونه,مازندران,شمال,توضیح کوتاه مقصد,,بهار|تابستان,easy,36.5,51.2,90,unverified,,مسیر دسترسی را بررسی کنید,نکات ایمنی را بررسی کنید,طبیعت|دریاچه,draft";
    const blob = new Blob(["\uFEFF" + headers + "\n" + sample + "\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = catalogImportKind === "products" ? "kojachee-products-template.csv" : "kojachee-destinations-template.csv";
    link.click(); URL.revokeObjectURL(url);
  };
  const handleCatalogCsv = async (file?: File) => {
    setCatalogImportRows([]); setCatalogImportFileName("");
    if (!file) return;
    if (!/\\.csv$/i.test(file.name) && file.type !== "text/csv") { setNotice("فقط فایل CSV پذیرفته می‌شود."); return; }
    if (file.size > 5 * 1024 * 1024) { setNotice("حجم فایل CSV نباید بیشتر از ۵ مگابایت باشد."); return; }
    try {
      const table = parseCatalogCsv(await file.text());
      if (table.length < 2) { setNotice("فایل باید ردیف عنوان ستون‌ها و حداقل یک ردیف داده داشته باشد."); return; }
      const headers = table[0].map(value => value.trim().toLowerCase());
      if (headers.some(value => !value) || new Set(headers).size !== headers.length) { setNotice("عنوان ستون‌ها خالی یا تکراری است."); return; }
      const dataRows = table.slice(1);
      if (dataRows.length > 500) { setNotice("در هر نوبت حداکثر ۵۰۰ ردیف قابل بررسی است."); return; }
      const seen = new Set<string>();
      const preview = dataRows.map((cells, index): CatalogImportPreviewRow => {
        const values = Object.fromEntries(headers.map((header, column) => [header, (cells[column] || "").trim()]));
        const name = values.name || "";
        const errors: string[] = [];
        if (!name) errors.push("نام الزامی است.");
        const key = slugFor(name);
        if (name && seen.has(key)) errors.push("نام تکراری در همین فایل.");
        if (name) seen.add(key);
        if (catalogImportKind === "products") {
          const price = Number(values.price_toman);
          const compare = values.compare_at_price_toman ? Number(values.compare_at_price_toman) : null;
          const shipping = values.shipping_fee_toman === undefined || values.shipping_fee_toman === "" ? 0 : Number(values.shipping_fee_toman);
          const additional = values.shipping_additional_unit_toman === undefined || values.shipping_additional_unit_toman === "" ? 0 : Number(values.shipping_additional_unit_toman);
          const threshold = values.low_stock_threshold === undefined || values.low_stock_threshold === "" ? 5 : Number(values.low_stock_threshold);
          if (!values.category) errors.push("دسته‌بندی الزامی است.");
          if (!Number.isSafeInteger(price) || price < 0 || price > 1000000000000) errors.push("قیمت نامعتبر است.");
          if (compare !== null && (!Number.isSafeInteger(compare) || compare < price || compare > 1000000000000)) errors.push("قیمت قبل از تخفیف نامعتبر است.");
          if (![shipping, additional].every(value => Number.isSafeInteger(value) && value >= 0 && value <= 1000000000)) errors.push("هزینه ارسال نامعتبر است.");
          if (!Number.isSafeInteger(threshold) || threshold < 0 || threshold > 100000) errors.push("آستانه موجودی نامعتبر است.");
          if (values.status && !["draft", "published"].includes(values.status)) errors.push("وضعیت باید draft یا published باشد.");
          if (!values.image_url || !isHttpUrl(values.image_url)) errors.push("تصویر محصول الزامی است و باید نشانی HTTP یا HTTPS معتبر داشته باشد.");
          if (products.some(item => item.slug === key)) errors.push("محصولی با این نام/نشانی قبلاً ثبت شده است.");
        } else {
          const latitude = values.latitude ? Number(values.latitude) : null;
          const longitude = values.longitude ? Number(values.longitude) : null;
          const duration = values.visit_duration_minutes ? Number(values.visit_duration_minutes) : null;
          const source = values.official_source_url || "";
          const verification = values.verification_status || "unverified";
          const status = values.status || "draft";
          if (!values.province) errors.push("استان الزامی است.");
          if ((latitude === null) !== (longitude === null) || (latitude !== null && longitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) errors.push("مختصات جغرافیایی نامعتبر است.");
          if (duration !== null && (!Number.isSafeInteger(duration) || duration < 1 || duration > 10080)) errors.push("مدت بازدید باید بین ۱ تا ۱۰٬۰۸۰ دقیقه باشد.");
          if (verification !== "unverified" && verification !== "verified" && verification !== "contacted" && verification !== "rejected") errors.push("وضعیت بررسی نامعتبر است.");
          if (status !== "draft" && status !== "published") errors.push("وضعیت باید draft یا published باشد.");
          if (!isHttpUrl(source) || !isHttpUrl(values.image_url || "")) errors.push("نشانی منبع یا تصویر باید HTTP یا HTTPS باشد.");
          if (verification === "verified" && !source) errors.push("برای مقصد تأییدشده، منبع رسمی الزامی است.");
          if (status === "published" && (verification !== "verified" || !source)) errors.push("انتشار مقصد فقط با منبع رسمی تأییدشده مجاز است.");
          if (status === "published" && (latitude === null || longitude === null)) errors.push("انتشار مقصد به مختصات دقیق نیاز دارد.");
          if (status === "published" && !isHttpUrl(values.image_url || "")) errors.push("انتشار مقصد به تصویر معتبر نیاز دارد.");
          if (status === "published" && !(values.best_seasons || "").split(/[|،;]/).some(item => item.trim())) errors.push("فصل‌های مناسب بازدید برای انتشار الزامی است.");
          if (status === "published" && duration === null) errors.push("مدت زمان پیشنهادی بازدید برای انتشار الزامی است.");
          if (status === "published" && (!values.access_notes?.trim() || !values.safety_notes?.trim())) errors.push("راهنمای دسترسی و نکات ایمنی برای انتشار الزامی است.");
          if (destinations.some(item => item.slug === key)) errors.push("مقصدی با این نام/نشانی قبلاً ثبت شده است.");
        }
        return { line: index + 2, name, valid: errors.length === 0, error: errors.join(" "), values };
      });
      setCatalogImportRows(preview); setCatalogImportFileName(file.name);
      setNotice(preview.some(row => !row.valid) ? "پیش‌نمایش آماده است؛ خطاهای ردیف‌ها را اصلاح و فایل را دوباره بارگذاری کن." : "پیش‌نمایش آماده است؛ هنوز هیچ رکوردی در دیتابیس ثبت نشده است.");
    } catch (error) { setNotice("خواندن فایل CSV ناموفق بود: " + errorText(error)); }
  };
  const importCatalogCsv = async () => {
    if (!supabase || saving || !catalogImportRows.length || catalogImportRows.some(row => !row.valid)) return;
    setSaving(true); setNotice("");
    try {
      if (catalogImportKind === "products") {
        const categoryNames = [...new globalThis.Map(catalogImportRows.map(row => [slugFor(row.values.category), row.values.category.trim()] as const)).entries()];
        const categoryResult = await supabase.from("categories").upsert(categoryNames.map(([slug, name]) => ({ slug, name })), { onConflict: "slug" }).select("id,slug");
        if (categoryResult.error) throw categoryResult.error;
        const categoryIds = new globalThis.Map((categoryResult.data || []).map(item => [item.slug, item.id]));
        const payload = catalogImportRows.map(row => {
          const value = row.values, status = value.status || "draft";
          return { name: value.name.trim(), slug: slugFor(value.name), description: value.description || null,
            price_toman: Number(value.price_toman), compare_at_price_toman: value.compare_at_price_toman ? Number(value.compare_at_price_toman) : null,
            shipping_fee_toman: value.shipping_fee_toman ? Number(value.shipping_fee_toman) : 0,
            shipping_additional_unit_toman: value.shipping_additional_unit_toman ? Number(value.shipping_additional_unit_toman) : 0,
            sku: value.sku || null, brand: value.brand || null, barcode: value.barcode || null, unit: value.unit || "عدد",
            low_stock_threshold: value.low_stock_threshold ? Number(value.low_stock_threshold) : 5,
            category_id: categoryIds.get(slugFor(value.category)), status, is_demo: false,
            gallery_urls: value.image_url ? [value.image_url] : [], published_at: status === "published" ? new Date().toISOString() : null };
        });
        if (payload.some(item => !item.category_id)) throw new Error("شناسه یکی از دسته‌بندی‌ها دریافت نشد؛ عملیات ثبت انجام نشد.");
        const result = await supabase.from("products").insert(payload).select("id");
        if (result.error) throw result.error;
        if ((result.data || []).length !== payload.length) throw new Error("تعداد رکوردهای ذخیره‌شده با تعداد ردیف‌های فایل برابر نیست.");
      } else {
        const payload = catalogImportRows.map(row => {
          const value = row.values, verification = value.verification_status || "unverified", status = value.status || "draft";
          return { name: value.name.trim(), slug: slugFor(value.name), province: value.province.trim(), region: value.region || "مرکز",
            summary: (value.description || "").trim().slice(0, 300) || null, description: (value.description || "").trim() || null,
            cover_image_url: value.image_url || null, best_seasons: (value.best_seasons || "").split(/[|،;]/).map(item => item.trim()).filter(Boolean),
            difficulty: value.difficulty || null, latitude: value.latitude ? Number(value.latitude) : null,
            longitude: value.longitude ? Number(value.longitude) : null, visit_duration_minutes: value.visit_duration_minutes ? Number(value.visit_duration_minutes) : null,
            verification_status: verification, official_source_url: value.official_source_url || null,
            source_verified_at: verification === "verified" ? new Date().toISOString() : null,
            access_notes: value.access_notes || null, safety_notes: value.safety_notes || null,
            tags: (value.tags || "").split(/[|،;]/).map(item => item.trim()).filter(Boolean).slice(0, 20),
            status, is_demo: false };
        });
        const result = await supabase.from("destinations").insert(payload).select("id");
        if (result.error) throw result.error;
        if ((result.data || []).length !== payload.length) throw new Error("تعداد مقصدهای ذخیره‌شده با تعداد ردیف‌های فایل برابر نیست.");
      }
      const count = catalogImportRows.length;
      setCatalogImportRows([]); setCatalogImportFileName("");
      setNotice(count.toLocaleString("fa-IR") + (catalogImportKind === "products" ? " محصول" : " مقصد") + " با موفقیت در دیتابیس ثبت شد.");
      await load();
    } catch (error) { setNotice("ورود گروهی انجام نشد: " + errorText(error)); }
    finally { setSaving(false); }
  };

  const saveProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    const price = Math.round(Number(product.price));
    const shippingFee = Math.round(Number(product.shippingFee));
    const shippingAdditionalUnitFee = Math.round(Number(product.shippingAdditionalUnitFee));
    const compareAtPrice = product.compareAtPrice.trim() === "" ? null : Math.round(Number(product.compareAtPrice));
    const lowStockThreshold = Math.round(Number(product.lowStockThreshold));
    if (!product.name.trim() || !product.image.trim() || !isHttpUrl(product.image) || !Number.isSafeInteger(price) || price < 0) { setNotice("نام محصول، تصویر معتبر و قیمت معتبر را وارد کن."); return; }
    if (compareAtPrice !== null && (!Number.isSafeInteger(compareAtPrice) || compareAtPrice < price || compareAtPrice > 1000000000000)) { setNotice("قیمت قبل از تخفیف باید خالی باشد یا عددی صحیح و حداقل برابر قیمت فروش باشد."); return; }
    if (!Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 100000) { setNotice("آستانه هشدار موجودی باید عدد صحیح بین صفر تا ۱۰۰٬۰۰۰ باشد."); return; }
    if (product.shippingFee.trim() === "" || !Number.isSafeInteger(shippingFee) || shippingFee < 0 || shippingFee > 1000000000 || !Number.isSafeInteger(shippingAdditionalUnitFee) || shippingAdditionalUnitFee < 0 || shippingAdditionalUnitFee > 1000000000) { setNotice("هزینه پایه ارسال را مشخص کن؛ برای ارسال رایگان صفر وارد کن. هر دو مبلغ باید عدد صحیح بین صفر تا یک میلیارد تومان باشند."); return; }
    setSaving(true); setNotice("");
    try {
      const categorySlug = slugFor(product.category.trim());
      const { data: category, error: categoryError } = await supabase.from("categories")
        .upsert({ name: product.category.trim(), slug: categorySlug }, { onConflict: "slug" }).select("id").single();
      if (categoryError) throw categoryError;
      const current = productId ? products.find(item => item.id === productId) : undefined;
      const payload = {
        name: product.name.trim(), slug: current?.slug || slugFor(product.name),
        description: product.description.trim() || null, price_toman: price, compare_at_price_toman: compareAtPrice,
        sku: product.sku.trim() || null, brand: product.brand.trim() || null, barcode: product.barcode.trim() || null,
        unit: product.unit.trim() || "عدد", low_stock_threshold: lowStockThreshold,
        shipping_fee_toman: shippingFee, shipping_additional_unit_toman: shippingAdditionalUnitFee,
        category_id: category.id, status: product.status, is_demo: current?.is_demo ?? false,
        gallery_urls: product.image.trim() ? [product.image.trim()] : [],
        published_at: product.status === "published" ? new Date().toISOString() : null
      };
      const result = productId
        ? await supabase.from("products").update(payload).eq("id", productId).select("id").single()
        : await supabase.from("products").insert(payload).select("id").single();
      if (result.error) throw result.error;
      if (!result.data?.id) throw new Error("رکورد محصول ذخیره نشد یا مجوز ویرایش آن وجود ندارد.");
      setProductId(null); setProduct({ name: "", category: "تجهیزات سفر", price: "0", compareAtPrice: "", shippingFee: "0", shippingAdditionalUnitFee: "0", sku: "", brand: "", barcode: "", unit: "عدد", lowStockThreshold: "5", description: "", image: "", status: "draft" });
      setNotice("محصول در دیتابیس ذخیره شد."); await load();
    } catch (error) { setNotice("ذخیره محصول انجام نشد: " + errorText(error)); }
    finally { setSaving(false); }
  };

  const saveDestination = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    if (!destination.name.trim() || !destination.province.trim()) { setNotice("نام مقصد و استان الزامی است."); return; }
    const latitude = destination.latitude.trim() === "" ? null : Number(destination.latitude);
    const longitude = destination.longitude.trim() === "" ? null : Number(destination.longitude);
    const visitDuration = destination.visitDuration.trim() === "" ? null : Number(destination.visitDuration);
    const officialSourceUrl = destination.officialSourceUrl.trim();
    if ((latitude === null) !== (longitude === null) || (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude! < -180 || longitude! > 180))) {
      setNotice("مختصات باید هر دو با هم وارد شوند و در محدوده معتبر جغرافیایی باشند."); return;
    }
    if (visitDuration !== null && (!Number.isSafeInteger(visitDuration) || visitDuration < 1 || visitDuration > 10080)) {
      setNotice("مدت بازدید باید عدد صحیح بین ۱ تا ۱۰٬۰۸۰ دقیقه باشد."); return;
    }
    if (officialSourceUrl) {
      try {
        const sourceUrl = new URL(officialSourceUrl);
        if (sourceUrl.protocol !== "https:" && sourceUrl.protocol !== "http:") throw new Error("invalid source URL");
      } catch {
        setNotice("نشانی منبع رسمی باید یک نشانی کامل HTTP یا HTTPS باشد."); return;
      }
    }
    if (destination.status === "published" && destination.verificationStatus !== "verified") {
      setNotice("برای انتشار عمومی، ابتدا منبع مقصد را بررسی و وضعیت بررسی را روی «تأییدشده» قرار بده."); return;
    }
    if (destination.status === "published") {
      const seasons = destination.seasons.split(/[،,]/).map(value => value.trim()).filter(Boolean);
      if (latitude === null || longitude === null) { setNotice("انتشار مقصد بدون مختصات دقیق جغرافیایی مجاز نیست."); return; }
      if (!destination.image.trim() || !isHttpUrl(destination.image.trim())) { setNotice("برای انتشار عمومی، تصویر معتبر مقصد الزامی است."); return; }
      if (!seasons.length) { setNotice("برای انتشار مقصد، فصل‌های مناسب بازدید را مشخص کن."); return; }
      if (visitDuration === null) { setNotice("مدت زمان پیشنهادی بازدید را پیش از انتشار وارد کن."); return; }
      if (!destination.accessNotes.trim() || !destination.safetyNotes.trim()) { setNotice("راهنمای دسترسی و نکات ایمنی باید پیش از انتشار تکمیل شوند."); return; }
      if (!officialSourceUrl) { setNotice("منبع رسمی مقصد برای انتشار الزامی است."); return; }
    }
    if (destination.verificationStatus === "verified" && !officialSourceUrl) {
      setNotice("برای ثبت مقصد به‌عنوان تأییدشده، نشانی منبع رسمی الزامی است."); return;
    }
    setSaving(true); setNotice("");
    try {
      const current = destinationId ? destinations.find(item => item.id === destinationId) : undefined;
      const payload = {
        name: destination.name.trim(), slug: current?.slug || slugFor(destination.name),
        province: destination.province.trim(), region: destination.region,
        summary: destination.description.trim().slice(0, 300) || null,
        description: destination.description.trim() || null,
        cover_image_url: destination.image.trim() || null,
        best_seasons: destination.seasons.split(/[،,]/).map(value => value.trim()).filter(Boolean),
        difficulty: destination.difficulty.trim() || null,
        latitude, longitude, visit_duration_minutes: visitDuration,
        verification_status: destination.verificationStatus,
        official_source_url: officialSourceUrl || null,
        source_verified_at: destination.verificationStatus === "verified"
          ? (current?.verification_status === "verified" && current.official_source_url === officialSourceUrl ? current.source_verified_at : new Date().toISOString())
          : null,
        access_notes: destination.accessNotes.trim() || null,
        safety_notes: destination.safetyNotes.trim() || null,
        tags: destination.tags.split(/[،,]/).map(value => value.trim()).filter(Boolean).slice(0, 20),
        status: destination.status, is_demo: false
      };
      const result = destinationId
        ? await supabase.from("destinations").update(payload).eq("id", destinationId).select("id").single()
        : await supabase.from("destinations").insert(payload).select("id").single();
      if (result.error) throw result.error;
      if (!result.data?.id) throw new Error("رکورد مقصد ذخیره نشد یا مجوز ویرایش آن وجود ندارد.");
      setDestinationId(null); setDestination({ name: "", province: "", region: "مرکز", description: "", image: "", seasons: "بهار، پاییز", difficulty: "easy", status: "draft", verificationStatus: "unverified", officialSourceUrl: "", latitude: "", longitude: "", visitDuration: "", accessNotes: "", safetyNotes: "", tags: "" });
      setNotice("مقصد در دیتابیس ذخیره شد."); await load();
    } catch (error) { setNotice("ذخیره مقصد انجام نشد: " + errorText(error)); }
    finally { setSaving(false); }
  };

  const archive = async (table: "products" | "destinations", id: string) => {
    if (!supabase || !window.confirm("این مورد بایگانی شود؟ از فهرست عمومی خارج می‌شود اما سابقه آن در دیتابیس باقی می‌ماند.")) return;
    setSaving(true); setNotice("");
    try {
      const { data, error } = await supabase.from(table).update({ status: "archived" }).eq("id", id).select("id").single();
      if (error) throw error;
      if (!data?.id) throw new Error("هیچ رکوردی بایگانی نشد؛ ممکن است رکورد حذف شده یا مجوز تغییر آن وجود نداشته باشد.");
      setNotice("مورد با موفقیت بایگانی شد.");
      await load();
    } catch (error) {
      setNotice("بایگانی انجام نشد: " + errorText(error));
    } finally {
      setSaving(false);
    }
  };

  return <section className="admin-catalog">
    <div className="admin-catalog-head"><div><h3>مدیریت اطلاعات سرور</h3><p>این بخش مستقیماً با Supabase کار می‌کند؛ رکوردها در دیتابیس مرکزی ذخیره می‌شوند، نه فقط در مرورگر.</p></div><button className="admin-secondary" type="button" onClick={() => void load()} disabled={loading || saving}>بازخوانی اطلاعات</button></div>
    <section className="admin-unified-search" aria-label="جست‌وجوی یکپارچه مدیریت">
      <label className="admin-field"><span>جست‌وجوی یکپارچه در محصولات، مقصدها و صفحات محتوا</span><input type="search" value={unifiedSearch} onChange={event=>setUnifiedSearch(event.target.value)} placeholder="نام کالا، برند، استان، مقصد یا عنوان صفحه…"/></label>
      {unifiedQuery.length===1 && <p role="status">برای جست‌وجوی دقیق‌تر حداقل دو نویسه وارد کن.</p>}
      {unifiedQuery.length>=2 && <div className="admin-unified-results" role="status"><b>{unifiedResults.length.toLocaleString("fa-IR")} نتیجه (حداکثر ۴۰ مورد)</b>{unifiedResults.length===0 ? <p>در محصولات، مقصدها و صفحات محتوا نتیجه‌ای پیدا نشد.</p> : unifiedResults.map(item=><div className="admin-unified-result" key={item.kind+":"+item.id}><span className="admin-unified-kind">{item.kind==="product"?"محصول":item.kind==="destination"?"مقصد":"صفحه محتوا"}</span><div><b>{item.title}</b><small>{item.detail||"بدون توضیح تکمیلی"} · {item.status==="published"?"منتشرشده":item.status==="draft"?"پیش‌نویس":item.status}</small></div>{item.kind==="product" && <button className="admin-secondary" type="button" onClick={()=>{setSection("products");setProductSearch(item.title);}}>رفتن به محصول</button>}{item.kind==="destination" && <button className="admin-secondary" type="button" onClick={()=>{setSection("destinations");setDestinationSearch(item.title);}}>رفتن به مقصد</button>}</div>)}</div>}
    </section>

    <section className="admin-csv-import">
      <div className="admin-csv-import-head"><div><h4>ورود گروهی از فایل CSV</h4><p>برای ثبت تعداد زیادی محصول یا مقصد، ابتدا فایل را پیش‌نمایش و اعتبارسنجی کن. تا زمان تأیید نهایی هیچ رکوردی ثبت نمی‌شود.</p></div><button type="button" className="admin-secondary" onClick={downloadCatalogTemplate}>دریافت قالب CSV</button></div>
      <div className="admin-csv-import-controls">
        <label className="admin-field"><span>نوع اطلاعات</span><select value={catalogImportKind} onChange={event=>{setCatalogImportKind(event.target.value as CatalogImportKind);setCatalogImportRows([]);setCatalogImportFileName("");}}><option value="products">محصولات</option><option value="destinations">مقصدهای گردشگری</option></select></label>
        <label className="admin-field"><span>انتخاب فایل CSV (حداکثر ۵ مگابایت و ۵۰۰ ردیف)</span><input type="file" accept=".csv,text/csv" onChange={event=>void handleCatalogCsv(event.target.files?.[0])}/></label>
      </div>
      {catalogImportFileName && <div className="admin-csv-import-summary"><b>{catalogImportFileName}</b><span>{catalogImportRows.length.toLocaleString("fa-IR")} ردیف</span><span>{catalogImportRows.filter(row=>row.valid).length.toLocaleString("fa-IR")} معتبر</span><span>{catalogImportRows.filter(row=>!row.valid).length.toLocaleString("fa-IR")} دارای خطا</span></div>}
      {catalogImportRows.length>0 && <div className="admin-csv-import-preview"><div className="admin-csv-import-preview-head"><b>پیش‌نمایش داده‌ها</b><small>فقط ۱۰ ردیف نخست نمایش داده می‌شود.</small></div><div className="admin-csv-import-table"><table><thead><tr><th>ردیف</th><th>نام</th><th>وضعیت بررسی</th><th>جزئیات</th></tr></thead><tbody>{catalogImportRows.slice(0,10).map(row=><tr key={row.line}><td>{row.line}</td><td>{row.name||"—"}</td><td>{row.valid?"معتبر":"خطادار"}</td><td>{row.error||"آماده ثبت"}</td></tr>)}</tbody></table></div><button type="button" className="admin-primary" onClick={()=>void importCatalogCsv()} disabled={saving||catalogImportRows.some(row=>!row.valid)}>{saving?"در حال ثبت…": "ثبت "+catalogImportRows.length.toLocaleString("fa-IR")+" ردیف در دیتابیس"}</button></div>}
      <small className="admin-csv-import-note">قالب CSV از همین بخش دریافت می‌شود. ستون‌های الزامی محصول: name، category، price_toman، image_url. تصویر هر محصول باید پیش از ثبت، در کتابخانه رسانه یا یک نشانی مستقیم معتبر آماده باشد. ستون‌های الزامی مقصد: name، province. مقصد منتشرشده باید منبع رسمی تأییدشده داشته باشد. ردیف تکراری یا نامعتبر مانع ثبت کل فایل می‌شود.</small>
    </section>
    <div className="admin-tabs" role="tablist">
      <button type="button" className={section === "products" ? "active" : ""} onClick={() => setSection("products")}>محصولات سرور ({products.length})</button>
      <button type="button" className={section === "destinations" ? "active" : ""} onClick={() => setSection("destinations")}>مقصدهای سرور ({destinations.length})</button>
    </div>
    {section === "products" && <>
      <form className="admin-product-form" onSubmit={saveProduct}>
        <label className="admin-field"><span>نام محصول</span><input value={product.name} onChange={e => setProduct(v => ({...v,name:e.target.value}))} required/></label>
        <label className="admin-field"><span>دسته‌بندی</span><input value={product.category} onChange={e => setProduct(v => ({...v,category:e.target.value}))} required/></label>
        <label className="admin-field"><span>قیمت (تومان)</span><input type="number" min="0" step="1" value={product.price} onChange={e => setProduct(v => ({...v,price:e.target.value}))} required/></label>
        <label className="admin-field"><span>قیمت قبل از تخفیف (تومان، اختیاری)</span><input type="number" min="0" step="1" value={product.compareAtPrice} onChange={e => setProduct(v => ({...v,compareAtPrice:e.target.value}))}/><small>اگر وارد شود باید حداقل برابر قیمت فروش باشد.</small></label>
        <label className="admin-field"><span>برند سازنده</span><input value={product.brand} onChange={e => setProduct(v => ({...v,brand:e.target.value}))} placeholder="نام برند"/></label>
        <label className="admin-field"><span>کد کالا / SKU</span><input value={product.sku} onChange={e => setProduct(v => ({...v,sku:e.target.value}))} placeholder="مثلاً KJ-TENT-001"/></label>
        <label className="admin-field"><span>بارکد (اختیاری)</span><input value={product.barcode} onChange={e => setProduct(v => ({...v,barcode:e.target.value}))}/></label>
        <label className="admin-field"><span>واحد فروش</span><input value={product.unit} onChange={e => setProduct(v => ({...v,unit:e.target.value}))} placeholder="عدد، بسته، متر…"/></label>
        <label className="admin-field"><span>آستانه هشدار کمبود موجودی</span><input type="number" min="0" max="100000" step="1" value={product.lowStockThreshold} onChange={e => setProduct(v => ({...v,lowStockThreshold:e.target.value}))}/></label>
        <label className="admin-field"><span>هزینه پایه ارسال این محصول (تومان)</span><input type="number" min="0" max="1000000000" step="1000" value={product.shippingFee} onChange={e => setProduct(v => ({...v,shippingFee:e.target.value}))} required/><small>این مبلغ یک‌بار برای این محصول در سفارش محاسبه می‌شود؛ صفر یعنی رایگان.</small></label>
        <label className="admin-field"><span>هزینه هر عدد اضافه از همین محصول (تومان)</span><input type="number" min="0" max="1000000000" step="1000" value={product.shippingAdditionalUnitFee} onChange={e => setProduct(v => ({...v,shippingAdditionalUnitFee:e.target.value}))} required/><small>برای تعداد بیشتر از یک عدد، این مبلغ به‌ازای هر واحد اضافه می‌شود.</small></label>
        <label className="admin-field"><span>وضعیت انتشار</span><select value={product.status} onChange={e => setProduct(v => ({...v,status:e.target.value}))}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option></select></label>
        <label className="admin-field admin-product-image-field"><span>انتخاب تصویر از کتابخانه رسانه</span><select value={mediaAssets.some(asset=>asset.public_url===product.image)?product.image:""} onChange={e=>setProduct(v=>({...v,image:e.target.value}))}><option value="">انتخاب رسانه بارگذاری‌شده…</option>{mediaAssets.map(asset=><option key={asset.id} value={asset.public_url}>{asset.file_name}</option>)}</select></label>
        <label className="admin-field admin-product-image-field"><span>بارگذاری تصویر محصول</span><input type="file" accept="image/png,image/jpeg,image/webp,image/avif" disabled={uploadingProductImage || saving} onChange={e => { const file = e.currentTarget.files?.[0]; void handleProductImageUpload(file); e.currentTarget.value = ""; }}/><small>JPG، PNG، WebP یا AVIF · حداکثر ۸ مگابایت · تصویر در کتابخانه رسانه ذخیره می‌شود. {uploadingProductImage ? "در حال بارگذاری تصویر…" : ""}</small></label>
        <label className="admin-field admin-product-image-field"><span>نشانی تصویر (الزامی)</span><input type="url" value={product.image} onChange={e => setProduct(v => ({...v,image:e.target.value}))} placeholder="https://..." required/><small>برای ثبت یا انتشار هر محصول، تصویر معتبر الزامی است.</small></label>
        {product.image && <img className="admin-image-preview" src={product.image} alt="پیش‌نمایش تصویر محصول"/>}
        <label className="admin-field admin-product-image-field"><span>توضیحات</span><textarea rows={3} value={product.description} onChange={e => setProduct(v => ({...v,description:e.target.value}))}/></label>
        <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={saving}>{saving ? "در حال ذخیره…" : productId ? "ذخیره ویرایش محصول" : "ثبت محصول در دیتابیس"}</button><button className="admin-secondary" type="button" onClick={() => {setProductId(null);setProduct({name:"",category:"تجهیزات سفر",price:"0",compareAtPrice:"",shippingFee:"0",shippingAdditionalUnitFee:"0",sku:"",brand:"",barcode:"",unit:"عدد",lowStockThreshold:"5",description:"",image:"",status:"draft"});}}>پاک‌کردن فرم</button></div>
      </form>
      <div className="admin-catalog-filters">
        <label className="admin-field"><span>جست‌وجوی محصول</span><input type="search" value={productSearch} onChange={e => { setProductSearch(e.target.value); setVisibleProductCount(50); }} placeholder="نام، برند، SKU یا بارکد…"/></label>
        <label className="admin-field"><span>فیلتر وضعیت</span><select value={productStatusFilter} onChange={e => { setProductStatusFilter(e.target.value); setVisibleProductCount(50); }}><option value="all">همه وضعیت‌ها</option><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option><option value="archived">بایگانی‌شده</option></select></label>
        <p className="admin-catalog-result-count">نمایش {visibleProducts.length.toLocaleString("fa-IR")} از {filteredProducts.length.toLocaleString("fa-IR")} نتیجه · {products.length.toLocaleString("fa-IR")} رکورد بارگذاری‌شده{productHasMore ? " · داده‌های بیشتری موجود است" : ""}</p>
      </div>
      <section className="admin-bulk-media-tools" aria-label="مدیریت گروهی تصاویر محصولات">
        <div><b>مدیریت گروهی تصاویر</b><small>محصول‌ها را انتخاب کن و یک تصویر از کتابخانه به گالری همه آن‌ها اضافه کن؛ تصاویر قبلی حذف نمی‌شوند.</small></div>
        <label className="admin-field"><span>تصویر موردنظر</span><select value={bulkMediaUrl} onChange={event=>setBulkMediaUrl(event.target.value)}><option value="">انتخاب تصویر از کتابخانه…</option>{mediaAssets.map(asset=><option key={asset.id} value={asset.public_url}>{asset.file_name}</option>)}</select></label>
        <div className="admin-bulk-media-actions"><span>{selectedProductIds.length.toLocaleString("fa-IR")} محصول انتخاب شده</span><button type="button" className="admin-secondary" onClick={selectVisibleProducts} disabled={!visibleProducts.length}>انتخاب نتایج قابل‌مشاهده</button><button type="button" className="admin-secondary" onClick={clearProductSelection} disabled={!selectedProductIds.length}>لغو انتخاب</button><button type="button" className="admin-action" onClick={()=>void attachMediaToSelectedProducts()} disabled={saving||!selectedProductIds.length||!bulkMediaUrl}>افزودن تصویر به محصولات منتخب</button></div>
      </section>
      <section className="admin-bulk-media-tools" aria-label="ویرایش گروهی مشخصات محصولات">
        <div><b>ویرایش گروهی مشخصات و اطلاعات فنی</b><small>فقط فیلدهای پرشده تغییر می‌کنند. حداکثر ۳۰ مشخصه؛ هر خط با قالب «عنوان: مقدار» یا «عنوان： مقدار». مشخصات هم‌نام به‌روزرسانی و ترتیب ورودی حفظ می‌شود.</small></div>
        <div className="admin-product-form">
          <label className="admin-field"><span>برند (خالی = بدون تغییر)</span><input value={bulkBrand} onChange={event=>setBulkBrand(event.target.value)} maxLength={100} placeholder="مثلاً Naturehike"/></label>
          <label className="admin-field"><span>دسته‌بندی (خالی = بدون تغییر)</span><input value={bulkCategory} onChange={event=>setBulkCategory(event.target.value)} maxLength={100} placeholder="مثلاً چادر و سرپناه"/></label>
          <label className="admin-field"><span>واحد فروش (خالی = بدون تغییر)</span><input value={bulkUnit} onChange={event=>setBulkUnit(event.target.value)} maxLength={30} placeholder="عدد، بسته، متر…"/></label>
          <label className="admin-field"><span>آستانه هشدار موجودی (خالی = بدون تغییر)</span><input type="number" min="0" max="100000" step="1" value={bulkLowStock} onChange={event=>setBulkLowStock(event.target.value)} placeholder="مثلاً ۵"/></label>
          <label className="admin-field"><span>وضعیت محصول</span><select value={bulkStatus} onChange={event=>setBulkStatus(event.target.value)}><option value="">بدون تغییر</option><option value="draft">پیش‌نویس</option><option value="published">انتشار</option></select></label>
          <label className="admin-field"><span>مشخصات فنی مشترک</span><textarea rows={3} maxLength={12000} value={bulkSpecifications} onChange={event=>setBulkSpecifications(event.target.value)} placeholder={"جنس بدنه: آلومینیوم\nظرفیت: ۴ نفر\nوزن: ۲.۵ کیلوگرم"}/><small>{bulkSpecifications.length.toLocaleString("fa-IR")} از ۱۲٬۰۰۰ نویسه</small></label>
        </div>
        <div className="admin-bulk-media-actions"><span>اعمال روی {selectedProductIds.length.toLocaleString("fa-IR")} محصول منتخب</span><button type="button" className="admin-action" onClick={()=>void updateSelectedProductMetadata()} disabled={saving||!selectedProductIds.length}>ذخیره گروهی مشخصات</button></div>
      </section>
      <div className="admin-product-list">{visibleProducts.map(item => <article className="admin-product-row" key={item.id}><label className="admin-product-select"><input type="checkbox" checked={selectedProductIds.includes(item.id)} onChange={event=>toggleProductSelection(item.id,event.target.checked)}/><span className="sr-only">انتخاب {item.name}</span></label>{item.gallery_urls?.[0] && <img src={item.gallery_urls[0]} alt="" loading="lazy" decoding="async"/>}<div><b>{item.name}</b><small>{item.brand || "بدون برند"} · {item.sku || "بدون SKU"} · {new Intl.NumberFormat("fa-IR").format(Number(item.price_toman))} تومان · {item.status} · {item.is_demo ? "نمونه" : "داده سرور"} · {item.gallery_urls?.length ? "دارای تصویر" : "بدون تصویر · نیازمند تکمیل"}</small></div><button className="admin-secondary" type="button" onClick={() => {setProductId(item.id);setProduct({name:item.name,category:item.categories?.name || "تجهیزات سفر",price:String(item.price_toman),compareAtPrice:item.compare_at_price_toman===null?"":String(item.compare_at_price_toman),shippingFee:String(item.shipping_fee_toman ?? 0),shippingAdditionalUnitFee:String(item.shipping_additional_unit_toman ?? 0),sku:item.sku || "",brand:item.brand || "",barcode:item.barcode || "",unit:item.unit || "عدد",lowStockThreshold:String(item.low_stock_threshold ?? 5),description:item.description || "",image:item.gallery_urls?.[0] || "",status:item.status});}}>ویرایش</button><button className="admin-secondary danger" type="button" onClick={() => void archive("products",item.id)}>بایگانی</button></article>)}{filteredProducts.length===0 && <p className="admin-catalog-empty" role="status">{products.length===0 ? "هنوز محصولی ثبت نشده است." : "محصولی با این جست‌وجو و فیلتر پیدا نشد."}</p>}</div>{visibleProducts.length<filteredProducts.length&&<button type="button" className="admin-secondary" onClick={()=>setVisibleProductCount(value=>value+50)}>نمایش ۵۰ محصول بیشتر</button>}{productHasMore&&<button type="button" className="admin-secondary" onClick={()=>void loadMoreProducts()} disabled={loadingMoreProducts}>{loadingMoreProducts?"در حال بارگذاری…":"بارگذاری ۱۰۰ محصول بعدی"}</button>}
    </>}
    {section === "destinations" && <>
      <form className="admin-product-form" onSubmit={saveDestination}>
        <label className="admin-field"><span>نام مقصد</span><input value={destination.name} onChange={e => setDestination(v => ({...v,name:e.target.value}))} required/></label>
        <label className="admin-field"><span>استان</span><input value={destination.province} onChange={e => setDestination(v => ({...v,province:e.target.value}))} required/></label>
        <label className="admin-field"><span>منطقه</span><select value={destination.region} onChange={e => setDestination(v => ({...v,region:e.target.value}))}><option>شمال</option><option>غرب</option><option>مرکز</option><option>جنوب</option><option>شرق</option><option>شمال‌غرب</option></select></label>
        <label className="admin-field"><span>بهترین فصل‌ها</span><input value={destination.seasons} onChange={e => setDestination(v => ({...v,seasons:e.target.value}))}/></label>
        <label className="admin-field"><span>سطح دشواری</span><select value={destination.difficulty} onChange={e => setDestination(v => ({...v,difficulty:e.target.value}))}><option value="easy">آسان</option><option value="moderate">متوسط</option><option value="hard">سخت</option><option value="technical">فنی</option></select></label>
        <label className="admin-field"><span>وضعیت انتشار</span><select value={destination.status} onChange={e => setDestination(v => ({...v,status:e.target.value}))}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option></select></label>
        <label className="admin-field"><span>وضعیت بررسی و اعتبار منبع</span><select value={destination.verificationStatus} onChange={e => setDestination(v => ({...v,verificationStatus:e.target.value}))}><option value="unverified">بررسی‌نشده</option><option value="in_review">در حال بررسی</option><option value="verified">تأییدشده</option><option value="rejected">ردشده</option></select><small>فقط مقصدهای منتشرشده و تأییدشده در سایت عمومی نمایش داده می‌شوند.</small></label>
        <label className="admin-field"><span>منبع رسمی اطلاعات (URL)</span><input type="url" value={destination.officialSourceUrl} onChange={e => setDestination(v => ({...v,officialSourceUrl:e.target.value}))} placeholder="https://..."/></label>
        <label className="admin-field"><span>مدت بازدید پیشنهادی (دقیقه)</span><input type="number" min="1" max="10080" step="1" value={destination.visitDuration} onChange={e => setDestination(v => ({...v,visitDuration:e.target.value}))}/></label>
        <label className="admin-field"><span>عرض جغرافیایی (Latitude)</span><input type="number" min="-90" max="90" step="0.000001" value={destination.latitude} onChange={e => setDestination(v => ({...v,latitude:e.target.value}))}/></label>
        <label className="admin-field"><span>طول جغرافیایی (Longitude)</span><input type="number" min="-180" max="180" step="0.000001" value={destination.longitude} onChange={e => setDestination(v => ({...v,longitude:e.target.value}))}/></label>
        <label className="admin-field"><span>دسته‌ها و برچسب‌ها</span><input value={destination.tags} onChange={e => setDestination(v => ({...v,tags:e.target.value}))} placeholder="طبیعت‌گردی، آبشار، کوهستان"/></label>
        <label className="admin-field admin-product-image-field"><span>نکات مسیر و دسترسی</span><textarea rows={3} value={destination.accessNotes} onChange={e => setDestination(v => ({...v,accessNotes:e.target.value}))}/></label>
        <label className="admin-field admin-product-image-field"><span>نکات ایمنی و محدودیت‌ها</span><textarea rows={3} value={destination.safetyNotes} onChange={e => setDestination(v => ({...v,safetyNotes:e.target.value}))}/></label>
        <label className="admin-field admin-product-image-field"><span>انتخاب تصویر از کتابخانه رسانه</span><select value={mediaAssets.some(asset=>asset.public_url===destination.image)?destination.image:""} onChange={e=>setDestination(v=>({...v,image:e.target.value}))}><option value="">انتخاب رسانه بارگذاری‌شده…</option>{mediaAssets.map(asset=><option key={asset.id} value={asset.public_url}>{asset.file_name}</option>)}</select></label>
        <label className="admin-field admin-product-image-field"><span>نشانی تصویر (اختیاری)</span><input type="url" value={destination.image} onChange={e => setDestination(v => ({...v,image:e.target.value}))} placeholder="https://..."/></label>
        {destination.image && <img className="admin-image-preview" src={destination.image} alt="پیش‌نمایش تصویر مقصد"/>}
        <label className="admin-field admin-product-image-field"><span>توضیحات</span><textarea rows={3} value={destination.description} onChange={e => setDestination(v => ({...v,description:e.target.value}))}/></label>
        <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={saving}>{saving ? "در حال ذخیره…" : destinationId ? "ذخیره ویرایش مقصد" : "ثبت مقصد در دیتابیس"}</button><button className="admin-secondary" type="button" onClick={() => {setDestinationId(null);setDestination({name:"",province:"",region:"مرکز",description:"",image:"",seasons:"بهار، پاییز",difficulty:"easy",status:"draft",verificationStatus:"unverified",officialSourceUrl:"",latitude:"",longitude:"",visitDuration:"",accessNotes:"",safetyNotes:"",tags:""});}}>پاک‌کردن فرم</button></div>
      </form>
      <div className="admin-catalog-filters admin-destination-filters">
        <label className="admin-field"><span>جست‌وجوی مقصد</span><input type="search" value={destinationSearch} onChange={e => { setDestinationSearch(e.target.value); setVisibleDestinationCount(50); }} placeholder="نام مقصد، استان یا برچسب…"/></label>
        <label className="admin-field"><span>وضعیت انتشار</span><select value={destinationStatusFilter} onChange={e => { setDestinationStatusFilter(e.target.value); setVisibleDestinationCount(50); }}><option value="all">همه وضعیت‌ها</option><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option><option value="archived">بایگانی‌شده</option></select></label>
        <label className="admin-field"><span>اعتبارسنجی منبع</span><select value={destinationVerificationFilter} onChange={e => { setDestinationVerificationFilter(e.target.value); setVisibleDestinationCount(50); }}><option value="all">همه وضعیت‌ها</option><option value="unverified">بررسی‌نشده</option><option value="in_review">در حال بررسی</option><option value="verified">تأییدشده</option><option value="rejected">ردشده</option></select></label>
        <p className="admin-catalog-result-count">نمایش {visibleDestinations.length.toLocaleString("fa-IR")} از {filteredDestinations.length.toLocaleString("fa-IR")} نتیجه · {destinations.length.toLocaleString("fa-IR")} رکورد بارگذاری‌شده{destinationHasMore ? " · داده‌های بیشتری موجود است" : ""}</p>
      </div>
      <div className="admin-product-list">{visibleDestinations.map(item => <article className="admin-product-row" key={item.id}>{item.cover_image_url && <img src={item.cover_image_url} alt="" loading="lazy" decoding="async"/>}<div><b>{item.name}</b><small>{item.province} · {item.status} · {item.verification_status === "verified" ? "منبع تأییدشده" : item.verification_status === "in_review" ? "در حال بررسی" : item.verification_status === "rejected" ? "ردشده" : "بررسی‌نشده"}{item.source_verified_at ? " · بررسی: " + new Date(item.source_verified_at).toLocaleDateString("fa-IR") : ""} · {item.is_demo ? "نمونه" : "داده سرور"}</small></div><button className="admin-secondary" type="button" onClick={() => {setDestinationId(item.id);setDestination({name:item.name,province:item.province,region:item.region || "مرکز",description:item.description || "",image:item.cover_image_url || "",seasons:item.best_seasons?.join("، ") || "",difficulty:item.difficulty || "easy",status:item.status,verificationStatus:item.verification_status || "unverified",officialSourceUrl:item.official_source_url || "",latitude:item.latitude===null?"":String(item.latitude),longitude:item.longitude===null?"":String(item.longitude),visitDuration:item.visit_duration_minutes===null?"":String(item.visit_duration_minutes),accessNotes:item.access_notes || "",safetyNotes:item.safety_notes || "",tags:item.tags?.join("، ") || ""});}}>ویرایش</button><button className="admin-secondary danger" type="button" onClick={() => void archive("destinations",item.id)}>بایگانی</button></article>)}{filteredDestinations.length===0 && <p className="admin-catalog-empty" role="status">{destinations.length===0 ? "هنوز مقصدی ثبت نشده است." : "مقصدی با این جست‌وجو و فیلتر پیدا نشد."}</p>}</div>{visibleDestinations.length<filteredDestinations.length&&<button type="button" className="admin-secondary" onClick={()=>setVisibleDestinationCount(value=>value+50)}>نمایش ۵۰ مقصد بیشتر</button>}{destinationHasMore&&<button type="button" className="admin-secondary" onClick={()=>void loadMoreDestinations()} disabled={loadingMoreDestinations}>{loadingMoreDestinations?"در حال بارگذاری…":"بارگذاری ۱۰۰ مقصد بعدی"}</button>}
    </>}
    {loading && <p className="admin-save-note">در حال دریافت اطلاعات از دیتابیس…</p>}
    {notice && <p className="admin-inline-notice" role="status">{notice}</p>}
    <p className="admin-save-note">رکوردهای جدید به‌صورت پیش‌نویس و بررسی‌نشده ثبت می‌شوند. برای نمایش عمومی، منبع رسمی را وارد کن، وضعیت بررسی را «تأییدشده» و وضعیت انتشار را «منتشرشده» قرار بده. مختصات باید به‌صورت جفت ثبت شوند. بایگانی، حذف دائمی نیست.</p>
  </section>;
}
