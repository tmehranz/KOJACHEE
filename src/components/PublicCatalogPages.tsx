import type { Dispatch, SetStateAction } from "react";
import { ArrowLeft, Heart, MapPin, Minus, Mountain, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { destinations, products, toman } from "../data";

type Destination = typeof destinations[number];
type Product = typeof products[number];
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
  provinceOptions: string[]; tagOptions: string[]; clearDestinationFilters: () => void;
  filteredDestinations: Destination[]; publicDestinations: Destination[]; publicCatalogLoading: boolean;
  saved: number[]; toggleSaved: (id: number) => void; openDestination: (id: number) => void;
}) {
  const { intro, publicDestinationsLive, query, setQuery, provinceFilter, setProvinceFilter, tagFilter, setTagFilter, regionFilter, setRegionFilter, provinceOptions, tagOptions, clearDestinationFilters, filteredDestinations, publicDestinations, publicCatalogLoading, saved, toggleSaved, openDestination } = props;
  return <>
    <PageTitle eyebrow="ایران را دوباره کشف کن" title="مقصدهای گردشگری" desc={intro}/>
    {!publicDestinationsLive && <div className="demo-notice">فهرست فعلی مقصدها نمونهٔ اولیه است و هنوز از کاتالوگ واقعی سرور منتشر نشده است.</div>}
    <section className="searchbox destination-search"><Search/><input aria-label="جست‌وجوی مقصد" placeholder="نام مقصد، استان یا ویژگی..." value={query} onChange={event => setQuery(event.target.value)}/>{query && <button className="clearsearch" onClick={() => setQuery("")}>پاک‌کردن</button>}</section>
    <div className="destination-filters"><div className="filter-label"><SlidersHorizontal size={17}/> فیلتر مقصدها</div>
      <label><span>استان</span><select value={provinceFilter} onChange={event => { setProvinceFilter(event.target.value); setRegionFilter(""); }} aria-label="فیلتر استان">{provinceOptions.map(item => <option key={item}>{item}</option>)}</select></label>
      <label><span>نوع جاذبه</span><select value={tagFilter} onChange={event => setTagFilter(event.target.value)} aria-label="فیلتر نوع جاذبه">{tagOptions.map(item => <option key={item}>{item}</option>)}</select></label>
      {(regionFilter || provinceFilter !== "همه استان‌ها" || tagFilter !== "همه موضوع‌ها" || query) && <button className="resetfilters" onClick={clearDestinationFilters}>حذف فیلترها <X size={14}/></button>}
    </div>
    {regionFilter && <div className="active-filter">منطقه انتخاب‌شده: {regionFilter} <button onClick={() => setRegionFilter("")}>×</button></div>}
    <p className="result-count">{filteredDestinations.length} مقصد در فهرست فعلی</p>
    <DestinationCards items={filteredDestinations} saved={saved} toggle={toggleSaved} open={openDestination}/>
    {filteredDestinations.length === 0 && <div className="empty"><Search/><b>{publicDestinationsLive && publicDestinations.length === 0 ? "هنوز مقصد تأییدشده‌ای منتشر نشده است" : "مقصدی پیدا نشد"}</b><span>{publicDestinationsLive && publicDestinations.length === 0 ? "پس از ثبت منبع معتبر، تأیید و انتشار مقصد در پنل مدیریت، این فهرست تکمیل می‌شود." : "فیلترها را تغییر بده یا عبارت دیگری جست‌وجو کن."}</span>{(query || provinceFilter !== "همه استان‌ها" || tagFilter !== "همه موضوع‌ها" || regionFilter) && <button className="textbtn" onClick={clearDestinationFilters}>نمایش همه مقصدها</button>}</div>}
    <p className="notice">{publicCatalogLoading ? "در حال دریافت مقصدهای منتشرشده از پایگاه داده…" : publicDestinationsLive ? "این فهرست از مقصدهای منتشرشده در پایگاه داده کجاچی دریافت شده است. اطلاعات هر مقصد باید پیش از انتشار توسط تحریریه بررسی شود." : "در حال نمایش مقصدهای نمونه اولیه؛ با انتشار مقصد از پنل مدیریت، فهرست عمومی به‌صورت خودکار از پایگاه داده به‌روزرسانی می‌شود."}</p>
  </>;
}

