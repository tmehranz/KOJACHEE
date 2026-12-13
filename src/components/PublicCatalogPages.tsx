import { useState, type Dispatch, type SetStateAction } from "react";
import { ArrowLeft, Heart, MapPin, Minus, Mountain, PackageCheck, Plus, Scale, Search, ShieldCheck, SlidersHorizontal, Sparkles, Store, Tent, Truck, X } from "lucide-react";
import { updateStoreCartQuantity } from "../lib/store-cart";
import { destinations, products, toman } from "../data";

type Destination = typeof destinations[number];
type Product = Omit<typeof products[number], "seller"> & { dbId?: string; isDemo?: boolean; seller?: { storeName:string; brandName:string; logoUrl?:string|null; slug:string; description?:string } | null };
type CartState = Record<number, number>;

function PageTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return <div className="pagetitle"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
}

function DestinationCards({ items, saved, toggle, open }: { items: Destination[]; saved: number[]; toggle: (id: number) => void; open: (id: number) => void }) {
  return <div className="destgrid">{items.map(destination => <article className="destination" key={destination.id}>
    <div className="destphoto">
      {destination.image
        ? <img src={destination.image} alt={(destination.imageStatus === "provided" ? "تصویر " : "تصویر نمونه برای ") + destination.name} loading="lazy" decoding="async" onError={event => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("image-unavailable"); }}/>
        : <div className="destphoto-placeholder" aria-hidden="true"><Mountain size={34}/><span>تصویر این مقصد به‌زودی</span></div>}
      <button className={"heart " + (saved.includes(destination.id) ? "chosen" : "")} onClick={() => toggle(destination.id)} aria-label={saved.includes(destination.id) ? "حذف از مقصدهای ذخیره‌شده" : "ذخیره مقصد"} aria-pressed={saved.includes(destination.id)}><Heart size={18} fill={saved.includes(destination.id) ? "currentColor" : "none"}/></button>
      <span className="dest-tag">{destination.tag}</span>
      {destination.imageStatus !== "provided" && <span className="dest-image-status">{destination.imageStatus === "missing" ? "تصویر ثبت نشده" : "تصویر نمونه"}</span>}
    </div>
    <div className="destbody"><small><MapPin size={13}/>{destination.province}</small><h3>{destination.name}</h3><p>{destination.description}</p><button className="textbtn" onClick={() => open(destination.id)}>جزئیات و برنامه سفر <ArrowLeft size={15}/></button></div>
  </article>)}</div>;
}

