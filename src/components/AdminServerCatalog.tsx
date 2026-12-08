import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { listMediaAssets } from "../lib/adminData";

type ProductRow = {
  id: string; name: string; slug: string; description: string | null;
  price_toman: number; shipping_fee_toman: number; shipping_additional_unit_toman: number; status: string; is_demo: boolean; gallery_urls: string[];
  category_id: string | null; updated_at: string;
  categories?: { name?: string } | null;
};
type MediaAsset = {id:string;file_name:string;public_url:string;mime_type:string|null};
type DestinationRow = {
  id: string; name: string; slug: string; province: string; region: string | null;
  description: string | null; cover_image_url: string | null; status: string;
  is_demo: boolean; best_seasons: string[]; difficulty: string | null;
  updated_at: string;
};
const slugFor = (value: string) => {
  const latin = value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (latin) return latin;
  const encoded = Array.from(value.trim()).map(char => (char.codePointAt(0) || 0).toString(16)).join("-");
  return "fa-" + encoded.slice(0, 180);
};
const errorText = (error: unknown) => error instanceof Error ? error.message : "خطای نامشخص";

export default function AdminServerCatalog() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [destinations, setDestinations] = useState<DestinationRow[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [section, setSection] = useState<"products" | "destinations">("products");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [product, setProduct] = useState({ name: "", category: "تجهیزات سفر", price: "0", shippingFee: "", shippingAdditionalUnitFee: "0", description: "", image: "", status: "draft" });
  const [destination, setDestination] = useState({ name: "", province: "", region: "مرکز", description: "", image: "", seasons: "بهار، پاییز", difficulty: "easy", status: "draft" });

  const load = useCallback(async () => {
    if (!supabase) { setNotice("اتصال پایگاه داده در این نسخه تنظیم نشده است."); setLoading(false); return; }
    setLoading(true);
    try {
      const [p, d, media] = await Promise.all([
        supabase.from("products").select("id,name,slug,description,price_toman,shipping_fee_toman,shipping_additional_unit_toman,status,is_demo,gallery_urls,category_id,updated_at,categories(name)").order("updated_at", { ascending: false }),
        supabase.from("destinations").select("id,name,slug,province,region,description,cover_image_url,status,is_demo,best_seasons,difficulty,updated_at").order("updated_at", { ascending: false }),
        listMediaAssets().catch(() => [])
      ]);
      setMediaAssets(media as MediaAsset[]);
      if (p.error || d.error) setNotice("دریافت اطلاعات ناموفق بود: " + (p.error?.message || d.error?.message));
      else { setProducts((p.data ?? []) as ProductRow[]); setDestinations((d.data ?? []) as DestinationRow[]); setNotice(""); }
    } catch (error) {
      setNotice("دریافت اطلاعات ناموفق بود: " + errorText(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    const price = Math.round(Number(product.price));
    const shippingFee = Math.round(Number(product.shippingFee));
    const shippingAdditionalUnitFee = Math.round(Number(product.shippingAdditionalUnitFee));
    if (!product.name.trim() || !Number.isSafeInteger(price) || price < 0) { setNotice("نام محصول و قیمت معتبر را وارد کن."); return; }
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
        description: product.description.trim() || null, price_toman: price,
        shipping_fee_toman: shippingFee, shipping_additional_unit_toman: shippingAdditionalUnitFee,
        category_id: category.id, status: product.status, is_demo: false,
        gallery_urls: product.image.trim() ? [product.image.trim()] : [],
        published_at: product.status === "published" ? new Date().toISOString() : null
      };
      const query = productId
        ? supabase.from("products").update(payload).eq("id", productId)
        : supabase.from("products").insert(payload);
      const { error } = await query;
      if (error) throw error;
      setProductId(null); setProduct({ name: "", category: "تجهیزات سفر", price: "0", shippingFee: "0", shippingAdditionalUnitFee: "0", description: "", image: "", status: "draft" });
      setNotice("محصول در دیتابیس ذخیره شد."); await load();
    } catch (error) { setNotice("ذخیره محصول انجام نشد: " + errorText(error)); }
    finally { setSaving(false); }
  };

  const saveDestination = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || saving) return;
    if (!destination.name.trim() || !destination.province.trim()) { setNotice("نام مقصد و استان الزامی است."); return; }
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
        status: destination.status, is_demo: false
      };
      const query = destinationId
        ? supabase.from("destinations").update(payload).eq("id", destinationId)
        : supabase.from("destinations").insert(payload);
      const { error } = await query;
      if (error) throw error;
      setDestinationId(null); setDestination({ name: "", province: "", region: "مرکز", description: "", image: "", seasons: "بهار، پاییز", difficulty: "سبک", status: "draft" });
      setNotice("مقصد در دیتابیس ذخیره شد."); await load();
    } catch (error) { setNotice("ذخیره مقصد انجام نشد: " + errorText(error)); }
    finally { setSaving(false); }
  };

  const archive = async (table: "products" | "destinations", id: string) => {
    if (!supabase || !window.confirm("این مورد بایگانی شود؟ از فهرست عمومی خارج می‌شود اما سابقه آن در دیتابیس باقی می‌ماند.")) return;
    setSaving(true); setNotice("");
    try {
      const { error } = await supabase.from(table).update({ status: "archived" }).eq("id", id);
      if (error) throw error;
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
    <div className="admin-tabs" role="tablist">
      <button type="button" className={section === "products" ? "active" : ""} onClick={() => setSection("products")}>محصولات سرور ({products.length})</button>
      <button type="button" className={section === "destinations" ? "active" : ""} onClick={() => setSection("destinations")}>مقصدهای سرور ({destinations.length})</button>
    </div>
    {section === "products" && <>
      <form className="admin-product-form" onSubmit={saveProduct}>
        <label className="admin-field"><span>نام محصول</span><input value={product.name} onChange={e => setProduct(v => ({...v,name:e.target.value}))} required/></label>
        <label className="admin-field"><span>دسته‌بندی</span><input value={product.category} onChange={e => setProduct(v => ({...v,category:e.target.value}))} required/></label>
        <label className="admin-field"><span>قیمت (تومان)</span><input type="number" min="0" step="1" value={product.price} onChange={e => setProduct(v => ({...v,price:e.target.value}))} required/></label>
        <label className="admin-field"><span>هزینه پایه ارسال این محصول (تومان)</span><input type="number" min="0" max="1000000000" step="1000" value={product.shippingFee} onChange={e => setProduct(v => ({...v,shippingFee:e.target.value}))} required/><small>این مبلغ یک‌بار برای این محصول در سفارش محاسبه می‌شود؛ صفر یعنی رایگان.</small></label>
        <label className="admin-field"><span>هزینه هر عدد اضافه از همین محصول (تومان)</span><input type="number" min="0" max="1000000000" step="1000" value={product.shippingAdditionalUnitFee} onChange={e => setProduct(v => ({...v,shippingAdditionalUnitFee:e.target.value}))} required/><small>برای تعداد بیشتر از یک عدد، این مبلغ به‌ازای هر واحد اضافه می‌شود.</small></label>
        <label className="admin-field"><span>وضعیت انتشار</span><select value={product.status} onChange={e => setProduct(v => ({...v,status:e.target.value}))}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option></select></label>
        <label className="admin-field admin-product-image-field"><span>انتخاب تصویر از کتابخانه رسانه</span><select value={mediaAssets.some(asset=>asset.public_url===product.image)?product.image:""} onChange={e=>setProduct(v=>({...v,image:e.target.value}))}><option value="">انتخاب رسانه بارگذاری‌شده…</option>{mediaAssets.map(asset=><option key={asset.id} value={asset.public_url}>{asset.file_name}</option>)}</select></label>
        <label className="admin-field admin-product-image-field"><span>نشانی تصویر (اختیاری)</span><input type="url" value={product.image} onChange={e => setProduct(v => ({...v,image:e.target.value}))} placeholder="https://..."/></label>
        {product.image && <img className="admin-image-preview" src={product.image} alt="پیش‌نمایش تصویر محصول"/>}
        <label className="admin-field admin-product-image-field"><span>توضیحات</span><textarea rows={3} value={product.description} onChange={e => setProduct(v => ({...v,description:e.target.value}))}/></label>
        <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={saving}>{saving ? "در حال ذخیره…" : productId ? "ذخیره ویرایش محصول" : "ثبت محصول در دیتابیس"}</button><button className="admin-secondary" type="button" onClick={() => {setProductId(null);setProduct({name:"",category:"تجهیزات سفر",price:"0",shippingFee:"0",shippingAdditionalUnitFee:"0",description:"",image:"",status:"draft"});}}>پاک‌کردن فرم</button></div>
      </form>
      <div className="admin-product-list">{products.map(item => <article className="admin-product-row" key={item.id}>{item.gallery_urls?.[0] && <img src={item.gallery_urls[0]} alt=""/>}<div><b>{item.name}</b><small>{new Intl.NumberFormat("fa-IR").format(Number(item.price_toman))} تومان · {item.status} · ارسال پایه: {new Intl.NumberFormat("fa-IR").format(item.shipping_fee_toman ?? 0)} تومان · هر عدد اضافه: {new Intl.NumberFormat("fa-IR").format(item.shipping_additional_unit_toman ?? 0)} تومان · {item.is_demo ? "نمونه" : "داده سرور"}</small></div><button className="admin-secondary" type="button" onClick={() => {setProductId(item.id);setProduct({name:item.name,category:item.categories?.name || "تجهیزات سفر",price:String(item.price_toman),shippingFee:String(item.shipping_fee_toman ?? 0),shippingAdditionalUnitFee:String(item.shipping_additional_unit_toman ?? 0),description:item.description || "",image:item.gallery_urls?.[0] || "",status:item.status});}}>ویرایش</button><button className="admin-secondary danger" type="button" onClick={() => void archive("products",item.id)}>بایگانی</button></article>)}</div>
    </>}
    {section === "destinations" && <>
      <form className="admin-product-form" onSubmit={saveDestination}>
        <label className="admin-field"><span>نام مقصد</span><input value={destination.name} onChange={e => setDestination(v => ({...v,name:e.target.value}))} required/></label>
        <label className="admin-field"><span>استان</span><input value={destination.province} onChange={e => setDestination(v => ({...v,province:e.target.value}))} required/></label>
        <label className="admin-field"><span>منطقه</span><select value={destination.region} onChange={e => setDestination(v => ({...v,region:e.target.value}))}><option>شمال</option><option>غرب</option><option>مرکز</option><option>جنوب</option><option>شرق</option><option>شمال‌غرب</option></select></label>
        <label className="admin-field"><span>بهترین فصل‌ها</span><input value={destination.seasons} onChange={e => setDestination(v => ({...v,seasons:e.target.value}))}/></label>
        <label className="admin-field"><span>سطح دشواری</span><select value={destination.difficulty} onChange={e => setDestination(v => ({...v,difficulty:e.target.value}))}><option value="easy">آسان</option><option value="moderate">متوسط</option><option value="hard">سخت</option><option value="technical">فنی</option></select></label>
        <label className="admin-field"><span>وضعیت انتشار</span><select value={destination.status} onChange={e => setDestination(v => ({...v,status:e.target.value}))}><option value="draft">پیش‌نویس</option><option value="published">منتشرشده</option></select></label>
        <label className="admin-field admin-product-image-field"><span>انتخاب تصویر از کتابخانه رسانه</span><select value={mediaAssets.some(asset=>asset.public_url===destination.image)?destination.image:""} onChange={e=>setDestination(v=>({...v,image:e.target.value}))}><option value="">انتخاب رسانه بارگذاری‌شده…</option>{mediaAssets.map(asset=><option key={asset.id} value={asset.public_url}>{asset.file_name}</option>)}</select></label>
        <label className="admin-field admin-product-image-field"><span>نشانی تصویر (اختیاری)</span><input type="url" value={destination.image} onChange={e => setDestination(v => ({...v,image:e.target.value}))} placeholder="https://..."/></label>
        {destination.image && <img className="admin-image-preview" src={destination.image} alt="پیش‌نمایش تصویر مقصد"/>}
        <label className="admin-field admin-product-image-field"><span>توضیحات</span><textarea rows={3} value={destination.description} onChange={e => setDestination(v => ({...v,description:e.target.value}))}/></label>
        <div className="admin-product-form-actions"><button className="admin-action" type="submit" disabled={saving}>{saving ? "در حال ذخیره…" : destinationId ? "ذخیره ویرایش مقصد" : "ثبت مقصد در دیتابیس"}</button><button className="admin-secondary" type="button" onClick={() => {setDestinationId(null);setDestination({name:"",province:"",region:"مرکز",description:"",image:"",seasons:"بهار، پاییز",difficulty:"سبک",status:"draft"});}}>پاک‌کردن فرم</button></div>
      </form>
      <div className="admin-product-list">{destinations.map(item => <article className="admin-product-row" key={item.id}>{item.cover_image_url && <img src={item.cover_image_url} alt=""/>}<div><b>{item.name}</b><small>{item.province} · {item.status} · {item.is_demo ? "نمونه" : "داده سرور"}</small></div><button className="admin-secondary" type="button" onClick={() => {setDestinationId(item.id);setDestination({name:item.name,province:item.province,region:item.region || "مرکز",description:item.description || "",image:item.cover_image_url || "",seasons:item.best_seasons?.join("، ") || "",difficulty:item.difficulty || "easy",status:item.status});}}>ویرایش</button><button className="admin-secondary danger" type="button" onClick={() => void archive("destinations",item.id)}>بایگانی</button></article>)}</div>
    </>}
    {loading && <p className="admin-save-note">در حال دریافت اطلاعات از دیتابیس…</p>}
    {notice && <p className="admin-inline-notice" role="status">{notice}</p>}
    <p className="admin-save-note">رکوردهای جدید به‌صورت پیش‌نویس پیشنهاد می‌شوند. فقط پس از بررسی محتوا و تصویر، وضعیت انتشار را به «منتشرشده» تغییر بده. بایگانی، حذف دائمی نیست.</p>
  </section>;
}