export function StorePage(props: {
  intro: string; publicProducts: Product[]; publicProductsLive: boolean; publicCatalogLoading: boolean;
  productQuery: string; setProductQuery: (value: string) => void;
  productCategory: string; setProductCategory: (value: string) => void; productCategories: string[];
  sortProducts: string; setSortProducts: (value: string) => void; filteredProducts: Product[];
  cart: CartState; setCart: Dispatch<SetStateAction<CartState>>;
  setSelectedProduct: (id: number) => void; setToast: (value: string) => void;
  count: number; total: number; openCart: () => void;
}) {
  const { intro, publicProducts, publicProductsLive, publicCatalogLoading, productQuery, setProductQuery, productCategory, setProductCategory, productCategories, sortProducts, setSortProducts, filteredProducts, cart, setCart, setSelectedProduct, setToast, count, total, openCart } = props;
  const hasStock = publicProducts.some(product => (product.stockQuantity ?? 0) > 0);
  const description = !publicProductsLive ? "در حال نمایش فهرست نمونه اولیه؛ قیمت‌ها و تصاویر نمایشی‌اند و قابل سفارش نیستند." : publicProducts.length === 0 ? "هنوز محصولی برای فروشگاه کجاچی منتشر نشده است." : hasStock ? intro + " ثبت سفارش به‌صورت پرداخت در محل." : intro + " محصولات منتشرشده فعلاً موجودی قابل سفارش ندارند.";
  return <>
    <PageTitle eyebrow="تجهیزات راه و طبیعت" title="فروشگاه کجاچی" desc={description}/>
    {!publicProductsLive && <div className="demo-notice">این فهرست فقط برای نمایش طراحی است؛ هیچ قیمت یا کالایی تا زمان انتشار از پنل مدیریت قابل سفارش نیست.</div>}
    {publicProductsLive && publicProducts.length === 0 && <div className="demo-notice">هنوز محصولی در کاتالوگ سرور منتشر نشده است. پس از تأیید و انتشار محصول در پنل مدیریت، در این بخش نمایش داده می‌شود.</div>}
    {publicProductsLive && publicProducts.length > 0 && !hasStock && <div className="demo-notice">محصولات منتشرشده موجودی قابل سفارش ندارند. برای فعال‌کردن خرید، موجودی واقعی را از بخش «انبار» ثبت کن.</div>}
    <section className="storetools"><div className="searchbox storesearch"><Search/><input aria-label="جست‌وجوی محصولات" placeholder="نام محصول یا دسته‌بندی..." value={productQuery} onChange={event => setProductQuery(event.target.value)}/>{productQuery && <button className="clearsearch" onClick={() => setProductQuery("")}>پاک‌کردن</button>}</div>
      <div className="store-filter-row"><div className="categorychips" aria-label="فیلتر دسته‌بندی محصولات">{productCategories.map(category => <button key={category} className={productCategory === category ? "selected" : ""} onClick={() => setProductCategory(category)}>{category}</button>)}</div>
        <label className="sort-select"><span>مرتب‌سازی</span><select value={sortProducts} onChange={event => setSortProducts(event.target.value)}><option value="recommended">پیشنهادی</option><option value="price-low">ارزان‌تر</option><option value="price-high">گران‌تر</option></select></label>
      </div>
    </section>
    <p className="result-count">{filteredProducts.length} محصول در فهرست {publicProductsLive ? "منتشرشده کجاچی" : "نمونه اولیه"}{publicCatalogLoading ? " · در حال همگام‌سازی…" : ""}</p>
    <div className="productgrid">{filteredProducts.map(product => <article className="product" key={product.id}>
      <button type="button" className="productvisual" onClick={() => setSelectedProduct(product.id)} aria-label={"مشاهده " + product.name}>
        {product.image
          ? <img className="product-card-image" src={product.image} alt={(publicProductsLive ? "تصویر " : "تصویر نمونه مشابه از ") + product.name} loading="lazy" decoding="async" onError={event => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("image-unavailable"); }}/>
          : <span className="product-image-placeholder">تصویر محصول ثبت نشده</span>}
        <span className="product-badge">{product.tag}</span>{!publicProductsLive && <small className="sample-badge">تصویر نمونه مشابه</small>}<span className="product-open">مشاهده محصول <ArrowLeft size={15}/></span>
      </button>
      <div className="productbody"><small>{product.category}</small><h3><button type="button" className="product-title" onClick={() => setSelectedProduct(product.id)}>{product.name}</button></h3><b>{toman(product.price)}</b>
        <button type="button" className="product-detail-btn" onClick={() => setSelectedProduct(product.id)}>جزئیات محصول <ArrowLeft size={14}/></button>
        <div className="qty">{publicProductsLive ? ((product.stockQuantity ?? 0) > 0 ? ((cart[product.id] || 0) > 0 ? <><button aria-label={"کاهش " + product.name} onClick={() => setCart(current => ({ ...current, [product.id]: Math.max(0, (current[product.id] || 0) - 1) }))}><Minus/></button><strong>{cart[product.id]}</strong><button aria-label={"افزایش " + product.name} disabled={(cart[product.id] || 0) >= Math.min(product.stockQuantity ?? 0, 20)} onClick={() => setCart(current => ({ ...current, [product.id]: Math.min(product.stockQuantity ?? 0, 20, (current[product.id] || 0) + 1) }))}><Plus/></button></> : <button className="addbtn" onClick={() => { setCart(current => ({ ...current, [product.id]: 1 })); setToast("محصول به سبد خرید اضافه شد."); }}>افزودن به سبد</button>) : <button className="addbtn" type="button" disabled title="موجودی این محصول صفر است">ناموجود</button>) : <button className="addbtn" type="button" disabled title="کاتالوگ واقعی هنوز منتشر نشده است">نمونه · غیرقابل سفارش</button>}</div>
      </div>
    </article>)}</div>
    {filteredProducts.length === 0 && <div className="empty storeempty">{publicProductsLive && publicProducts.length === 0 ? "هنوز محصولی در فروشگاه منتشر نشده است. پس از انتشار محصول از پنل مدیریت، اینجا نمایش داده می‌شود." : "محصولی با این مشخصات پیدا نشد. عبارت جست‌وجو یا دسته‌بندی را تغییر بده."}</div>}
    {count > 0 && publicProductsLive && <aside className="checkout"><div><b>سبد خرید</b><small>{count} کالا · {toman(total)}</small></div><button className="primary" onClick={openCart}>مرور سبد خرید</button></aside>}
    {!publicProductsLive
      ? <p className="notice">فهرست فعلی نمونه اولیه است؛ قیمت‌ها و تصاویر نمایشی‌اند و امکان ثبت سفارش ندارند. برای فعال‌سازی فروش، محصول واقعی را از «داده‌های سرور» منتشر و موجودی آن را در «انبار» ثبت کن.</p>
      : publicProducts.length === 0
        ? <p className="notice">هنوز محصولی منتشر نشده است؛ فهرست نمونه به‌جای داده واقعی نمایش داده نمی‌شود.</p>
        : hasStock
          ? <p className="notice">قیمت، موجودی و تعرفه ارسال هر محصول از پایگاه داده خوانده می‌شود. هزینه ارسال هر سفارش با توجه به کالاها و تعدادشان محاسبه و در سرور کنترل می‌شود؛ درگاه پرداخت آنلاین هنوز متصل نیست.</p>
          : <p className="notice">محصولات منتشرشده فعلاً موجودی قابل سفارش ندارند. پس از ثبت موجودی واقعی در بخش «انبار»، امکان افزودن کالا به سبد فراهم می‌شود.</p>}
  </>;
}