export function TourismPage(props: {
  intro: string; publicDestinationsLive: boolean; query: string; setQuery: (value: string) => void;
  provinceFilter: string; setProvinceFilter: (value: string) => void;
  tagFilter: string; setTagFilter: (value: string) => void;
  regionFilter: string; setRegionFilter: (value: string) => void;
  seasonFilter: string; setSeasonFilter: (value: string) => void;
  provinceOptions: string[]; tagOptions: string[]; clearDestinationFilters: () => void;
  filteredDestinations: Destination[]; publicDestinations: Destination[]; publicCatalogLoading: boolean;
  saved: number[]; toggleSaved: (id: number) => void; openDestination: (id: number) => void;
}) {
  const { intro, publicDestinationsLive, query, setQuery, provinceFilter, setProvinceFilter, tagFilter, setTagFilter, regionFilter, setRegionFilter, seasonFilter, setSeasonFilter, provinceOptions, tagOptions, clearDestinationFilters, filteredDestinations, publicDestinations, publicCatalogLoading, saved, toggleSaved, openDestination } = props;
  return <>
    <PageTitle eyebrow="ایران را دوباره کشف کن" title="مقصدهای گردشگری" desc={intro}/>
    {!publicDestinationsLive && <div className="demo-notice">فهرست فعلی مقصدها نمونهٔ اولیه است و هنوز از کاتالوگ واقعی سرور منتشر نشده است.</div>}
    <section className="searchbox destination-search"><Search/><input aria-label="جست‌وجوی مقصد" placeholder="نام مقصد، استان یا ویژگی..." value={query} onChange={event => setQuery(event.target.value)}/>{query && <button className="clearsearch" onClick={() => setQuery("")}>پاک‌کردن</button>}</section>
    <div className="destination-filters"><div className="filter-label"><SlidersHorizontal size={17}/> فیلتر مقصدها</div>
      <label><span>استان</span><select value={provinceFilter} onChange={event => { setProvinceFilter(event.target.value); setRegionFilter(""); }} aria-label="فیلتر استان">{provinceOptions.map(item => <option key={item}>{item}</option>)}</select></label>
      <label><span>نوع جاذبه</span><select value={tagFilter} onChange={event => setTagFilter(event.target.value)} aria-label="فیلتر نوع جاذبه">{tagOptions.map(item => <option key={item}>{item}</option>)}</select></label>
      <label><span>فصل مناسب</span><select value={seasonFilter} onChange={event => setSeasonFilter(event.target.value)} aria-label="فیلتر فصل مناسب">{["همه فصل‌ها", "بهار", "تابستان", "پاییز", "زمستان"].map(item => <option key={item}>{item}</option>)}</select></label>
      {(regionFilter || seasonFilter !== "همه فصل‌ها" || provinceFilter !== "همه استان‌ها" || tagFilter !== "همه موضوع‌ها" || query) && <button className="resetfilters" onClick={clearDestinationFilters}>حذف فیلترها <X size={14}/></button>}
    </div>
    {regionFilter && <div className="active-filter">منطقه انتخاب‌شده: {regionFilter} <button onClick={() => setRegionFilter("")}>×</button></div>}
    <p className="result-count">{filteredDestinations.length} مقصد در فهرست فعلی</p>
    <DestinationCards items={filteredDestinations} saved={saved} toggle={toggleSaved} open={openDestination}/>
    {filteredDestinations.length === 0 && <div className="empty"><Search/><b>{publicDestinationsLive && publicDestinations.length === 0 ? "هنوز مقصد تأییدشده‌ای منتشر نشده است" : "مقصدی پیدا نشد"}</b><span>{publicDestinationsLive && publicDestinations.length === 0 ? "پس از ثبت منبع معتبر، تأیید و انتشار مقصد در پنل مدیریت، این فهرست تکمیل می‌شود." : "فیلترها را تغییر بده یا عبارت دیگری جست‌وجو کن."}</span>{(query || provinceFilter !== "همه استان‌ها" || tagFilter !== "همه موضوع‌ها" || regionFilter || seasonFilter !== "همه فصل‌ها") && <button className="textbtn" onClick={clearDestinationFilters}>نمایش همه مقصدها</button>}</div>}
    <p className="notice">{publicCatalogLoading ? "در حال دریافت مقصدهای منتشرشده از پایگاه داده…" : publicDestinationsLive ? "این فهرست از مقصدهای منتشرشده در پایگاه داده کجاچی دریافت شده است. اطلاعات هر مقصد باید پیش از انتشار توسط تحریریه بررسی شود." : "در حال نمایش مقصدهای نمونه اولیه؛ با انتشار مقصد از پنل مدیریت، فهرست عمومی به‌صورت خودکار از پایگاه داده به‌روزرسانی می‌شود."}</p>
  </>;
}

export function StorePage(props: {
  intro: string; publicProducts: Product[]; publicProductsLive: boolean; publicCatalogLoading: boolean;
  productQuery: string; setProductQuery: (value: string) => void;
  productCategory: string; setProductCategory: (value: string) => void; productCategories: string[];
  storeInStockOnly: boolean; setStoreInStockOnly: (value: boolean) => void;
  sortProducts: string; setSortProducts: (value: string) => void; filteredProducts: Product[];
  favoriteProductIds: number[]; toggleFavoriteProduct: (id:number) => void;
  cart: CartState; setCart: Dispatch<SetStateAction<CartState>>;
  setSelectedProduct: (id: number) => void; setToast: (value: string) => void;
  count: number; total: number; openCart: () => void;
}) {
  const {
    intro, publicProducts, publicProductsLive, publicCatalogLoading,
    productQuery, setProductQuery, productCategory, setProductCategory, productCategories,
    storeInStockOnly, setStoreInStockOnly, sortProducts, setSortProducts, filteredProducts,
    favoriteProductIds, toggleFavoriteProduct, cart, setCart, setSelectedProduct, setToast, count, total, openCart
  } = props;
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [selectedStoreSlug, setSelectedStoreSlug] = useState<string | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const stores = Array.from(new Map(publicProducts.filter(product => product.seller?.slug).map(product => [product.seller!.slug, product.seller!])).entries()).map(([slug, store]) => ({ ...store, productCount: publicProducts.filter(product => product.seller?.slug === slug).length }));
  const selectedStore = stores.find(store => store.slug === selectedStoreSlug) || null;
  const visibleProducts = (selectedStoreSlug ? filteredProducts.filter(product => product.seller?.slug === selectedStoreSlug) : filteredProducts).filter(product => !onlyFavorites || favoriteProductIds.includes(product.id));
  const comparisonProducts = visibleProducts.filter(product => compareIds.includes(product.id));
  const specificationLabels = Array.from(new Set(comparisonProducts.flatMap(product => (product.specifications ?? []).map(spec => spec.label)))).sort((a, b) => a.localeCompare(b, "fa"));
  const toggleComparison = (product: Product) => {
    if (compareIds.includes(product.id)) {
      setCompareIds(current => current.filter(id => id !== product.id));
      setToast("محصول از فهرست مقایسه حذف شد.");
      return;
    }
    if (compareIds.length >= 3) {
      setToast("برای مقایسه، حداکثر ۳ محصول را انتخاب کن.");
      return;
    }
    setCompareIds(current => current.includes(product.id) || current.length >= 3 ? current : [...current, product.id]);
    setToast("محصول به فهرست مقایسه اضافه شد.");
  };
  const comparisonRows: Array<{ label: string; values: string[] }> = [
    { label: "قیمت فروش", values: comparisonProducts.map(product => product.isDemo ? "آزمایشی" : toman(product.price)) },
    { label: "برند", values: comparisonProducts.map(product => product.brand || "ثبت نشده") },
    { label: "فروشنده", values: comparisonProducts.map(product => product.seller?.storeName || "فروشگاه کجاچی") },
    { label: "دسته‌بندی", values: comparisonProducts.map(product => product.category || "ثبت نشده") },
    { label: "موجودی", values: comparisonProducts.map(product => product.stockQuantity == null ? "ثبت نشده" : product.stockQuantity > 0 ? product.stockQuantity.toLocaleString("fa-IR") + " عدد" : "ناموجود") },
    { label: "هزینه پایه ارسال", values: comparisonProducts.map(product => product.shippingFeeToman == null ? "ثبت نشده" : toman(product.shippingFeeToman)) },
    { label: "شناسه کالا", values: comparisonProducts.map(product => product.sku || "ثبت نشده") },
    { label: "واحد فروش", values: comparisonProducts.map(product => product.unit || "ثبت نشده") }
  ];
  const hasStock = publicProducts.some(product => (product.stockQuantity ?? 0) > 0);
  const description = !publicProductsLive
    ? "در حال نمایش فهرست نمونه اولیه؛ قیمت‌ها و تصاویر نمایشی‌اند و قابل سفارش نیستند."
    : publicProducts.length === 0
      ? "کاتالوگ سرور در دسترس است، اما هنوز کالایی برای فروش منتشر نشده است. پس از انتشار محصول و ثبت موجودی واقعی، خرید فعال می‌شود."
      : hasStock ? intro + " ثبت سفارش به‌صورت پرداخت در محل." : intro + " محصولات منتشرشده فعلاً موجودی قابل سفارش ندارند.";
  const clearFilters = () => { setProductQuery(""); setProductCategory("همه"); setStoreInStockOnly(false); setSortProducts("recommended"); };
  return <>
    <section className="store-hero" aria-label="معرفی فروشگاه تجهیزات سفر">
      <div className="store-hero-copy">
        <span className="store-hero-kicker"><Sparkles size={14}/> فروشگاه کجاچی · تجهیزات راه و طبیعت</span>
        <h2>برای هر مسیر، <em>آماده‌تر</em> حرکت کن.</h2>
        <p>{description}</p>
        <div className="store-hero-benefits">
          <span><PackageCheck size={14}/> جست‌وجو و فیلتر ساده</span>
          <span><ShieldCheck size={14}/> جزئیات قابل بررسی</span>
          <span><Truck size={14}/> خرید پس از ثبت موجودی</span>
        </div>
      </div>
      <div className="store-hero-art" aria-hidden="true"><div className="store-hero-glow"/><Tent size={86} strokeWidth={1.15}/><span>KOJACHEE<br/>OUTDOOR SHOP</span></div>
    </section>
    {!publicProductsLive && <div className="demo-notice">این فهرست فقط برای نمایش طراحی است؛ هیچ قیمت یا کالایی تا زمان انتشار از پنل مدیریت قابل سفارش نیست.</div>}
    {publicProductsLive && publicProducts.length === 0 && <div className="demo-notice">هنوز محصولی در کاتالوگ سرور منتشر نشده است. پس از تأیید و انتشار محصول در پنل مدیریت، در این بخش نمایش داده می‌شود.</div>}
    {publicProductsLive && publicProducts.length > 0 && !hasStock && <div className="demo-notice">محصولات منتشرشده موجودی قابل سفارش ندارند. برای فعال‌کردن خرید، موجودی واقعی را از بخش «انبار» ثبت کن.</div>}
    <section className="storetools" aria-label="جست‌وجو و فیلتر محصولات">
      <div className="store-search-heading"><div><span className="eyebrow">کاتالوگ تجهیزات</span><b>چی لازم داری؟</b></div><small>{publicCatalogLoading ? "در حال همگام‌سازی…" : publicProductsLive ? "اطلاعات به‌روز کاتالوگ" : "حالت پیش‌نمایش"}</small></div>
      <div className="searchbox storesearch"><Search aria-hidden="true"/><input aria-label="جست‌وجوی محصولات" autoComplete="off" placeholder="نام، برند، کد کالا یا مشخصات محصول..." value={productQuery} onChange={event => setProductQuery(event.target.value)}/>{productQuery && <button className="clearsearch" type="button" onClick={() => setProductQuery("")} aria-label="پاک‌کردن جست‌وجو"><X size={15}/></button>}</div>
      <div className="store-filter-row">
        <div className="categorychips" aria-label="فیلتر دسته‌بندی محصولات">{productCategories.map(category => <button type="button" key={category} className={productCategory === category ? "selected" : ""} aria-pressed={productCategory === category} onClick={() => setProductCategory(category)}>{category}</button>)}</div>
        <div className="store-filter-controls">
          <button type="button" className={"store-stock-toggle " + (storeInStockOnly ? "active" : "")} aria-pressed={storeInStockOnly} onClick={() => setStoreInStockOnly(!storeInStockOnly)}><PackageCheck size={15}/> فقط موجودها</button><button type="button" className={"store-stock-toggle " + (onlyFavorites ? "active" : "")} aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(value => !value)}><Heart size={15} fill={onlyFavorites ? "currentColor" : "none"}/> علاقه‌مندی‌ها ({favoriteProductIds.length.toLocaleString("fa-IR")})</button>
          <label className="sort-select"><span>مرتب‌سازی</span><select aria-label="مرتب‌سازی محصولات" value={sortProducts} onChange={event => setSortProducts(event.target.value)}><option value="recommended">پیشنهادی</option><option value="price-low">ارزان‌تر</option><option value="price-high">گران‌تر</option></select></label>
        </div>
      </div>
    </section>
    {stores.length > 0 && <section className="seller-directory" aria-label="فروشگاه‌های فروشندگان">
      <div className="seller-directory-heading"><div><span className="eyebrow">بازارگاه کجاچی</span><h3>فروشگاه‌های همکار</h3></div><span>{stores.length.toLocaleString("fa-IR")} فروشگاه</span></div>
      <div className="seller-directory-list">
        <button type="button" className={"seller-directory-chip " + (!selectedStoreSlug ? "active" : "")} onClick={() => setSelectedStoreSlug(null)}>همه فروشگاه‌ها</button>
        {stores.map(store => <button type="button" key={store.slug} className={"seller-directory-chip " + (selectedStoreSlug === store.slug ? "active" : "")} onClick={() => setSelectedStoreSlug(store.slug)}>{store.logoUrl ? <img src={store.logoUrl} alt="" loading="lazy"/> : <span className="seller-directory-avatar">{store.brandName.slice(0,1)}</span>}<span>{store.storeName}</span><small>{store.productCount.toLocaleString("fa-IR")} کالا</small></button>)}
      </div>
    </section>}
    {selectedStore && <section className="seller-storefront" aria-label={"فروشگاه " + selectedStore.storeName}>
      <div className="seller-storefront-brand">{selectedStore.logoUrl ? <img src={selectedStore.logoUrl} alt={"لوگوی " + selectedStore.storeName}/> : <span>{selectedStore.brandName.slice(0,1)}</span>}</div>
      <div className="seller-storefront-copy"><span className="eyebrow">فروشگاه همکار کجاچی</span><h2>{selectedStore.storeName}</h2><p>{selectedStore.brandName} · {selectedStore.productCount.toLocaleString("fa-IR")} محصول منتشرشده</p>{selectedStore.description && <p className="seller-storefront-description">{selectedStore.description}</p>}<small><ShieldCheck size={14}/> فروشگاه تأییدشده توسط کجاچی</small></div>
      <button type="button" className="seller-storefront-close" onClick={() => setSelectedStoreSlug(null)}><X size={15}/> مشاهده همه فروشگاه‌ها</button>
    </section>}
    <div className="store-results-bar"><p className="result-count">{visibleProducts.length} محصول{selectedStore ? " از فروشگاه «" + selectedStore.storeName + "»" : productCategory !== "همه" ? " در «" + productCategory + "»" : ""}{publicProductsLive ? " منتشرشده کجاچی" : " در پیش‌نمایش"}</p>{(productQuery || productCategory !== "همه" || storeInStockOnly || sortProducts !== "recommended") && <button type="button" className="store-clear-filters" onClick={clearFilters}>پاک‌کردن فیلترها <X size={13}/></button>}</div>
    <div className="productgrid">{visibleProducts.map(product => {
      const stock = Math.max(0, product.stockQuantity ?? 0);
      const quantity = cart[product.id] || 0;
      const maximum = Math.min(stock, 20);
      const discount = product.compareAtPrice && product.compareAtPrice > product.price
        ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
      const lowStock = stock > 0 && stock <= Math.max(2, product.lowStockThreshold ?? 0);
      return <article className="product" key={product.id}>
        <button type="button" className="productvisual" onClick={() => setSelectedProduct(product.id)} aria-label={"مشاهده " + product.name}>
          {product.image
            ? <img className="product-card-image" src={product.image} alt={(publicProductsLive ? "تصویر " : "تصویر نمونه مشابه از ") + product.name} loading="lazy" decoding="async" onError={event => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("image-unavailable"); }}/>
            : <span className="product-image-placeholder">تصویر محصول ثبت نشده</span>}
          <span className="product-badge">{product.tag}</span>
          {product.isDemo && <small className="sample-badge" aria-label="محصول آزمایشی و غیرقابل سفارش">آزمایشی · غیرقابل سفارش</small>}
          {!publicProductsLive && !product.isDemo && <small className="sample-badge">تصویر نمونه مشابه</small>}
          {discount > 0 && <span className="product-discount">{discount}٪ تخفیف</span>}
          <span className="product-open">مشاهده محصول <ArrowLeft size={15}/></span>
        </button>
        <div className="productbody">
          <div className="product-card-meta"><small>{product.category}</small>{product.isDemo ? <span className="product-stock out">آزمایشی</span> : publicProductsLive && <span className={"product-stock " + (stock === 0 ? "out" : lowStock ? "low" : "in")}>{stock === 0 ? "ناموجود" : lowStock ? "موجودی محدود" : "موجود"}</span>}</div>
          <div className="product-card-title-row"><h3><button type="button" className="product-title" onClick={() => setSelectedProduct(product.id)}>{product.name}</button></h3><button type="button" className={"product-favorite-btn " + (favoriteProductIds.includes(product.id) ? "active" : "")} onClick={() => toggleFavoriteProduct(product.id)} aria-label={favoriteProductIds.includes(product.id) ? "حذف " + product.name + " از علاقه‌مندی‌ها" : "افزودن " + product.name + " به علاقه‌مندی‌ها"} aria-pressed={favoriteProductIds.includes(product.id)}><Heart size={17} fill={favoriteProductIds.includes(product.id) ? "currentColor" : "none"}/></button></div>
          {product.seller && <button type="button" className="product-seller-link" onClick={() => {setSelectedStoreSlug(product.seller!.slug);setCompareIds([]);}} aria-label={"مشاهده فروشگاه " + product.seller.storeName}><Store size={13}/>{product.seller.storeName}<ArrowLeft size={12}/></button>}
          <div className="product-price-row"><b>{product.isDemo?"قیمت آزمایشی":toman(product.price)}</b>{discount > 0 && <del>{toman(product.compareAtPrice!)}</del>}</div>
          {publicProductsLive && stock > 0 && stock <= Math.max(2, product.lowStockThreshold ?? 0) && <small className="product-stock-note">تنها {stock} عدد باقی مانده</small>}
          <button type="button" className="product-detail-btn" onClick={() => setSelectedProduct(product.id)}>مشخصات و جزئیات <ArrowLeft size={14}/></button>
          <button type="button" className={"product-compare-btn " + (compareIds.includes(product.id) ? "selected" : "")} aria-pressed={compareIds.includes(product.id)} onClick={() => toggleComparison(product)}><Scale size={14}/>{compareIds.includes(product.id) ? "حذف از مقایسه" : "مقایسه کالا"}</button>
          <div className="qty">
            {product.isDemo
              ? <button className="addbtn" type="button" disabled title="این کالا صرفاً برای نمایش است و قابل سفارش نیست">محصول آزمایشی · غیرقابل سفارش</button>
              : publicProductsLive
              ? stock > 0
                ? quantity > 0
                  ? <><button type="button" aria-label={"کاهش " + product.name} onClick={() => setCart(current => updateStoreCartQuantity(current, product, -1))}><Minus/></button><strong aria-live="polite">{quantity}</strong><button type="button" aria-label={"افزایش " + product.name} disabled={quantity >= maximum} onClick={() => setCart(current => updateStoreCartQuantity(current, product, 1))}><Plus/></button></>
                  : <button type="button" className="addbtn" onClick={() => { setCart(current => updateStoreCartQuantity(current, product, 1)); setToast("محصول به سبد خرید اضافه شد."); }}>افزودن به سبد</button>
                : <button className="addbtn" type="button" disabled title="موجودی این محصول صفر است">ناموجود</button>
              : <button className="addbtn" type="button" disabled title="کاتالوگ واقعی هنوز منتشر نشده است">نمونه · غیرقابل سفارش</button>}
          </div>
          {publicProductsLive && quantity >= maximum && stock > 0 && <small className="product-add-limit">به سقف مجاز خرید این کالا رسیده‌ای.</small>}
        </div>
      </article>;
    })}</div>
    {comparisonProducts.length > 0 && <section className="product-compare-panel" aria-label="مقایسه محصولات">
      <header className="product-compare-heading"><div><span className="eyebrow">انتخاب هوشمندانه‌تر</span><h3>مقایسه کالاها <small>{comparisonProducts.length.toLocaleString("fa-IR")} از ۳</small></h3></div><button type="button" className="store-clear-filters" onClick={() => setCompareIds([])}>پاک‌کردن مقایسه <X size={14}/></button></header>
      {comparisonProducts.length < 2
        ? <p className="product-compare-hint">برای مشاهده جدول مقایسه، یک محصول دیگر هم انتخاب کن. حداکثر ۳ محصول قابل مقایسه است.</p>
        : <div className="product-compare-scroll"><table className="product-compare-table">
          <thead><tr><th scope="col">ویژگی</th>{comparisonProducts.map(product => <th scope="col" key={product.id}><span>{product.name}</span><button type="button" aria-label={"حذف " + product.name + " از مقایسه"} onClick={() => setCompareIds(current => current.filter(id => id !== product.id))}><X size={14}/></button></th>)}</tr></thead>
          <tbody>{comparisonRows.map(row => <tr key={row.label}><th scope="row">{row.label}</th>{row.values.map((value, index) => <td key={comparisonProducts[index].id}>{value}</td>)}</tr>)}
            {specificationLabels.map(label => <tr key={label}><th scope="row">{label}</th>{comparisonProducts.map(product => <td key={product.id}>{product.specifications?.find(spec => spec.label === label)?.value || "—"}</td>)}</tr>)}
          </tbody>
        </table></div>}
    </section>}
    {visibleProducts.length === 0 && <div className="empty storeempty"><Search/><b>{onlyFavorites ? "هنوز کالای موردعلاقه‌ای در این فهرست نیست" : publicProductsLive && publicProducts.length === 0 ? "هنوز محصولی در فروشگاه منتشر نشده است" : "محصولی با این مشخصات پیدا نشد"}</b><span>{onlyFavorites ? "با زدن قلب روی کارت هر محصول، آن را به این فهرست اضافه کن." : publicProductsLive && publicProducts.length === 0 ? "پس از انتشار محصول و ثبت موجودی واقعی، کالاها در اینجا نمایش داده می‌شوند." : "عبارت جست‌وجو یا فیلترها را تغییر بده."}</span>{(productQuery || productCategory !== "همه" || storeInStockOnly || sortProducts !== "recommended" || onlyFavorites) && <button type="button" className="textbtn" onClick={() => {clearFilters();setOnlyFavorites(false);}}>نمایش همه محصولات</button>}</div>}
    {count > 0 && publicProductsLive && <aside className="checkout" aria-label="خلاصه سبد خرید"><div><b>سبد خرید</b><small>{count} کالا · {toman(total)}</small></div><button className="primary" onClick={openCart}>مرور سبد خرید <ArrowLeft size={15}/></button></aside>}
    {!publicProductsLive
      ? <p className="notice">فهرست فعلی نمونه اولیه است؛ قیمت‌ها و تصاویر نمایشی‌اند و امکان ثبت سفارش ندارند. برای فعال‌سازی فروش، محصول واقعی را از «داده‌های سرور» منتشر و موجودی آن را در «انبار» ثبت کن.</p>
      : publicProducts.length === 0
        ? <p className="notice">هنوز محصولی منتشر نشده است؛ فهرست نمونه به‌جای داده واقعی نمایش داده نمی‌شود.</p>
        : hasStock
          ? <p className="notice">قیمت، موجودی و تعرفه ارسال هر محصول از پایگاه داده خوانده می‌شود. هزینه ارسال هر سفارش با توجه به کالاها و تعدادشان محاسبه و در سرور کنترل می‌شود؛ درگاه پرداخت آنلاین هنوز متصل نیست.</p>
          : <p className="notice">محصولات منتشرشده فعلاً موجودی قابل سفارش ندارند. پس از ثبت موجودی واقعی در بخش «انبار»، امکان افزودن کالا به سبد فراهم می‌شود.</p>}
  </>;
}
