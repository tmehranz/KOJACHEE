import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import {
  ArrowLeft, Backpack, BookmarkCheck, CalendarDays, CheckCircle2, Compass,
  Download, Heart, Map, MapPin, Menu, Minus, Mountain, Package, Plus, Search,
  ShieldCheck, ShoppingBag, SlidersHorizontal, Trash2, Users, Wifi, WifiOff,
  X, Tent, Route, Upload, ChartNoAxesCombined
} from "lucide-react";
import { destinations, products, toman } from "./data";
const AdminAuthGate = lazy(() => import("./components/AdminAuthGate"));
const AdminServerCatalog = lazy(() => import("./components/AdminServerCatalog"));
const AdminOperations = lazy(() => import("./components/AdminOperations"));
const MapExplorer = lazy(() => import("./components/MapExplorer"));
import { getPublicSiteSettings, listPublishedProducts, listPublishedDestinations, listPublishedContentPages, getPublishedContentPage, getMyOrders, cancelPendingOrder, savePublicSiteSettings, getUserTripPlannerState, saveUserTripPlannerState, type HomeSectionKey, type NavItemKey, type SiteSettings } from "./lib/adminData";
import { buildMainAppTabUrl, isValidDateRange, isValidIsoDate, matchesSearch, normalizePackingTitle, resolveMainAppTab } from "./lib/app-utils";
import { mergeUserTripPlannerState, normalizeUserTripPlannerState } from "./lib/planner-sync";

type Tab = "home" | "tourism" | "map" | "store" | "trips" | "content" | "management";
type TripPlan = {
  id: string; title: string; destinationId: number | null; startDate: string;
  endDate: string; notes: string; status: "planning" | "completed"; createdAt: string;
};
type PackingItem = { id: string; title: string; category: string; checked: boolean };
type PublicContentPage = { title: string; slug: string; summary: string | null; content: unknown; seo_title: string | null; seo_description: string | null };
const defaultSiteSettings: SiteSettings = {
  brandName: "کجاچی", tagline: "سفر از اینجا شروع می‌شود", logoUrl: "",
  primaryColor: "#214b3a", accentColor: "#c7a86c", pageBackground: "#f6f5ef",
  heroEyebrow: "ایران، هزاران راه برای کشف", heroTitle: "راهی شو؛\nایران منتظر توست.",
  heroDescription: "مقصد بعدی‌ات را پیدا کن، سفرت را برنامه‌ریزی کن و برای ماجراجویی آماده شو.",
  heroButton: "کشف مقصدها", heroButtonTarget: "tourism",
  navHomeLabel: "خانه", navTourismLabel: "گردشگری", navMapLabel: "نقشه ایران", navStoreLabel: "فروشگاه", navTripsLabel: "سفر من",
  navOrder: ["home", "tourism", "map", "store", "trips"],
  homeSectionOrder: ["hero", "search", "destinations", "features", "store", "planner"],
  footerText: "کشف ایران · برنامه‌ریزی سفر · تجهیزات طبیعت‌گردی",
  announcement: "", seoTitle: "کجاچی | کشف ایران و تجهیزات طبیعت‌گردی",
  seoDescription: "مقصدهای گردشگری ایران، برنامه‌ریزی سفر و فروشگاه تجهیزات کمپینگ و طبیعت‌گردی.",
  enableTourism: true, enableMap: true, enableStore: true, enableTrips: true,
  showHomeHero: true, showHomeSearch: true, showHomeDestinations: true,
  showHomeFeatures: true, showHomeStore: true, showHomePlanner: true,
  maintenanceMode: false, maintenanceMessage: "کجاچی در حال به‌روزرسانی است؛ به‌زودی برمی‌گردیم.",
  contactPhone: "", whatsapp: "", instagramUrl: "", supportEmail: "", shippingFeeToman: null,
  homeSearchPlaceholder: "دنبال کجا می‌گردی؟ نام مقصد یا استان...", homeSearchButton: "جست‌وجو",
  homeDestinationsEyebrow: "پیشنهاد کجاچی", homeDestinationsTitle: "مقصدهایی برای عاشق سفرها", homeDestinationsButton: "همه مقصدها", homeDestinationsButtonTarget: "tourism",
  homeFeature1Title: "الهام برای سفر", homeFeature1Description: "مقصدهای خاص ایران", homeFeature2Title: "کشف منطقه‌ای", homeFeature2Description: "استان به استان بگرد", homeFeature3Title: "آماده سفر شو", homeFeature3Description: "تجهیزات و لوازم کمپ",
  homeShopEyebrow: "همراه هر ماجراجویی", homeShopTitle: "برای هر مسیر، آماده‌تر حرکت کن.", homeShopDescription: "از کمپ آخر هفته تا سفر جاده‌ای؛ تجهیزات کاربردی طبیعت‌گردی را یک‌جا ببین.", homeShopButton: "دیدن تجهیزات سفر", homeShopButtonTarget: "store",
  homePlannerEyebrow: "از ایده تا حرکت", homePlannerTitle: "سفر بعدی‌ات را همین‌جا بچین.", homePlannerDescription: "مقصدها را ذخیره کن، برنامه سفر بساز و یادداشت‌هایت را یک‌جا نگه دار.", homePlannerButton: "برنامه‌ریزی سفر", homePlannerButtonTarget: "trips",
  tourismIntro: "از روستاهای آرام تا طبیعت بکر؛ مقصد بعدی‌ات را با جست‌وجو و فیلترهای کجاچی پیدا کن.",
  mapIntro: "نقشه تعاملی ایران، جست‌وجوی مکان، لایه‌های خدمات سفر و مسیریابی جاده‌ای کجاچی.",
  storeIntro: "تجهیزات کاربردی سفر و طبیعت‌گردی را در یک‌جا ببین.", heroImageUrl: "", homeShopImageUrl: ""
};

type PublishedProductRow = {
  id: string; name: string; description: string | null; price_toman: number | string;
  stock_quantity: number; gallery_urls: string[] | null; shipping_fee_toman: number | string; shipping_additional_unit_toman: number | string;
  brand: string | null; sku: string | null; barcode: string | null; unit: string | null; compare_at_price_toman: number | string | null; low_stock_threshold: number;
  categories?: { name?: string } | null;
};
type PublishedDestinationRow = {
  id: string; name: string; province: string; region: string | null; summary: string | null;
  description: string | null; best_seasons: string[] | null; cover_image_url: string | null;
  difficulty: string | null; visit_duration_minutes: number | null; tags: string[] | null;
  verification_status: string | null; official_source_url: string | null; source_verified_at: string | null;
  access_notes: string | null; safety_notes: string | null; latitude: number | string | null; longitude: number | string | null;
};
function stableCatalogId(uuid: string): number {
  return Number.parseInt(uuid.replace(/-/g, "").slice(0, 12), 16);
}
function mapServerProduct(row: PublishedProductRow) {
  return {
    id: stableCatalogId(row.id), name: row.name,
    category: row.categories?.name || "تجهیزات سفر",
    price: Math.max(0, Number(row.price_toman) || 0),
    tag: "محصول کجاچی", image: row.gallery_urls?.[0] || "", description: row.description || "",
    brand: row.brand || "", sku: row.sku || "", barcode: row.barcode || "", unit: row.unit || "عدد",
    compareAtPrice: row.compare_at_price_toman === null ? null : Math.max(0, Number(row.compare_at_price_toman) || 0),
    lowStockThreshold: Math.max(0, Number(row.low_stock_threshold) || 0),
    dbId: row.id, stockQuantity: Math.max(0, Number(row.stock_quantity) || 0),
    shippingFeeToman: Math.max(0, Number(row.shipping_fee_toman) || 0),
    shippingAdditionalUnitToman: Math.max(0, Number(row.shipping_additional_unit_toman) || 0)
  };
}
function safePageUrl(value?:string):string|null{if(!value)return null;try{const url=new URL(value,window.location.href);return url.protocol==="https:"||url.protocol==="http:"?url.href:null;}catch{return null;}}
function mapServerDestination(row: PublishedDestinationRow) {
  const difficultyLabels: Record<string, string> = {
    easy: "آسان", moderate: "متوسط", hard: "سخت", technical: "فنی"
  };
  const minutes = Number(row.visit_duration_minutes);
  return {
    id: stableCatalogId(row.id), name: row.name, province: row.province,
    region: row.region || "مرکز", tag: row.tags?.[0] || "جاذبه گردشگری",
    description: row.description || row.summary || "",
    image: row.cover_image_url || "",
    bestSeason: row.best_seasons?.join("، ") || "نیازمند بررسی",
    duration: Number.isFinite(minutes) && minutes > 0
      ? (minutes >= 60 ? "حدود " + Math.round(minutes / 60) + " ساعت" : "حدود " + minutes + " دقیقه")
      : "وابسته به برنامه سفر",
    difficulty: row.difficulty ? (difficultyLabels[row.difficulty] || row.difficulty) : "نیازمند بررسی مسیر",
    featured: false,
    imageStatus: row.cover_image_url ? ("provided" as const) : ("missing" as const),
    verificationStatus: row.verification_status || "unverified",
    officialSourceUrl: safePageUrl(row.official_source_url || undefined) || "",
    sourceVerifiedAt: row.source_verified_at || "",
    accessNotes: row.access_notes || "",
    safetyNotes: row.safety_notes || "",
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude)
  };
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
function readStore<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem("kojachee:" + key); return raw ? JSON.parse(raw) as T : fallback; }
  catch { return fallback; }
}
function localDate(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function loadTrips(): TripPlan[] {
  const modern = readStore<TripPlan[] | null>("tripPlans", null);
  if (modern) return Array.isArray(modern) ? modern : [];
  return readStore<string[]>("trips", []).map((title, index) => ({
    id: "legacy-" + index + "-" + Date.now(), title, destinationId: null,
    startDate: "", endDate: "", notes: "", status: "planning", createdAt: new Date().toISOString()
  }));
}
function persist(key: string, value: unknown) {
  try { localStorage.setItem("kojachee:" + key, JSON.stringify(value)); } catch { /* Storage may be unavailable or full. */ }
}
const packingCategories = ["ضروری", "پوشاک و بهداشت", "کمپ و خواب", "آشپزی", "ایمنی"];
const defaultPackingItems: PackingItem[] = [
  { id: "pack-water", title: "آب آشامیدنی و بطری", category: "ضروری", checked: false },
  { id: "pack-documents", title: "مدارک شناسایی و مدارک خودرو", category: "ضروری", checked: false },
  { id: "pack-phone", title: "گوشی، شارژر و پاوربانک", category: "ضروری", checked: false },
  { id: "pack-clothes", title: "لباس متناسب با آب‌وهوا", category: "پوشاک و بهداشت", checked: false },
  { id: "pack-hygiene", title: "وسایل بهداشت شخصی", category: "پوشاک و بهداشت", checked: false },
  { id: "pack-sleep", title: "کیسه‌خواب و زیرانداز (در صورت نیاز)", category: "کمپ و خواب", checked: false },
  { id: "pack-light", title: "چراغ‌قوه یا هدلامپ", category: "کمپ و خواب", checked: false },
  { id: "pack-cook", title: "ظرف و لوازم آشپزی سفر", category: "آشپزی", checked: false },
  { id: "pack-firstaid", title: "جعبه کمک‌های اولیه و داروهای شخصی", category: "ایمنی", checked: false },
  { id: "pack-weather", title: "بررسی پیش‌بینی هوا و شرایط مسیر", category: "ایمنی", checked: false },
  { id: "pack-waste", title: "کیسه جمع‌آوری زباله و حفظ طبیعت", category: "ایمنی", checked: false }
];

const nav: { id: Tab; label: string; icon: typeof Mountain }[] = [
  { id: "home", label: "خانه", icon: Mountain },
  { id: "tourism", label: "گردشگری", icon: Compass },
  { id: "map", label: "نقشه ایران", icon: Map },
  { id: "store", label: "فروشگاه", icon: ShoppingBag },
  { id: "trips", label: "سفر من", icon: Backpack }
];
const regions = [
  { name: "شمال", provinces: "گیلان، مازندران، گلستان", image: "https://images.unsplash.com/photo-1448375240586-882707db888b?w=900" },
  { name: "غرب", provinces: "کردستان، کرمانشاه، لرستان", image: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900" },
  { name: "مرکز", provinces: "اصفهان، مرکزی، یزد", image: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?w=900" },
  { name: "جنوب", provinces: "هرمزگان، بوشهر، سیستان‌وبلوچستان", image: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?w=900" },
  { name: "شرق", provinces: "کرمان، خراسان جنوبی، خراسان رضوی", image: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=900" },
  { name: "شمال‌غرب", provinces: "آذربایجان شرقی، آذربایجان غربی، اردبیل", image: "https://images.unsplash.com/photo-1472396961693-142e6e269027?w=900" }
];
const adminModules = [
  { name: "کاتالوگ محصولات", text: "مدیریت سروری محصولات، دسته‌بندی، تصاویر، قیمت و وضعیت انتشار در Supabase. انتشار و موجودی واقعی باید پیش از فروش توسط مدیر تکمیل شود.", status: "مدیریت سروری فعال" },
  { name: "سفارش‌ها", text: "ثبت سفارش پرداخت در محل، مشاهده سفارش‌های مشتریان، تغییر وضعیت مجاز و لغو سفارش در انتظار همراه با بازگشت موجودی. برای بهره‌برداری به محصول و هزینه ارسال واقعی نیاز دارد.", status: "زیرساخت COD فعال" },
  { name: "انبار و موجودی", text: "ثبت گردش موجودی، رزرو فروش، بازگشت سفارش لغوشده و گزارش نقطه سفارش. گردش‌ها در پایگاه داده ثبت می‌شوند؛ هنوز داده عملیاتی واقعی وارد نشده است.", status: "زیرساخت انبار فعال" },
  { name: "مشتریان و CRM", text: "ایجاد پرونده مشتری هنگام ثبت‌نام و همگام‌سازی سفارش‌ها با پروفایل مشتری؛ مدیریت اطلاعات مشتری در پنل مدیر.", status: "CRM پایه فعال" },
  { name: "تأمین‌کنندگان", text: "ثبت و اعتبارسنجی تأمین‌کنندگان، ایجاد سفارش خرید و ثبت رسید کالا با گردش انبار.", status: "تأمین و خرید فعال" },
  { name: "محتوای گردشگری", text: "مدیریت سروری مقصدها، صفحات CMS و کتابخانه رسانه. نقشه زنده، مسیر‌یابی و محتوای مقصدهای واقعی هنوز تکمیل نشده‌اند.", status: "CMS و کاتالوگ فعال" },
  { name: "گزارش‌های کسب‌وکار", text: "دفتر مالی دریافت و پرداخت، ثبت هزینه و گزارش‌های ماهانه پایه در دیتابیس موجود است؛ داشبورد مدیریتی پیشرفته و حسابداری دوطرفه هنوز در صف توسعه است.", status: "گزارش مالی پایه فعال" },
  { name: "کاربران و دسترسی‌ها", text: "ورود مدیر و کنترل نقش در سرور فعال است. مدیریت تیم، دعوت کارکنان و تخصیص نقش‌های چندگانه باید در مرحله بعد توسعه یابد.", status: "احراز هویت مدیر فعال" }
];

export default function App() {
  const [tab, setTab] = useState<Tab>(() => resolveMainAppTab(window.location.href));
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<number, number>>(() => readStore("cart", {}));
  const [saved, setSaved] = useState<number[]>(() => readStore("saved", []));
  const [trips, setTrips] = useState<TripPlan[]>(loadTrips);
  const [packingItems, setPackingItems] = useState<PackingItem[]>(() => readStore("packingItems", defaultPackingItems));
  const [plannerCloudUserId, setPlannerCloudUserId] = useState<string | null>(null);
  const [plannerCloudReady, setPlannerCloudReady] = useState(false);
  const [plannerSyncAttempt, setPlannerSyncAttempt] = useState(0);
  const [plannerSyncBusy, setPlannerSyncBusy] = useState(false);
  const [plannerSyncNotice, setPlannerSyncNotice] = useState("برنامه‌ها و چک‌لیست در این دستگاه ذخیره می‌شوند.");
  const [packingTitle, setPackingTitle] = useState("");
  const [packingCategory, setPackingCategory] = useState("ضروری");
  const [tripTitle, setTripTitle] = useState("");
  const [tripDestination, setTripDestination] = useState("");
  const [tripStart, setTripStart] = useState("");
  const [tripEnd, setTripEnd] = useState("");
  const [tripNotes, setTripNotes] = useState("");
  const [menu, setMenu] = useState(false);
  const [selectedDestination, setSelectedDestination] = useState<number | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<number | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [productCategory, setProductCategory] = useState("همه");
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [provinceFilter, setProvinceFilter] = useState("همه استان‌ها");
  const [tagFilter, setTagFilter] = useState("همه موضوع‌ها");
  const [regionFilter, setRegionFilter] = useState("");
  const [sortProducts, setSortProducts] = useState("recommended");
  const [toast, setToast] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => ({ ...defaultSiteSettings, ...readStore<Partial<SiteSettings>>("siteSettings", {}) }));
  const [catalogProducts, setCatalogProducts] = useState<typeof products>(() => readStore("adminProducts", products));
  const [catalogDestinations, setCatalogDestinations] = useState<typeof destinations>(() => readStore("adminDestinations", destinations));
  const [publicProducts, setPublicProducts] = useState<typeof products>(() => readStore("publicCatalogProducts", products));
  const [publicDestinations, setPublicDestinations] = useState<typeof destinations>(() => readStore("publicCatalogDestinations", destinations));
  const [publicPages, setPublicPages] = useState<Array<{title:string;slug:string}>>(() => readStore("publicCatalogPages", []));
  const [publicProductsLive, setPublicProductsLive] = useState(false);
  const [publicDestinationsLive, setPublicDestinationsLive] = useState(false);
  const [publicCatalogLoading, setPublicCatalogLoading] = useState(() => !readStore("publicCatalogReady", false));
  const [publicPageSlug, setPublicPageSlug] = useState(() => new URLSearchParams(window.location.search).get("page") || "");
  const [publicPage, setPublicPage] = useState<PublicContentPage | null>(null);
  const [publicPageLoading, setPublicPageLoading] = useState(false);
  const [publicPageError, setPublicPageError] = useState("");
  useEffect(() => {
    const onPopState = () => {
      const next = resolveMainAppTab(window.location.href);
      setTab(next);
      setPublicPageSlug(new URLSearchParams(window.location.search).get("page") || "");
      setMenu(false);setSelectedDestination(null);setSelectedProduct(null);setCartOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!supabase) { setPlannerCloudReady(true); return; }
    let active = true;
    const syncSession = async (session: Session | null) => {
      if (!session?.user?.id) {
        if (active) { setPlannerCloudUserId(null);setPlannerCloudReady(true);setPlannerSyncNotice("ذخیره محلی فعال است؛ برای همگام‌سازی بین دستگاه‌ها وارد حساب کاربری شو."); }
        return;
      }
      setPlannerCloudReady(false);setPlannerSyncNotice("در حال دریافت برنامه‌های سفر و چک‌لیست از فضای ابری…");
      try {
        const remote = await getUserTripPlannerState();
        if (!active) return;
        if (remote) {
          setTrips(current => mergeUserTripPlannerState(normalizeUserTripPlannerState({trips:current,packingItems:[],savedDestinationIds:[]}),remote).trips);
          setPackingItems(current => mergeUserTripPlannerState(normalizeUserTripPlannerState({trips:[],packingItems:current,savedDestinationIds:[]}),remote).packingItems);
          setSaved(current => mergeUserTripPlannerState(normalizeUserTripPlannerState({trips:[],packingItems:[],savedDestinationIds:current}),remote).savedDestinationIds);
        }
        setPlannerCloudUserId(session.user.id);setPlannerCloudReady(true);setPlannerSyncNotice("برنامه‌های سفر و چک‌لیست به حساب کاربری متصل شدند.");
      } catch {
        if (active) { setPlannerCloudUserId(session.user.id);setPlannerCloudReady(false);setPlannerSyncNotice("همگام‌سازی ابری در دسترس نیست؛ اطلاعات محلی حفظ شده‌اند. برای تلاش مجدد بزن."); }
      }
    };
    void supabase.auth.getSession().then(({data})=>syncSession(data.session)).catch(()=>{if(active)setPlannerSyncNotice("دریافت وضعیت حساب ناموفق بود؛ اطلاعات محلی حفظ شده‌اند.");});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>{void syncSession(session);});});
    return ()=>{active=false;subscription.unsubscribe();};
  }, [plannerSyncAttempt]);

  useEffect(() => {
    if (!plannerCloudReady || !plannerCloudUserId) return;
    let active = true;
    const timeout = window.setTimeout(async () => {
      setPlannerSyncBusy(true);
      try {
        await saveUserTripPlannerState({trips,packingItems,savedDestinationIds:saved});
        if (active) setPlannerSyncNotice("آخرین تغییرات سفر و چک‌لیست در حساب کاربری ذخیره شد.");
      } catch {
        if (active) setPlannerSyncNotice("ذخیره ابری انجام نشد؛ نسخه محلی حفظ شد و پس از تغییر بعدی دوباره تلاش می‌شود.");
      } finally { if (active) setPlannerSyncBusy(false); }
    }, 850);
    return ()=>{active=false;window.clearTimeout(timeout);};
  }, [plannerCloudReady,plannerCloudUserId,trips,packingItems,saved]);

  useEffect(() => { persist("adminProducts", catalogProducts); }, [catalogProducts]);

  useEffect(() => {
    let active = true;
    void getPublicSiteSettings().then(remote => {
      if (active && remote) setSiteSettings({ ...defaultSiteSettings, ...remote });
    }).catch(() => {
      // Keep local defaults if the public settings endpoint is temporarily unavailable.
    });
    return () => { active = false; };
  }, []);


  useEffect(() => {
    if (!publicPageSlug) { setPublicPage(null); setPublicPageLoading(false); return; }
    let active = true;
    setPublicPageLoading(true);
    setPublicPageError("");
    void getPublishedContentPage(publicPageSlug).then(row => {
      if (active) setPublicPage(row as PublicContentPage | null);
    }).catch(error => {
      if (active) setPublicPageError(error instanceof Error ? error.message : "بارگذاری صفحه ناموفق بود.");
    }).finally(() => {
      if (active) setPublicPageLoading(false);
    });
    return () => { active = false; };
  }, [publicPageSlug]);

  useEffect(() => {
    if (!publicPage) return;
    document.title = publicPage.seo_title || (publicPage.title + " | " + siteSettings.brandName);
    const description = publicPage.seo_description || publicPage.summary || "";
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.appendChild(meta); }
    meta.content = description;
  }, [publicPage, siteSettings.brandName]);

  useEffect(() => {
    let active = true;
    const loadPublicCatalog = async () => {
      try {
        const [productResult, destinationResult, pageResult] = await Promise.allSettled([
          listPublishedProducts(), listPublishedDestinations(), listPublishedContentPages()
        ]);
        if (!active) return;
        if (productResult.status === "fulfilled") {
          const liveProducts = (productResult.value as unknown as PublishedProductRow[]).map(mapServerProduct);
          setPublicProducts(liveProducts);
          persist("publicCatalogProducts", liveProducts);
          setPublicProductsLive(true);
        } else {
          // Keep the last successfully cached catalog on slow/offline networks.
          setPublicProductsLive(false);
        }
        if (destinationResult.status === "fulfilled") {
          const liveDestinations = (destinationResult.value as unknown as PublishedDestinationRow[]).map(mapServerDestination);
          setPublicDestinations(liveDestinations);
          persist("publicCatalogDestinations", liveDestinations);
          setPublicDestinationsLive(true);
        } else {
          // Preserve the last successful destination catalog already loaded from local storage.
          setPublicDestinationsLive(false);
        }
        if (pageResult.status === "fulfilled") {
          const pages = pageResult.value as Array<{title:string;slug:string}>;
          setPublicPages(pages);
          persist("publicCatalogPages", pages);
        } else {
          // Keep previously cached page links until the network recovers.
        }
        persist("publicCatalogReady", true);
      } catch {
        if (!active) return;
        // A transient network error must not replace cached content with demo data.
        setPublicProductsLive(false);
        setPublicDestinationsLive(false);
      } finally {
        if (active) setPublicCatalogLoading(false);
      }
    };
    void loadPublicCatalog();
    return () => { active = false; };
  }, []);

  useEffect(() => { persist("adminDestinations", catalogDestinations); }, [catalogDestinations]);
  useEffect(() => { persist("siteSettings", siteSettings); document.documentElement.style.setProperty("--green", siteSettings.primaryColor); document.documentElement.style.setProperty("--gold", siteSettings.accentColor); document.documentElement.style.setProperty("--cream", siteSettings.pageBackground); document.body.style.backgroundColor = siteSettings.pageBackground; document.title = publicPage ? (publicPage.seo_title || (publicPage.title + " | " + siteSettings.brandName)) : (siteSettings.seoTitle || defaultSiteSettings.seoTitle); const descriptionMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]') ?? document.createElement("meta"); if (!descriptionMeta.isConnected) { descriptionMeta.name = "description"; document.head.appendChild(descriptionMeta); } descriptionMeta.content = publicPage ? (publicPage.seo_description || publicPage.summary || "") : (siteSettings.seoDescription || defaultSiteSettings.seoDescription); }, [siteSettings, publicPage]);

  useEffect(() => { persist("cart", cart); }, [cart]);
  useEffect(() => { persist("saved", saved); }, [saved]);
  useEffect(() => { persist("tripPlans", trips); }, [trips]);
  useEffect(() => { persist("packingItems", packingItems); }, [packingItems]);
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onBeforeInstall = (event: Event) => {
      const installEvent = event as BeforeInstallPromptEvent;
      installEvent.preventDefault();
      setInstallPrompt(installEvent);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedDestination(null); setSelectedProduct(null); setCartOpen(false); setSelectedModule(null); setMenu(false);
      }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);

  const provinceOptions = ["همه استان‌ها", ...Array.from(new Set(publicDestinations.map(d => d.province))).sort((a, b) => a.localeCompare(b, "fa"))];
  const tagOptions = ["همه موضوع‌ها", ...Array.from(new Set(publicDestinations.map(d => d.tag))).sort((a, b) => a.localeCompare(b, "fa"))];
  const filteredDestinations = useMemo(() => publicDestinations.filter(d => {
    return matchesSearch(query, [d.name, d.province, d.tag, d.description]) &&
      (provinceFilter === "همه استان‌ها" || d.province === provinceFilter) &&
      (tagFilter === "همه موضوع‌ها" || d.tag === tagFilter) &&
      (!regionFilter || d.region === regionFilter);
  }), [query, provinceFilter, tagFilter, regionFilter]);
  const count = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const total = publicProducts.reduce((sum, product) => sum + product.price * (cart[product.id] || 0), 0);
  const shippingTotal = publicProducts.reduce((sum, product) => {
    const quantity = cart[product.id] || 0;
    if (quantity <= 0) return sum;
    return sum + (product.shippingFeeToman ?? 0) + Math.max(0, quantity - 1) * (product.shippingAdditionalUnitToman ?? 0);
  }, 0);
  const productCategories = ["همه", ...Array.from(new Set(publicProducts.map(product => product.category)))];
  const filteredProducts = useMemo(() => {
    const result = publicProducts.filter(product =>
      (productCategory === "همه" || product.category === productCategory) &&
      matchesSearch(productQuery, [product.name, product.category, product.tag])
    );
    if (sortProducts === "price-low") return [...result].sort((a, b) => a.price - b.price);
    if (sortProducts === "price-high") return [...result].sort((a, b) => b.price - a.price);
    return result;
  }, [productCategory, productQuery, sortProducts]);

  const navLabels: Record<string, string> = {
    home: siteSettings.navHomeLabel, tourism: siteSettings.navTourismLabel,
    map: siteSettings.navMapLabel, store: siteSettings.navStoreLabel, trips: siteSettings.navTripsLabel
  };
  const orderedNav = Array.isArray(siteSettings.navOrder) ? siteSettings.navOrder : ["home", "tourism", "map", "store", "trips"];
  const visibleNav = nav.map(item => ({ ...item, label: navLabels[item.id] || item.label }))
    .filter(item => item.id === "home" || (item.id === "tourism" && siteSettings.enableTourism) || (item.id === "map" && siteSettings.enableMap) || (item.id === "store" && siteSettings.enableStore) || (item.id === "trips" && siteSettings.enableTrips))
    .sort((a, b) => orderedNav.indexOf(a.id as NavItemKey) - orderedNav.indexOf(b.id as NavItemKey));
  const go = (next: Tab) => {
    const enabled = next === "management" || (!siteSettings.maintenanceMode && (
      next === "home" ||
      (next === "tourism" && siteSettings.enableTourism) ||
      (next === "map" && siteSettings.enableMap) ||
      (next === "store" && siteSettings.enableStore) ||
      (next === "trips" && siteSettings.enableTrips)
    ));
    if (!enabled) { setToast("این بخش در حال حاضر از تنظیمات مدیریت غیرفعال شده است."); return; }
    const nextUrl = buildMainAppTabUrl(window.location.href, next, publicPageSlug);
    const currentUrl = window.location.pathname + window.location.search + window.location.hash;
    if (nextUrl !== currentUrl) window.history.pushState({ tab: next }, "", nextUrl);
    setTab(next); setMenu(false); window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const toggleSaved = (id: number) => setSaved(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const addTrip = (destinationId?: number) => {
    if (destinationId) {
      const destination = publicDestinations.find(item => item.id === destinationId);
      setTripDestination(String(destinationId));
      setTripTitle("سفر به " + (destination?.name || "مقصد منتخب"));
    }
    setSelectedDestination(null); go("trips"); setToast("مقصد برای برنامه‌ریزی سفر انتخاب شد.");
  };
  const createTrip = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!tripTitle.trim()) { setToast("برای سفر یک عنوان بنویس."); return; }
    if (!isValidDateRange(tripStart, tripEnd)) { setToast("تاریخ‌ها معتبر نیستند یا تاریخ پایان قبل از شروع است."); return; }
    const plan: TripPlan = {
      id: String(Date.now()) + "-" + Math.random().toString(36).slice(2, 8),
      title: tripTitle.trim(), destinationId: tripDestination ? Number(tripDestination) : null,
      startDate: tripStart, endDate: tripEnd, notes: tripNotes.trim(), status: "planning",
      createdAt: new Date().toISOString()
    };
    setTrips(current => [plan, ...current]); setTripTitle(""); setTripDestination("");
    setTripStart(""); setTripEnd(""); setTripNotes(""); setToast("برنامه سفر در همین دستگاه ذخیره شد.");
  };
  const changeTripStatus = (id: string) => setTrips(current => current.map(trip => trip.id === id ? { ...trip, status: trip.status === "completed" ? "planning" : "completed" } : trip));
  const deleteTrip = (id: string) => { setTrips(current => current.filter(trip => trip.id !== id)); setToast("برنامه سفر حذف شد."); };
  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setToast("درخواست نصب کجاچی پذیرفته شد.");
    setInstallPrompt(null);
  };
  const openRegion = (region: string) => {
    setRegionFilter(region); setProvinceFilter("همه استان‌ها"); setTagFilter("همه موضوع‌ها"); setQuery(""); go("tourism");
  };
  const clearDestinationFilters = () => {
    setProvinceFilter("همه استان‌ها"); setTagFilter("همه موضوع‌ها"); setRegionFilter(""); setQuery("");
  };
  const addPackingItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = packingTitle.trim();
    if (!title) return;
    if (packingItems.some(item => normalizePackingTitle(item.title) === normalizePackingTitle(title))) {
      setToast("این مورد در چک‌لیست وجود دارد.");
      return;
    }
    setPackingItems(current => [{ id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), title, category: packingCategory, checked: false }, ...current]);
    setPackingTitle("");
    setToast("مورد جدید به چک‌لیست اضافه شد.");
  };
  const togglePackingItem = (id: string) => setPackingItems(current => current.map(item => item.id === id ? { ...item, checked: !item.checked } : item));
  const deletePackingItem = (id: string) => setPackingItems(current => current.filter(item => item.id !== id));
  const resetPackingChecks = () => { setPackingItems(current => current.map(item => ({ ...item, checked: false }))); setToast("علامت‌های چک‌لیست پاک شدند."); };

  const exportPersonalBackup = () => {
    const payload = { format: "kojachee-personal-backup", version: 1, exportedAt: new Date().toISOString(), trips, savedDestinationIds: saved, packingItems };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "kojachee-backup-" + localDate() + ".json";
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToast("نسخه پشتیبان اطلاعات سفر آماده شد.");
  };
  const importPersonalBackup = () => {
    const input = document.createElement("input"); input.type = "file"; input.accept = "application/json,.json";
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) return;
      if (file.size > 2 * 1024 * 1024) { setToast("حجم فایل پشتیبان بیش از حد مجاز است."); return; }
      try {
        const payload = JSON.parse(await file.text()) as { format?: string; version?: number; trips?: unknown; savedDestinationIds?: unknown; packingItems?: unknown };
        if (payload.format !== "kojachee-personal-backup" || payload.version !== 1 || !Array.isArray(payload.trips) || !Array.isArray(payload.savedDestinationIds)) throw new Error("Invalid backup schema");
        const allowedDestinations = new Set(catalogDestinations.map(destination => destination.id));
        const importedTrips: TripPlan[] = payload.trips.slice(0, 1000).flatMap((raw): TripPlan[] => {
          if (!raw || typeof raw !== "object") return [];
          const item = raw as Record<string, unknown>;
          if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 80) return [];
          const destinationId = typeof item.destinationId === "number" && allowedDestinations.has(item.destinationId) ? item.destinationId : null;
          const startDate = typeof item.startDate === "string" && isValidIsoDate(item.startDate) ? item.startDate : "";
          const endDate = typeof item.endDate === "string" && isValidIsoDate(item.endDate) ? item.endDate : "";
          if (!isValidDateRange(startDate, endDate)) return [];
          return [{
            id: typeof item.id === "string" && item.id ? item.id.slice(0, 100) : "import-" + Math.random().toString(36).slice(2),
            title: item.title.trim(), destinationId,
            startDate,
            endDate,
            notes: typeof item.notes === "string" ? item.notes.slice(0, 600) : "",
            status: item.status === "completed" ? "completed" : "planning",
            createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString()
          }];
        });
        const importedSaved = payload.savedDestinationIds.filter((id): id is number => typeof id === "number" && allowedDestinations.has(id));
        const importedPacking: PackingItem[] = Array.isArray(payload.packingItems)
          ? payload.packingItems.slice(0, 500).flatMap((raw): PackingItem[] => {
              if (!raw || typeof raw !== "object") return [];
              const item = raw as Record<string, unknown>;
              if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 80) return [];
              const category = typeof item.category === "string" && packingCategories.includes(item.category) ? item.category : "ضروری";
              return [{
                id: typeof item.id === "string" && item.id ? item.id.slice(0, 100) : "pack-import-" + Math.random().toString(36).slice(2),
                title: item.title.trim(), category, checked: item.checked === true
              }];
            })
          : [];
        const existingIds = new Set(trips.map(trip => trip.id));
        const uniqueTrips = importedTrips.filter(trip => {
          if (existingIds.has(trip.id)) return false;
          existingIds.add(trip.id);
          return true;
        });
        const nextSaved = Array.from(new Set([...saved, ...importedSaved]));
        const existingPackingIds = new Set(packingItems.map(item => item.id));
        const uniquePacking = importedPacking.filter(item => {
          if (existingPackingIds.has(item.id)) return false;
          existingPackingIds.add(item.id);
          return true;
        });
        setTrips(current => [...uniqueTrips.filter(trip => !current.some(existing => existing.id === trip.id)), ...current]);
        setSaved(current => Array.from(new Set([...current, ...importedSaved])));
        setPackingItems(current => [...uniquePacking.filter(item => !current.some(existing => existing.id === item.id)), ...current]);
        setToast("بازیابی انجام شد؛ " + uniqueTrips.length + " سفر، " + (nextSaved.length - saved.length) + " مقصد و " + uniquePacking.length + " مورد چک‌لیست اضافه شد.");
      } catch { setToast("فایل پشتیبان قابل خواندن نیست یا ساختار معتبری ندارد."); }
    };
    input.click();
  };

  const homeSectionNodes: Record<HomeSectionKey, ReactNode> = {
    hero: siteSettings.showHomeHero ? <section className="hero">{siteSettings.announcement && <div className="site-announcement">{siteSettings.announcement}</div>}<div className="hero-copy"><span className="eyebrow">{siteSettings.heroEyebrow}</span><h1>{siteSettings.heroTitle.split("\\n").map((line, index) => <span key={index}>{index > 0 && <br/>}{line}</span>)}</h1><p>{siteSettings.heroDescription}</p><button className="primary" onClick={() => go(siteSettings.heroButtonTarget)}>{siteSettings.heroButton} <ArrowLeft size={18}/></button></div><div className="hero-image" role="img" aria-label="چشم‌انداز طبیعت ایران">{siteSettings.heroImageUrl&&<img src={siteSettings.heroImageUrl} alt="چشم‌انداز طبیعت ایران" loading="eager" fetchPriority="high" decoding="async"/>}</div></section> : null,
    search: siteSettings.showHomeSearch && siteSettings.enableTourism ? <section className="searchbox home-search"><Search/><input aria-label="جست‌وجوی مقصد" placeholder={siteSettings.homeSearchPlaceholder} value={query} onChange={event => { setQuery(event.target.value); setRegionFilter(""); go("tourism"); }}/><button onClick={() => go("tourism")}>{siteSettings.homeSearchButton}</button></section> : null,
    destinations: siteSettings.showHomeDestinations && siteSettings.enableTourism ? <>
      {!publicDestinationsLive && <div className="demo-notice">مقصدهای این بخش نمونهٔ نمایشی هستند؛ پس از انتشار مقصدهای واقعی در پنل مدیریت، اطلاعات اصلی جایگزین می‌شوند.</div>}
      <div className="sectionhead"><div><span className="eyebrow">{siteSettings.homeDestinationsEyebrow}</span><h2>{siteSettings.homeDestinationsTitle}</h2></div><button className="textbtn" onClick={() => go(siteSettings.homeDestinationsButtonTarget)}>{siteSettings.homeDestinationsButton} <ArrowLeft size={16}/></button></div>
      <DestinationGrid items={(publicDestinations.some(item => item.featured) ? publicDestinations.filter(item => item.featured) : publicDestinations).slice(0, 3)} saved={saved} toggle={toggleSaved} open={setSelectedDestination}/>
    </> : null,
    features: siteSettings.showHomeFeatures ? <section className="feature-strip" aria-label="دسترسی سریع"><button type="button" className="feature-card" onClick={() => { setQuery(""); setRegionFilter(""); setProvinceFilter("همه استان‌ها"); setTagFilter("همه موضوع‌ها"); go("tourism"); }} aria-label={siteSettings.homeFeature1Title + "؛ مشاهده مقصدهای گردشگری"}><Mountain/><b>{siteSettings.homeFeature1Title}</b><small>{siteSettings.homeFeature1Description}</small><span className="feature-card-action">مشاهده مقصدها <ArrowLeft size={14}/></span></button>{siteSettings.enableMap && <button type="button" className="feature-card" onClick={() => go("map")} aria-label={siteSettings.homeFeature2Title + "؛ باز کردن نقشه ایران"}><Map/><b>{siteSettings.homeFeature2Title}</b><small>{siteSettings.homeFeature2Description}</small><span className="feature-card-action">باز کردن نقشه <ArrowLeft size={14}/></span></button>}{siteSettings.enableStore && <button type="button" className="feature-card" onClick={() => go("store")} aria-label={siteSettings.homeFeature3Title + "؛ مشاهده تجهیزات سفر"}><Tent/><b>{siteSettings.homeFeature3Title}</b><small>{siteSettings.homeFeature3Description}</small><span className="feature-card-action">مشاهده تجهیزات <ArrowLeft size={14}/></span></button>}</section> : null,
    store: siteSettings.showHomeStore && siteSettings.enableStore ? <section className="home-shop-banner"><div className="home-shop-photo" role="img" aria-label="تجهیزات کمپینگ در طبیعت">{siteSettings.homeShopImageUrl&&<img src={siteSettings.homeShopImageUrl} alt="تجهیزات کمپینگ در طبیعت" loading="lazy" decoding="async"/>}</div><div className="home-shop-content"><span className="eyebrow">{siteSettings.homeShopEyebrow}</span><h2>{siteSettings.homeShopTitle}</h2><p>{siteSettings.homeShopDescription}</p><button className="secondary-action" onClick={() => go(siteSettings.homeShopButtonTarget)}>{siteSettings.homeShopButton} <ArrowLeft size={16}/></button></div></section> : null,
    planner: siteSettings.showHomePlanner && siteSettings.enableTrips ? <section className="home-planner"><div><span className="eyebrow">{siteSettings.homePlannerEyebrow}</span><h2>{siteSettings.homePlannerTitle}</h2><p>{siteSettings.homePlannerDescription}</p></div><button className="primary" onClick={() => go(siteSettings.homePlannerButtonTarget)}>{siteSettings.homePlannerButton} <ArrowLeft size={17}/></button></section> : null
  };
  const orderedHomeSections = [...siteSettings.homeSectionOrder, ...(["hero", "search", "destinations", "features", "store", "planner"] as HomeSectionKey[]).filter(section => !siteSettings.homeSectionOrder.includes(section))];

  return <div className="app">
    <header className="top">
      <button className="iconbtn" onClick={() => setMenu(!menu)} aria-label="باز کردن منو" aria-expanded={menu}><Menu /></button>
      <button className="brand" onClick={() => go("home")} aria-label="صفحه اصلی کجاچی">{siteSettings.logoUrl ? <img className="brand-logo-image" src={siteSettings.logoUrl} alt={siteSettings.brandName} loading="eager" decoding="async"/> : <span className="brandmark">ک</span>}<span><b>{siteSettings.brandName}</b><small>{siteSettings.tagline}</small></span></button>
      <div className={"connection-state " + (online ? "is-online" : "is-offline")} title={online ? "اتصال اینترنت برقرار است" : "اتصال اینترنت قطع است"}>{online ? <Wifi size={15}/> : <WifiOff size={15}/>}<span>{online ? "آنلاین" : "آفلاین"}</span></div>
      {installPrompt && <button className="installbtn" onClick={installApp}><Download size={16}/> نصب اپ</button>}
      <button className="stafflink" onClick={() => go("management")}>مدیریت کسب‌وکار</button>
      {!siteSettings.maintenanceMode && <button className="accountbtn" type="button" onClick={() => setAccountOpen(true)}><Users size={18}/>حساب من</button>}
      {!siteSettings.maintenanceMode && siteSettings.enableStore && publicProductsLive && publicProducts.some(product => (product.stockQuantity ?? 0) > 0) && <button className="cartbtn" onClick={() => { go("store"); setCartOpen(true); }} aria-label={"سبد خرید، " + count + " کالا"}><ShoppingBag size={19}/>{count > 0 && <i>{count}</i>}</button>}
    </header>
    {menu && <div className="menupanel" role="menu">{visibleNav.map(item => <button key={item.id} role="menuitem" onClick={() => go(item.id)}><item.icon size={18}/>{item.label}</button>)}<button role="menuitem" onClick={() => go("management")}><ShieldCheck size={18}/>پنل مدیریت</button></div>}

    <main>
      {siteSettings.maintenanceMode && tab !== "management" ? <section className="empty maintenance-screen" role="status"><Mountain/><b>کجاچی موقتاً در حال به‌روزرسانی است</b><span>{siteSettings.maintenanceMessage}</span><button className="primary" onClick={() => go("management")}>ورود مدیر <ShieldCheck size={16}/></button></section> : <>
      {tab === "home" && <>
        {orderedHomeSections.map(section => <Fragment key={section}>{homeSectionNodes[section]}</Fragment>)}
      </>}

      {tab === "tourism" && <>
        <PageTitle eyebrow="ایران را دوباره کشف کن" title="مقصدهای گردشگری" desc={siteSettings.tourismIntro}/>
        {!publicDestinationsLive && <div className="demo-notice">فهرست فعلی مقصدها نمونهٔ اولیه است و هنوز از کاتالوگ واقعی سرور منتشر نشده است.</div>}
        <section className="searchbox destination-search"><Search/><input aria-label="جست‌وجوی مقصد" placeholder="نام مقصد، استان یا ویژگی..." value={query} onChange={event => setQuery(event.target.value)}/>{query && <button className="clearsearch" onClick={() => setQuery("")}>پاک‌کردن</button>}</section>
        <div className="destination-filters"><div className="filter-label"><SlidersHorizontal size={17}/> فیلتر مقصدها</div>
          <label><span>استان</span><select value={provinceFilter} onChange={event => { setProvinceFilter(event.target.value); setRegionFilter(""); }} aria-label="فیلتر استان">{provinceOptions.map(item => <option key={item}>{item}</option>)}</select></label>
          <label><span>نوع جاذبه</span><select value={tagFilter} onChange={event => setTagFilter(event.target.value)} aria-label="فیلتر نوع جاذبه">{tagOptions.map(item => <option key={item}>{item}</option>)}</select></label>
          {(regionFilter || provinceFilter !== "همه استان‌ها" || tagFilter !== "همه موضوع‌ها" || query) && <button className="resetfilters" onClick={clearDestinationFilters}>حذف فیلترها <X size={14}/></button>}
        </div>
        {regionFilter && <div className="active-filter">منطقه انتخاب‌شده: {regionFilter} <button onClick={() => setRegionFilter("")}>×</button></div>}
        <p className="result-count">{filteredDestinations.length} مقصد در فهرست فعلی</p>
        <DestinationGrid items={filteredDestinations} saved={saved} toggle={toggleSaved} open={setSelectedDestination}/>
        {filteredDestinations.length === 0 && <div className="empty"><Search/><b>{publicDestinationsLive && publicDestinations.length === 0 ? "هنوز مقصد تأییدشده‌ای منتشر نشده است" : "مقصدی پیدا نشد"}</b><span>{publicDestinationsLive && publicDestinations.length === 0 ? "پس از ثبت منبع معتبر، تأیید و انتشار مقصد در پنل مدیریت، این فهرست تکمیل می‌شود." : "فیلترها را تغییر بده یا عبارت دیگری جست‌وجو کن."}</span>{(query || provinceFilter !== "همه استان‌ها" || tagFilter !== "همه موضوع‌ها" || regionFilter) && <button className="textbtn" onClick={clearDestinationFilters}>نمایش همه مقصدها</button>}</div>}
        <p className="notice">{publicCatalogLoading ? "در حال دریافت مقصدهای منتشرشده از پایگاه داده…" : publicDestinationsLive ? "این فهرست از مقصدهای منتشرشده در پایگاه داده کجاچی دریافت شده است. اطلاعات هر مقصد باید پیش از انتشار توسط تحریریه بررسی شود." : "در حال نمایش مقصدهای نمونه اولیه؛ با انتشار مقصد از پنل مدیریت، فهرست عمومی به‌صورت خودکار از پایگاه داده به‌روزرسانی می‌شود."}</p>
      </>}

      {tab === "map" && <Suspense fallback={<section className="auth-gate"><p>در حال آماده‌سازی نقشه کجاچی…</p></section>}><MapExplorer onExit={() => go("home")}/></Suspense>}

      {tab === "store" && <>
        <PageTitle eyebrow="تجهیزات راه و طبیعت" title="فروشگاه کجاچی" desc={!publicProductsLive ? "در حال نمایش فهرست نمونه اولیه؛ قیمت‌ها و تصاویر نمایشی‌اند و قابل سفارش نیستند." : publicProducts.length === 0 ? "هنوز محصولی برای فروشگاه کجاچی منتشر نشده است." : publicProducts.some(product => (product.stockQuantity ?? 0) > 0) ? siteSettings.storeIntro+" ثبت سفارش به‌صورت پرداخت در محل." : siteSettings.storeIntro+" محصولات منتشرشده فعلاً موجودی قابل سفارش ندارند."}/>
        {!publicProductsLive && <div className="demo-notice">این فهرست فقط برای نمایش طراحی است؛ هیچ قیمت یا کالایی تا زمان انتشار از پنل مدیریت قابل سفارش نیست.</div>}
        {publicProductsLive && publicProducts.length === 0 && <div className="demo-notice">هنوز محصولی در کاتالوگ سرور منتشر نشده است. پس از تأیید و انتشار محصول در پنل مدیریت، در این بخش نمایش داده می‌شود.</div>}{publicProductsLive && publicProducts.length > 0 && !publicProducts.some(product => (product.stockQuantity ?? 0) > 0) && <div className="demo-notice">محصولات منتشرشده موجودی قابل سفارش ندارند. برای فعال‌کردن خرید، موجودی واقعی را از بخش «انبار» ثبت کن.</div>}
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
        {count > 0 && publicProductsLive && <aside className="checkout"><div><b>سبد خرید</b><small>{count} کالا · {toman(total)}</small></div><button className="primary" onClick={() => setCartOpen(true)}>مرور سبد خرید</button></aside>}
        {!publicProductsLive
          ? <p className="notice">فهرست فعلی نمونه اولیه است؛ قیمت‌ها و تصاویر نمایشی‌اند و امکان ثبت سفارش ندارند. برای فعال‌سازی فروش، محصول واقعی را از «داده‌های سرور» منتشر و موجودی آن را در «انبار» ثبت کن.</p>
          : publicProducts.length === 0
            ? <p className="notice">هنوز محصولی منتشر نشده است؛ فهرست نمونه به‌جای داده واقعی نمایش داده نمی‌شود.</p>
            : publicProducts.some(product => (product.stockQuantity ?? 0) > 0)
            ? <p className="notice">قیمت، موجودی و تعرفه ارسال هر محصول از پایگاه داده خوانده می‌شود. هزینه ارسال هر سفارش با توجه به کالاها و تعدادشان محاسبه و در سرور کنترل می‌شود؛ درگاه پرداخت آنلاین هنوز متصل نیست.</p>
            : <p className="notice">محصولات منتشرشده فعلاً موجودی قابل سفارش ندارند. پس از ثبت موجودی واقعی در بخش «انبار»، امکان افزودن کالا به سبد فراهم می‌شود.</p>}
      </>}

      {tab === "trips" && <>
        <PageTitle eyebrow="برنامه‌ریز شخصی" title="سفرهای من" desc="ایده‌های سفرت را ثبت کن، مقصد انتخاب کن و تاریخ و یادداشت‌ها را کنار هم نگه دار."/>
        <div className="planner-sync-status" role="status"><span className={plannerCloudUserId&&plannerCloudReady?"connected":""}>{plannerSyncBusy?"در حال همگام‌سازی…":plannerSyncNotice}</span>{!plannerCloudUserId&&<button type="button" className="textbtn" onClick={()=>setAccountOpen(true)}>ورود برای همگام‌سازی <ArrowLeft size={14}/></button>}{plannerCloudUserId&&!plannerCloudReady&&<button type="button" className="textbtn" onClick={()=>setPlannerSyncAttempt(value=>value+1)}>تلاش مجدد <ArrowLeft size={14}/></button>}</div>
        <section className="backup-tools" aria-label="پشتیبان اطلاعات سفر">
          <div><b>پشتیبان اطلاعات شخصی</b><small>سفرها و مقصدهای ذخیره‌شده را برای انتقال به دستگاه دیگر نگه دار.</small></div>
          <div className="backup-actions">
            <button type="button" className="secondary-action" onClick={exportPersonalBackup}><Download size={16}/>دانلود پشتیبان</button>
            <button type="button" className="secondary-action" onClick={importPersonalBackup}><Upload size={16}/>بازیابی پشتیبان</button>
          </div>
        </section>
        <section className="packing-panel" aria-label="چک‌لیست آماده سفر">
          <div className="packing-header">
            <div><span className="eyebrow">قبل از حرکت</span><h2>چک‌لیست سفر</h2><p>وسایل و کارهای مهم را علامت بزن و موردهای مخصوص سفر خودت را اضافه کن.</p></div>
            <div className="packing-progress"><b>{packingItems.filter(item => item.checked).length} / {packingItems.length}</b><small>{packingItems.length ? Math.round(packingItems.filter(item => item.checked).length / packingItems.length * 100) + "٪ آماده سفر" : "هنوز موردی ثبت نشده"}</small><div className="progress-track" role="progressbar" aria-label="پیشرفت آماده‌سازی سفر" aria-valuemin={0} aria-valuemax={100} aria-valuenow={packingItems.length ? Math.round(packingItems.filter(item => item.checked).length / packingItems.length * 100) : 0}><span style={{ width: (packingItems.length ? Math.round(packingItems.filter(item => item.checked).length / packingItems.length * 100) : 0) + "%" }}/></div></div>
          </div>
          <form className="packing-add" onSubmit={addPackingItem}>
            <input aria-label="مورد جدید چک‌لیست" value={packingTitle} onChange={event => setPackingTitle(event.target.value)} maxLength={80} placeholder="یک وسیله یا کار جدید بنویس..." required/>
            <select aria-label="دسته‌بندی چک‌لیست" value={packingCategory} onChange={event => setPackingCategory(event.target.value)}>{packingCategories.map(category => <option key={category}>{category}</option>)}</select>
            <button type="submit" className="primary"><Plus size={16}/>افزودن</button>
          </form>
          <div className="packing-groups">
            {packingCategories.map(category => {
              const items = packingItems.filter(item => item.category === category);
              if (!items.length) return null;
              return <section className="packing-group" key={category}>
                <h3>{category}<span>{items.filter(item => item.checked).length}/{items.length}</span></h3>
                <div>{items.map(item => <div className={"packing-item " + (item.checked ? "packing-checked" : "")} key={item.id}>
                  <label><input type="checkbox" checked={item.checked} onChange={() => togglePackingItem(item.id)}/><span>{item.title}</span></label>
                  <button type="button" aria-label={"حذف " + item.title} onClick={() => deletePackingItem(item.id)}><X size={15}/></button>
                </div>)}</div>
              </section>;
            })}
            {packingItems.length === 0 && <div className="packing-empty">چک‌لیست خالی است؛ اولین مورد را اضافه کن.</div>}
          </div>
          <div className="packing-footer"><small>این فهرست در همین مرورگر ذخیره می‌شود و در فایل پشتیبان سفر هم قرار می‌گیرد.</small><button type="button" onClick={resetPackingChecks}>پاک‌کردن همه تیک‌ها</button></div>
        </section>

        <form className="tripform tripform-advanced" onSubmit={createTrip}>
          <div className="tripform-heading"><Route/><div><b>ساخت برنامه سفر</b><small>برنامه‌ها فقط روی همین دستگاه ذخیره می‌شوند.</small></div></div>
          <label className="field-wide"><span>عنوان سفر *</span><input required maxLength={80} value={tripTitle} onChange={event => setTripTitle(event.target.value)} placeholder="مثلاً سفر سه‌روزه به جنگل‌های شمال"/></label>
          <label><span>مقصد (اختیاری)</span><select value={tripDestination} onChange={event => setTripDestination(event.target.value)}><option value="">هنوز انتخاب نکرده‌ام</option>{publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
          <label><span>تاریخ شروع</span><input type="date" min={localDate()} value={tripStart} onChange={event => setTripStart(event.target.value)}/></label>
          <label><span>تاریخ پایان</span><input type="date" min={tripStart || localDate()} value={tripEnd} onChange={event => setTripEnd(event.target.value)}/></label>
          <label className="field-wide"><span>یادداشت‌ها و کارهای لازم</span><textarea rows={3} maxLength={600} value={tripNotes} onChange={event => setTripNotes(event.target.value)} placeholder="وسایل موردنیاز، هم‌سفرها، مسیر یا نکته‌های مهم..."/></label>
          <div className="tripform-actions"><small>اطلاعات در حافظه مرورگر ذخیره می‌شود.</small><button className="primary" type="submit">ذخیره برنامه سفر <Plus size={17}/></button></div>
        </form>
        <div className="sectionhead trips-head"><div><span className="eyebrow">برنامه‌های شخصی</span><h2>فهرست سفرها <span className="count-pill">{trips.length}</span></h2></div></div>
        {trips.length > 0 ? <div className="triplist">{trips.map(trip => {
          const destination = publicDestinations.find(item => item.id === trip.destinationId);
          return <article className={"trip-card " + (trip.status === "completed" ? "trip-completed" : "")} key={trip.id}>
            <div className="trip-card-icon"><Backpack/></div><div className="trip-card-main">
              <div className="trip-card-title"><h3>{trip.title}</h3><span className={trip.status === "completed" ? "status-done" : "status-planning"}>{trip.status === "completed" ? "انجام‌شده" : "در برنامه"}</span></div>
              {destination && <small className="trip-destination"><MapPin size={14}/>{destination.name} · {destination.province}</small>}
              {(trip.startDate || trip.endDate) && <small className="trip-dates"><CalendarDays size={14}/>{trip.startDate || "تاریخ شروع تعیین نشده"}{trip.endDate ? " تا " + trip.endDate : ""}</small>}
              {trip.notes && <p>{trip.notes}</p>}
              <div className="trip-card-actions"><button onClick={() => changeTripStatus(trip.id)}><CheckCircle2 size={15}/>{trip.status === "completed" ? "بازگرداندن به برنامه" : "علامت‌گذاری انجام‌شده"}</button><button className="delete-trip" onClick={() => deleteTrip(trip.id)}><Trash2 size={15}/>حذف</button></div>
            </div>
          </article>;
        })}</div> : <div className="empty"><Backpack/><b>هنوز برنامه سفری نداری</b><span>اولین سفر را با فرم بالا بساز یا از صفحه مقصدها یک مکان را انتخاب کن.</span></div>}
        <div className="sectionhead saved-head"><div><span className="eyebrow">برای بعداً نگه داشته‌ای</span><h2>مقصدهای ذخیره‌شده <span className="count-pill">{saved.length}</span></h2></div><button className="textbtn" onClick={() => go("tourism")}>کشف مقصدها <ArrowLeft size={16}/></button></div>
        {saved.length > 0 ? <DestinationGrid items={publicDestinations.filter(destination => saved.includes(destination.id))} saved={saved} toggle={toggleSaved} open={setSelectedDestination}/> : <div className="saved-empty"><BookmarkCheck/><span>هنوز مقصدی ذخیره نکرده‌ای.</span><button className="textbtn" onClick={() => go("tourism")}>دیدن مقصدها</button></div>}
      </>}

      {tab === "content" && <section className="public-content-page">
        {publicPageLoading && <div className="empty" role="status">در حال بارگذاری صفحه…</div>}
        {!publicPageLoading && publicPageError && <div className="empty" role="alert">بارگذاری صفحه انجام نشد. {publicPageError}</div>}
        {!publicPageLoading && !publicPageError && !publicPage && <div className="empty"><b>این صفحه پیدا نشد یا هنوز منتشر نشده است.</b><button className="textbtn" onClick={() => { window.history.replaceState({}, "", window.location.pathname); setPublicPageSlug(""); setTab("home"); }}>بازگشت به صفحه اصلی</button></div>}
        {publicPage && <>
          <button className="textbtn" onClick={() => { window.history.replaceState({}, "", window.location.pathname); setPublicPageSlug(""); setPublicPage(null); setTab("home"); }}>بازگشت به کجاچی <ArrowLeft size={16}/></button>
          <PageTitle eyebrow="مطالب و راهنمای کجاچی" title={publicPage.title} desc={publicPage.summary || "مطالب گردشگری و راهنمای سفر کجاچی"}/>
          <article className="public-content-body">
            {(Array.isArray(publicPage.content) ? publicPage.content : []).map((raw, index) => {
              const block = raw && typeof raw === "object" ? raw as {type?:string;text?:string;url?:string;alt?:string} : {};
              const text = block.text || "";
              if (block.type==="heading") return text?<h2 key={index}>{text}</h2>:null;
              if (block.type==="quote") return text?<blockquote key={index} className="public-content-quote">{text}</blockquote>:null;
              if (block.type==="list") return text?<ul key={index} className="public-content-list">{text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul>:null;
              if (block.type==="image") { const url=safePageUrl(block.url); return url?<figure key={index} className="public-content-image"><img src={url} alt={block.alt||text||"تصویر مطلب کجاچی"} loading="lazy" decoding="async"/>{text&&<figcaption>{text}</figcaption>}</figure>:null; }
              if (block.type==="button") { const url=safePageUrl(block.url); return url&&text?<a key={index} className="primary public-content-button" href={url}>{text} <ArrowLeft size={16}/></a>:null; }
              return text?<p key={index}>{text}</p>:null;
            })}
          </article>
        </>}
      </section>}

      {tab === "management" && <>
        <PageTitle eyebrow="فضای مدیر سایت" title="مرکز مدیریت کجاچی" desc="مدیریت تنظیمات مرکزی، داده‌های سرور و عملیات روزانه اپلیکیشن از یک پنل واحد."/>
        <Suspense fallback={<section className="auth-gate"><p>در حال بارگذاری پنل مدیریت…</p></section>}><AdminAuthGate><AdminConsole settings={siteSettings} onChange={setSiteSettings} products={catalogProducts} onProductsChange={setCatalogProducts} destinations={catalogDestinations} onDestinationsChange={setCatalogDestinations}/></AdminAuthGate></Suspense>
      </>}
      </>}
    </main>

    <footer><div className="footbrand">{siteSettings.brandName} <small>{siteSettings.tagline}</small></div><p>{siteSettings.footerText}</p>
      <div className="footer-content-links" aria-label="صفحات کجاچی">{publicPages.map(page=><a key={page.slug} href={window.location.origin+window.location.pathname+"?page="+encodeURIComponent(page.slug)}>{page.title}</a>)}</div>
      <div className="footer-contact-links">
        {siteSettings.contactPhone && <a href={"tel:"+siteSettings.contactPhone}>تماس با ما</a>}
        {siteSettings.whatsapp && <a href={"https://wa.me/"+siteSettings.whatsapp.replace(/\D/g,"")} target="_blank" rel="noopener noreferrer">واتساپ</a>}
        {siteSettings.supportEmail && <a href={"mailto:"+siteSettings.supportEmail}>ایمیل پشتیبانی</a>}
        {siteSettings.instagramUrl && <a href={siteSettings.instagramUrl} target="_blank" rel="noopener noreferrer">اینستاگرام</a>}
      </div>
      <small>نسخه در حال توسعه · KOJACHEE</small></footer>
    {selectedDestination !== null && <DestinationModal destination={publicDestinations.find(d => d.id === selectedDestination)!} live={publicDestinationsLive} close={() => setSelectedDestination(null)} save={() => toggleSaved(selectedDestination)} saved={saved.includes(selectedDestination)} plan={() => addTrip(selectedDestination)}/> }
    {selectedProduct !== null && <ProductModal product={publicProducts.find(product => product.id === selectedProduct)!} live={publicProductsLive} available={(publicProducts.find(product => product.id === selectedProduct)?.stockQuantity ?? 0) > 0} close={() => setSelectedProduct(null)} add={() => { setCart(current => ({ ...current, [selectedProduct]: (current[selectedProduct] || 0) + 1 })); setSelectedProduct(null); setToast("محصول به سبد خرید اضافه شد."); }}/>}
    {cartOpen && <CartModal items={publicProducts.filter(product => (cart[product.id] || 0) > 0)} cart={cart} live={publicProductsLive} shippingFee={shippingTotal} change={(id, delta) => setCart(current => ({ ...current, [id]: Math.min(publicProducts.find(product => product.id === id)?.stockQuantity ?? 0, 20, Math.max(0, (current[id] || 0) + delta)) }))} total={total} checkout={() => { setCartOpen(false); setCheckoutOpen(true); }} close={() => setCartOpen(false)} clear={() => { setCart({}); setCartOpen(false); setToast("سبد خرید پاک شد."); }}/>}
    {checkoutOpen && <CheckoutModal items={publicProducts.filter(product => (cart[product.id] || 0) > 0)} cart={cart} shippingFee={shippingTotal} close={() => setCheckoutOpen(false)} onSuccess={orderNumber => { setCheckoutOpen(false); setCart({}); setToast("سفارش شماره "+orderNumber+" با موفقیت ثبت شد."); }}/>}
    {accountOpen && <CustomerAccountModal close={() => setAccountOpen(false)}/>}
    {selectedModule && <ModuleModal module={adminModules.find(item => item.name === selectedModule)!} close={() => setSelectedModule(null)}/>}
    {toast && <div className="toast" role="status">{toast}</div>}
    {(!siteSettings.maintenanceMode || tab === "management") && <nav className="bottomnav" aria-label="ناوبری اصلی">{visibleNav.map(item => <button key={item.id} className={tab === item.id ? "active" : ""} onClick={() => go(item.id)} aria-current={tab === item.id ? "page" : undefined}><item.icon size={20}/><span>{item.label}</span></button>)}</nav>}
  </div>;
}

function PageTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return <div className="pagetitle"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
}
function DestinationGrid({ items, saved, toggle, open }: { items: typeof destinations; saved: number[]; toggle: (id: number) => void; open: (id: number) => void }) {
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
function DestinationModal({ destination, live, close, save, saved, plan }: { destination: typeof destinations[number]; live: boolean; close: () => void; save: () => void; saved: boolean; plan: () => void }) {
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

function ProductModal({ product, live, available, close, add }: { product: typeof products[number]; live: boolean; available: boolean; close: () => void; add: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="productmodal" role="dialog" aria-modal="true" aria-label={"جزئیات " + product.name} onClick={event => event.stopPropagation()}>
    <button className="modalclose" onClick={close} aria-label="بستن"><X/></button>
    <div className="productmodal-visual">
      {product.image
        ? <img src={product.image} alt={(live ? "تصویر محصول " : "تصویر نمونه مشابه از ") + product.name} loading="lazy" decoding="async"/>
        : <div className="productmodal-image-placeholder"><Package size={38}/><span>تصویر این محصول ثبت نشده است</span></div>}
      <span className="productmodal-image-status">{live ? (product.image ? "تصویر ثبت‌شده" : "بدون تصویر") : "تصویر نمونه مشابه"}</span>
    </div>
    <div className="productmodal-content"><span className="eyebrow">{product.category} · {live ? "اطلاعات منتشرشده" : "نمونه اولیه"}</span><h2>{product.name}</h2><p>{product.description?.trim() || (live ? "توضیحات تکمیلی این کالا هنوز ثبت نشده است؛ پیش از خرید مشخصات فنی را از فروشنده استعلام کن." : "این کالا و اطلاعات آن نمونه اولیه است و برای سفارش واقعی تأیید نشده است.")}</p>
      {(product.brand || product.sku || product.barcode || product.unit) && <div className="productmodal-identifiers">{product.brand && <span><small>برند</small><b>{product.brand}</b></span>}{product.sku && <span><small>کد کالا</small><b>{product.sku}</b></span>}{product.barcode && <span><small>بارکد</small><b>{product.barcode}</b></span>}{product.unit && <span><small>واحد فروش</small><b>{product.unit}</b></span>}</div>}
      {live && <div className="productmodal-meta"><div><small>وضعیت موجودی</small><b>{available ? "موجود" : "ناموجود"}</b></div><div><small>هزینه پایه ارسال</small><b>{toman(product.shippingFeeToman ?? 0)}</b></div><div><small>هر واحد اضافه</small><b>{toman(product.shippingAdditionalUnitToman ?? 0)}</b></div></div>}
      <div className="productmodal-prices">{product.compareAtPrice && product.compareAtPrice > product.price && <del>{toman(product.compareAtPrice)}</del>}<strong className="product-price">{toman(product.price)}</strong></div><button className="primary" onClick={add} disabled={!live || !available}>{!live ? "نمونه · غیرقابل سفارش" : available ? "افزودن به سبد" : "ناموجود"} <ShoppingBag size={16}/></button><small className="notice">{!live ? "قیمت و تصویر این محصول نمونه‌اند و به معنی موجودی یا امکان ثبت سفارش واقعی نیستند." : available ? "ثبت سفارش به‌صورت پرداخت در محل انجام می‌شود؛ پرداخت آنلاین هنوز متصل نیست." : "موجودی این محصول در حال حاضر صفر است."}</small></div>
  </section></div>;
}

function CartModal({ items, cart, live, shippingFee, change, total, checkout, close, clear }: { items: typeof products; cart: Record<number, number>; live: boolean; shippingFee: number; change: (id: number, delta: number) => void; total: number; checkout: () => void; close: () => void; clear: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="cartmodal" role="dialog" aria-modal="true" aria-label="سبد خرید" onClick={event => event.stopPropagation()}>
    <div className="cartmodalhead"><div><span className="eyebrow">مرور انتخاب‌ها</span><h2>سبد خرید شما</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
    {items.length ? <>{items.map(product => <article className="cartline" key={product.id}><div className="cartlineinfo"><b>{product.name}</b><small>{toman(product.price)} برای هر عدد</small><small>ارسال این کالا: {toman((product.shippingFeeToman ?? 0) + Math.max(0, (cart[product.id] || 0) - 1) * (product.shippingAdditionalUnitToman ?? 0))}</small></div><div className="qty"><button aria-label={"کاهش " + product.name} onClick={() => change(product.id, -1)}><Minus/></button><strong>{cart[product.id] || 0}</strong><button aria-label={"افزایش " + product.name} disabled={(cart[product.id] || 0) >= Math.min(product.stockQuantity ?? 0, 20)} onClick={() => change(product.id, 1)}><Plus/></button></div><b className="cartlinetotal">{toman(product.price * (cart[product.id] || 0))}</b></article>)}
      <div className="cartmodalfoot"><div><small>جمع کالاها</small><strong>{toman(total)}</strong></div><button className="secondary-action" onClick={clear}><Trash2 size={16}/>پاک‌کردن سبد</button></div><div className="checkout-summary"><div><span>هزینه ارسال محاسبه‌شده</span><b>{toman(shippingFee)}</b></div><div className="checkout-total"><span>جمع کل با ارسال</span><b>{toman(total+shippingFee)}</b></div></div>
      {live && items.length > 0 && <button className="primary checkout-start" type="button" onClick={checkout} >ادامه و ثبت سفارش پرداخت در محل <ArrowLeft size={16}/></button>}
    </> : <div className="empty">سبد خرید خالی است.</div>}
    <p className="notice">{!live ? "این سبد فقط برای مرور انتخاب‌هاست و امکان ثبت سفارش ندارد." : "هزینه ارسال بر اساس تعرفه هر محصول و تعداد آن محاسبه شده است. مبلغ نهایی در سرور دوباره بررسی می‌شود."}</p>
  </section></div>;
}
function CheckoutModal({ items, cart, shippingFee, close, onSuccess }: { items: typeof products; cart: Record<number, number>; shippingFee: number; close: () => void; onSuccess: (orderNumber: string) => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!supabase) { setMessage("اتصال حساب کاربری در دسترس نیست."); return; }
    let active = true;
    supabase.auth.getSession().then(({data}) => { if (active) setSession(data.session); });
    const {data: listener} = supabase.auth.onAuthStateChange((_event, next) => { if (active) setSession(next); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  const authenticate = async () => {
    if (!supabase || busy) return;
    if (!email.trim() || !password || (authMode === "signup" && password.length < 10)) { setMessage(authMode === "signup" ? "ایمیل معتبر و رمز عبور حداقل ۱۰ نویسه‌ای وارد کن." : "ایمیل و رمز عبور را وارد کن."); return; }
    if (authMode === "signup" && recipientName.trim().length < 2) { setMessage("برای ساخت حساب، نام تحویل‌گیرنده را وارد کن."); return; }
    setBusy(true); setMessage("");
    const result = authMode === "signup"
      ? await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:recipientName.trim()}}})
      : await supabase.auth.signInWithPassword({email:email.trim(),password});
    setBusy(false);
    if (result.error) { setMessage("ورود یا ساخت حساب ناموفق بود: "+result.error.message); return; }
    if (authMode === "signup" && !result.data.session) {
      setMessage("حساب ایجاد شد. ابتدا ایمیل را تأیید کن، سپس با همان اطلاعات وارد شو.");
      setAuthMode("signin");
      return;
    }
    setSession(result.data.session);
    setPassword("");
    setMessage("حساب کاربری با موفقیت تأیید شد؛ اکنون سفارش را ثبت کن.");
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
    const {data,error} = await supabase.rpc("create_cod_order",{
      p_items:orderItems,
      p_shipping_address:{recipient_name:recipientName.trim(),phone:phone.trim(),address:address.trim()},
      p_customer_note:note.trim() || null
    });
    setBusy(false);
    if (error) { setMessage("ثبت سفارش انجام نشد: "+error.message); return; }
    const first = Array.isArray(data) ? data[0] : data;
    onSuccess(String(first?.order_number ?? "ثبت‌شده"));
  };
  const fee = shippingFee;
  const goodsTotal = items.reduce((sum,p)=>sum+p.price*(cart[p.id]||0),0);
  return <div className="modalback" role="presentation" onClick={close}>
    <section className="cartmodal checkoutmodal" role="dialog" aria-modal="true" aria-label="ثبت سفارش پرداخت در محل" onClick={event => event.stopPropagation()}>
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
        <label>توضیحات سفارش (اختیاری)<textarea value={note} onChange={event=>setNote(event.target.value)} maxLength={1000} rows={2}/></label>
        <div className="checkout-summary"><div><span>جمع کالاها</span><b>{toman(goodsTotal)}</b></div><div><span>هزینه ارسال (محاسبه‌شده از تعرفه کالاها)</span><b>{toman(fee)}</b></div><div className="checkout-total"><span>مبلغ قابل پرداخت در محل</span><b>{toman(goodsTotal+fee)}</b></div></div>
        {message && <p className="auth-message" role="alert">{message}</p>}
        <button className="primary" type="submit" disabled={busy || !session || !items.length}>{busy?"در حال ثبت سفارش…":"ثبت سفارش و پرداخت در محل"}</button>
        <small className="notice">درگاه پرداخت آنلاین هنوز متصل نیست. ثبت سفارش پس از بررسی موجودی سرور انجام می‌شود.</small>
      </form>
    </section>
  </div>;
}
function CustomerAccountModal({close}:{close:()=>void}) {
  const [session,setSession]=useState<Session|null>(null);
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [fullName,setFullName]=useState("");
  const [mode,setMode]=useState<"signin"|"signup">("signin");
  const [orders,setOrders]=useState<Array<Record<string,any>>>([]);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    if(!supabase)return;
    let active=true;
    supabase.auth.getSession().then(({data})=>{if(active)setSession(data.session);});
    const {data:listener}=supabase.auth.onAuthStateChange((_event,next)=>{if(active)setSession(next);});
    return()=>{active=false;listener.subscription.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(!session){setOrders([]);return;}
    let active=true;setLoading(true);
    void getMyOrders().then(rows=>{if(active)setOrders(rows as Array<Record<string,any>>);})
      .catch(error=>{if(active)setMessage(error instanceof Error?error.message:"بارگذاری سفارش‌ها ناموفق بود.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[session]);
  const authenticate=async()=>{
    if(!supabase||busy)return;
    if(!email.trim()||!password||(mode==="signup"&&password.length<10)){setMessage(mode==="signup"?"ایمیل معتبر و رمز عبور حداقل ۱۰ نویسه‌ای وارد کن.":"ایمیل و رمز عبور را وارد کن.");return;}
    if(mode==="signup"&&fullName.trim().length<2){setMessage("نام و نام خانوادگی را وارد کن.");return;}
    setBusy(true);setMessage("");
    const result=mode==="signup"
      ? await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:fullName.trim()}}})
      : await supabase.auth.signInWithPassword({email:email.trim(),password});
    setBusy(false);
    if(result.error){setMessage("ورود یا ساخت حساب ناموفق بود: "+result.error.message);return;}
    if(mode==="signup"&&!result.data.session){setMessage("حساب ایجاد شد؛ ایمیل را تأیید کن و سپس وارد شو.");setMode("signin");return;}
    setSession(result.data.session);setPassword("");setMessage("با موفقیت وارد شدی.");
  };
  const resetPassword=async()=>{
    if(!supabase||!email.trim()){setMessage("ابتدا ایمیل حساب را وارد کن.");return;}
    setBusy(true);const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+window.location.pathname});setBusy(false);
    setMessage(error?"ارسال لینک بازیابی ناموفق بود: "+error.message:"اگر این ایمیل حساب داشته باشد، لینک بازیابی برای آن ارسال می‌شود.");
  };
  const logout=async()=>{if(!supabase)return;setBusy(true);const {error}=await supabase.auth.signOut();setBusy(false);if(error)setMessage(error.message);else{setSession(null);setOrders([]);setMessage("از حساب خارج شدی.");}};
  const cancelOrder=async(id:string)=>{
    if(!window.confirm("این سفارش لغو شود و موجودی کالاها به انبار بازگردد؟"))return;
    setBusy(true);setMessage("");
    try{await cancelPendingOrder(id);setMessage("سفارش لغو شد و موجودی کالاها بازگردانده شد.");setOrders(await getMyOrders() as Array<Record<string,any>>);}
    catch(error){setMessage(error instanceof Error?error.message:"لغو سفارش ناموفق بود.");}
    finally{setBusy(false);}
  };
  const statusLabels:Record<string,string>={pending:"در انتظار بررسی",confirmed:"تأییدشده",processing:"در حال آماده‌سازی",shipped:"ارسال‌شده",delivered:"تحویل‌شده",cancelled:"لغوشده",refunded:"مرجوع‌شده"};
  return <div className="modalback" role="presentation" onClick={close}>
    <section className="cartmodal accountmodal" role="dialog" aria-modal="true" aria-label="حساب کاربری کجاچی" onClick={event=>event.stopPropagation()}>
      <div className="cartmodalhead"><div><span className="eyebrow">حساب کاربری</span><h2>{session?"سفارش‌های من":"ورود یا ساخت حساب"}</h2></div><button className="modalclose" onClick={close} aria-label="بستن"><X/></button></div>
      {!session?<form className="checkout-form" onSubmit={event=>{event.preventDefault();void authenticate();}}>
        <div className="auth-mode-tabs"><button type="button" className={mode==="signin"?"active":""} onClick={()=>setMode("signin")}>ورود</button><button type="button" className={mode==="signup"?"active":""} onClick={()=>setMode("signup")}>ساخت حساب</button></div>
        {mode==="signup"&&<label>نام و نام خانوادگی<input value={fullName} onChange={event=>setFullName(event.target.value)} minLength={2} maxLength={100} required/></label>}
        <label>ایمیل<input type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} required/></label>
        <label>رمز عبور<input type="password" autoComplete={mode==="signup"?"new-password":"current-password"} minLength={mode==="signup"?10:undefined} value={password} onChange={event=>setPassword(event.target.value)} required/></label>
        <button className="primary" type="submit" disabled={busy}>{busy?"در حال بررسی…":mode==="signup"?"ساخت حساب":"ورود"}</button>
        {mode==="signin"&&<button className="textbtn" type="button" onClick={()=>void resetPassword()} disabled={busy}>فراموشی رمز عبور</button>}
      </form>:<>
        <div className="account-session"><span>{session.user.email}</span><button className="admin-secondary" type="button" onClick={()=>void logout()} disabled={busy}>خروج از حساب</button></div>
        {loading?<div className="empty">در حال دریافت سفارش‌ها…</div>:orders.length===0?<div className="empty">هنوز سفارشی برای این حساب ثبت نشده است.</div>:<div className="account-orders">{orders.map(order=><article className="account-order" key={order.id}>
          <div className="account-order-head"><b>سفارش #{new Intl.NumberFormat("fa-IR").format(order.order_number)}</b><span>{statusLabels[order.status]||order.status}</span></div>
          <small>{new Date(order.created_at).toLocaleString("fa-IR")}</small>
          <div className="account-order-items">{(order.order_items||[]).map((item:any)=><span key={item.id}>{item.product_name_snapshot} × {new Intl.NumberFormat("fa-IR").format(item.quantity)}</span>)}</div>
          <strong>{new Intl.NumberFormat("fa-IR").format(order.total_toman)} تومان</strong>
          {order.status==="pending"&&<button className="admin-secondary" type="button" disabled={busy} onClick={()=>void cancelOrder(order.id)}>لغو سفارش</button>}
        </article>)}</div>}
      </>}
      {message&&<p className="auth-message" role="alert">{message}</p>}
    </section>
  </div>;
}
function ModuleModal({ module, close }: { module: { name: string; text: string; status: string }; close: () => void }) {
  return <div className="modalback" role="presentation" onClick={close}><section className="modulemodal" role="dialog" aria-modal="true" aria-label={module.name} onClick={event => event.stopPropagation()}><button className="modalclose" onClick={close} aria-label="بستن"><X/></button><span className="eyebrow">ماژول مدیریت · {module.status}</span><h2>{module.name}</h2><p>{module.text}</p><p className="notice">وجود زیرساخت به معنی وجود داده عملیاتی واقعی نیست. برای عرضه عمومی، اطلاعات واقعی، مجوزها و سناریوهای کاری این بخش باید تکمیل و آزمایش شوند.</p><button className="primary" onClick={close}>متوجه شدم</button></section></div>;
}
function Stat({ icon: Icon, label, value }: { icon: typeof Package; label: string; value: string }) {
  return <div className="stat"><Icon/><small>{label}</small><b>{value}</b></div>;
}

function AdminConsole({ settings, onChange, products: catalog, onProductsChange, destinations: destinationCatalog, onDestinationsChange }: { settings: SiteSettings; onChange: (value: SiteSettings) => void; products: typeof products; onProductsChange: (value: typeof products) => void; destinations: typeof destinations; onDestinationsChange: (value: typeof destinations) => void }) {
  const [section, setSection] = useState(() => { const requested = new URLSearchParams(window.location.search).get("adminSection"); const allowed = ["overview","brand","appearance","home","server","map","operations","seo","backup"]; const stored = readStore<string>("adminSection","overview"); return allowed.includes(requested || "") ? requested! : allowed.includes(stored) ? stored : "overview"; });
  const [notice, setNotice] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [draftProduct, setDraftProduct] = useState({ name: "", category: "تجهیزات سفر", price: "0", tag: "جدید", image: "" });
  const [editingDestinationId, setEditingDestinationId] = useState<number | null>(null);
  const [draftDestination, setDraftDestination] = useState({ name: "", province: "", region: "مرکز", tag: "", description: "", image: "", bestSeason: "", duration: "", difficulty: "", featured: false });
  const update = (key: keyof SiteSettings, value: string) => onChange({ ...settings, [key]: value });
  useEffect(() => {
    const onAdminPopState = () => {
      const requested = new URLSearchParams(window.location.search).get("adminSection");
      const allowed = ["overview","brand","appearance","home","server","map","operations","seo","backup"];
      if (requested && allowed.includes(requested)) setSection(requested);
    };
    window.addEventListener("popstate", onAdminPopState);
    return () => window.removeEventListener("popstate", onAdminPopState);
  }, []);
  useEffect(() => {
    try { localStorage.setItem("kojachee:adminSection", JSON.stringify(section)); } catch { /* Keep current tab in memory. */ }
    const url = new URL(window.location.href);
    url.searchParams.set("tab","management");
    url.searchParams.set("adminSection",section);
    window.history.replaceState({ ...(window.history.state || {}), tab:"management", adminSection:section }, "", url.pathname + url.search + url.hash);
  }, [section]);
  const saveCentralSettings = async () => {
    if (savingSettings) return;
    setSavingSettings(true);setNotice("");
    try { const savedSettings = await savePublicSiteSettings(settings);onChange({ ...defaultSiteSettings, ...savedSettings });setNotice("تنظیمات مرکزی سایت با موفقیت در Supabase ذخیره شد و برای کاربران قابل دریافت است."); }
    catch (error) { setNotice("ذخیره تنظیمات مرکزی انجام نشد: " + (error instanceof Error ? error.message : "خطای نامشخص")); }
    finally { setSavingSettings(false); }
  };
  const tabs = [
    ["overview", "نمای کلی"], ["brand", "هویت برند"], ["appearance", "رنگ و ظاهر"], ["home", "صفحه اصلی"],
    ["server", "محصولات و مقصدها"], ["map", "نقشه و مکان‌ها"], ["operations", "عملیات و محتوا"], ["seo", "سئو و اطلاعات"], ["backup", "پشتیبان‌گیری"]
  ];
  const exportSettings = () => {
    const blob = new Blob([JSON.stringify({ format: "kojachee-admin-backup", version: 2, exportedAt: new Date().toISOString(), settings, products: catalog, destinations: destinationCatalog }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "kojachee-admin-backup.json"; a.click(); URL.revokeObjectURL(url);
    setNotice("فایل پشتیبان تنظیمات دانلود شد.");
  };
  const importSettings = () => {
    const input = document.createElement("input"); input.type = "file"; input.accept = "application/json,.json";
    input.onchange = async () => { const file = input.files?.[0]; if (!file) return; try {
      const parsed = JSON.parse(await file.text());
      if (parsed.format === "kojachee-site-settings" && parsed.settings && typeof parsed.settings === "object") { onChange({ ...defaultSiteSettings, ...parsed.settings }); setNotice("تنظیمات قدیمی بازیابی شد؛ کاتالوگ بدون تغییر ماند."); return; }
      if (parsed.format !== "kojachee-admin-backup" || parsed.version !== 2 || !parsed.settings || typeof parsed.settings !== "object" || !Array.isArray(parsed.products) || !Array.isArray(parsed.destinations)) throw new Error();
      const validProducts = parsed.products.every((item: unknown) => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "number" && typeof (item as Record<string, unknown>).name === "string" && typeof (item as Record<string, unknown>).category === "string" && typeof (item as Record<string, unknown>).price === "number" && typeof (item as Record<string, unknown>).tag === "string" && typeof (item as Record<string, unknown>).image === "string");
      const validDestinations = parsed.destinations.every((item: unknown) => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "number" && typeof (item as Record<string, unknown>).name === "string" && typeof (item as Record<string, unknown>).province === "string" && typeof (item as Record<string, unknown>).region === "string" && typeof (item as Record<string, unknown>).tag === "string" && typeof (item as Record<string, unknown>).description === "string" && typeof (item as Record<string, unknown>).image === "string");
      if (!validProducts || !validDestinations || parsed.products.length > 2000 || parsed.destinations.length > 5000) throw new Error();
      onChange({ ...defaultSiteSettings, ...parsed.settings }); onProductsChange(parsed.products); onDestinationsChange(parsed.destinations); setNotice("پشتیبان کامل سایت بازیابی شد؛ تنظیمات، کالاها و مقصدها جایگزین شدند.");
    } catch { setNotice("فایل انتخاب‌شده معتبر نیست."); } }; input.click();
  };
  const uploadLogo = () => {
    const input = document.createElement("input"); input.type = "file"; input.accept = "image/png,image/jpeg,image/webp,image/svg+xml";
    input.onchange = async () => { const file = input.files?.[0]; if (!file) return; if (file.size > 900000) { setNotice("حجم لوگو باید کمتر از ۹۰۰ کیلوبایت باشد."); return; }
      const reader = new FileReader(); reader.onload = () => { if (typeof reader.result === "string") update("logoUrl", reader.result); setNotice("لوگو در همین مرورگر ذخیره شد."); }; reader.readAsDataURL(file);
    }; input.click();
  };
  type StringSettingKey = { [K in keyof SiteSettings]: SiteSettings[K] extends string ? K : never }[keyof SiteSettings];
  const field = (label: string, key: StringSettingKey, multiline = false, hint = "") => <label className="admin-field"><span>{label}</span>{multiline ? <textarea value={settings[key]} onChange={e => update(key, e.target.value)} rows={3}/> : <input value={settings[key]} onChange={e => update(key, e.target.value)}/ >}{hint && <small>{hint}</small>}</label>;
  return <section className="admin-console">
    <div className="admin-console-head"><div><span className="eyebrow">مدیریت قابل ویرایش</span><h2>مرکز فرمان کجاچی</h2><p>کنترل هویت برند، ظاهر، صفحه اصلی، محصولات، مقصدها، نقشه، رسانه، عملیات و تنظیمات مرکزی.</p></div><div className="admin-console-head-actions"><span className="admin-demo-badge">ADMIN AUTHENTICATED</span><button className="admin-action" type="button" onClick={()=>void saveCentralSettings()} disabled={savingSettings}>{savingSettings?"در حال ذخیره…":"ذخیره تنظیمات مرکزی"}</button></div></div>
    <div className="admin-warning"><ShieldCheck size={18}/><span><b>مدیریت مرکزی:</b> تنظیمات عمومی اپ را در «عملیات و محتوا ← تنظیمات اپ» و کاتالوگ واقعی را در «داده‌های سرور» مدیریت کن. اطلاعات حساس، کلیدهای خصوصی و رمزها نباید در تنظیمات عمومی ذخیره شوند.</span></div>
    <div className="admin-tabs" role="tablist">{tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={section === id} className={section === id ? "active" : ""} onClick={() => setSection(id)}>{label}</button>)}</div>
    {section === "overview" && <div className="admin-overview"><div className="admin-overview-card"><b>هویت برند</b><strong>{settings.brandName}</strong><small>نام و لوگوی سربرگ</small></div><div className="admin-overview-card"><b>رنگ اصلی</b><strong className="color-preview"><i style={{ background: settings.primaryColor }}/>{settings.primaryColor}</strong><small>رنگ دکمه‌ها و اجزای اصلی</small></div><div className="admin-overview-card"><b>کالاهای قابل مدیریت</b><strong>{catalog.length} کالا</strong><small>فهرست محلی فروشگاه</small></div><div className="admin-overview-card"><b>مقصدهای گردشگری</b><strong>{destinationCatalog.length} مقصد</strong><small>فهرست محلی گردشگری</small></div><div className="admin-overview-card"><b>محتوای خانه</b><strong>{settings.heroButton}</strong><small>عنوان و پیام صفحه نخست</small></div><div className="admin-overview-card"><b>تنظیمات</b><strong>پایگاه داده مرکزی</strong><small>تنظیمات قابل انتشار برای همه کاربران</small></div><button className="admin-action" onClick={() => setSection("brand")}>ویرایش هویت برند</button><button className="admin-action" onClick={() => setSection("appearance")}>تغییر رنگ و ظاهر</button><button className="admin-action" onClick={() => setSection("home")}>ویرایش صفحه اصلی</button><button className="admin-action" onClick={() => setSection("server")}>مدیریت محصولات و مقصدها</button><button className="admin-action" onClick={() => setSection("map")}>مدیریت نقشه و گزارش‌ها</button><button className="admin-action" onClick={() => setSection("operations")}>عملیات و محتوا</button><button className="admin-action" onClick={() => setSection("seo")}>تنظیمات سئو</button><button className="admin-action" onClick={() => setSection("backup")}>پشتیبان‌گیری</button></div>}
    {section === "catalog" && <div className="admin-catalog">
      <div className="admin-catalog-head"><div><h3>مدیریت محصولات فروشگاه</h3><p>افزودن، ویرایش و حذف کالاها؛ تغییرات فوراً در کاتالوگ همین مرورگر نمایش داده می‌شود.</p></div><button className="admin-action" onClick={() => { setEditingProductId(null); setDraftProduct({ name: "", category: "تجهیزات سفر", price: "0", tag: "جدید", image: "" }); }}>+ محصول جدید</button></div>
      <form className="admin-product-form" onSubmit={event => { event.preventDefault(); const price = Math.max(0, Math.round(Number(draftProduct.price))); if (!draftProduct.name.trim() || !draftProduct.image.trim() || !Number.isFinite(price)) { setNotice("نام، تصویر و قیمت معتبر را وارد کن."); return; } if (editingProductId !== null) onProductsChange(catalog.map(p => p.id === editingProductId ? { ...p, ...draftProduct, name: draftProduct.name.trim(), price } : p)); else onProductsChange([{ id: Math.max(0, ...catalog.map(p => p.id)) + 1, ...draftProduct, name: draftProduct.name.trim(), price }, ...catalog]); setEditingProductId(null); setDraftProduct({ name: "", category: "تجهیزات سفر", price: "0", tag: "جدید", image: "" }); setNotice("کاتالوگ در این مرورگر به‌روزرسانی شد."); }}>
        <label className="admin-field"><span>نام محصول</span><input value={draftProduct.name} onChange={e => setDraftProduct(v => ({...v,name:e.target.value}))} required/></label>
        <label className="admin-field"><span>دسته‌بندی</span><input value={draftProduct.category} onChange={e => setDraftProduct(v => ({...v,category:e.target.value}))} required/></label>
        <label className="admin-field"><span>قیمت نمونه (تومان)</span><input type="number" min="0" value={draftProduct.price} onChange={e => setDraftProduct(v => ({...v,price:e.target.value}))} required/></label>
        <label className="admin-field"><span>برچسب</span><input value={draftProduct.tag} onChange={e => setDraftProduct(v => ({...v,tag:e.target.value}))}/></label>
        <label className="admin-field admin-product-image-field"><span>آدرس تصویر محصول</span><input value={draftProduct.image} onChange={e => setDraftProduct(v => ({...v,image:e.target.value}))} placeholder="https://..." required/></label>
        <div className="admin-product-form-actions"><button className="admin-action" type="submit">{editingProductId === null ? "افزودن به فروشگاه" : "ذخیره ویرایش"}</button>{editingProductId !== null && <button className="admin-secondary" type="button" onClick={() => { setEditingProductId(null); setDraftProduct({ name: "", category: "تجهیزات سفر", price: "0", tag: "جدید", image: "" }); }}>انصراف</button>}</div>
      </form>
      <div className="admin-product-list">{catalog.map(p => <article className="admin-product-row" key={p.id}>{p.image && <img src={p.image} alt="" loading="lazy" decoding="async"/>}<div><b>{p.name}</b><small>{p.category} · {new Intl.NumberFormat("fa-IR").format(p.price)} تومان · {p.tag}</small></div><button className="admin-secondary" onClick={() => { setEditingProductId(p.id); setDraftProduct({ name:p.name, category:p.category, price:String(p.price), tag:p.tag, image:p.image }); }}>ویرایش</button><button className="admin-secondary danger" onClick={() => { if (window.confirm("این محصول از کاتالوگ محلی حذف شود؟")) onProductsChange(catalog.filter(x => x.id !== p.id)); }}>حذف</button></article>)}</div>
      <p className="admin-save-note">توجه: تغییرات کاتالوگ فعلاً فقط در حافظه محلی همین مرورگر ذخیره می‌شود؛ قیمت‌ها و تصاویر باید پیش از فروش واقعی تأیید شوند.</p>
    </div>}
    {section === "server" && <Suspense fallback={<p className="admin-save-note">در حال بارگذاری مدیریت کاتالوگ…</p>}><AdminServerCatalog/></Suspense>}
    {section === "map" && <Suspense fallback={<p className="admin-save-note">در حال بارگذاری ابزار نقشه…</p>}><MapExplorer adminMode/></Suspense>}
    {section === "operations" && <Suspense fallback={<p className="admin-save-note">در حال بارگذاری عملیات و محتوا…</p>}><AdminOperations settings={settings} onSettingsChange={onChange}/></Suspense>}
    {section === "brand" && <div className="admin-form-grid">{field("نام برند", "brandName")}{field("شعار کوتاه زیر نام", "tagline")}{field("آدرس لوگو (URL)", "logoUrl", false, "می‌توانی لینک مستقیم تصویر را وارد کنی یا فایل لوگو را بارگذاری کنی.")}<div className="admin-field"><span>بارگذاری فایل لوگو</span><button className="admin-secondary" onClick={uploadLogo}>انتخاب تصویر لوگو</button><small>PNG، JPG، WebP یا SVG؛ حداکثر ۹۰۰ کیلوبایت. فایل در مرورگر ذخیره می‌شود.</small></div>{settings.logoUrl && <div className="admin-logo-preview"><img src={settings.logoUrl} alt="پیش‌نمایش لوگو"/><button className="admin-secondary" onClick={() => update("logoUrl", "")}>حذف لوگو و بازگشت به نشان متنی</button></div>}</div>}
    {section === "appearance" && <div className="admin-form-grid">{(["primaryColor","accentColor","pageBackground"] as const).map((key) => <label className="admin-field color-field" key={key}><span>{key === "primaryColor" ? "رنگ اصلی برند" : key === "accentColor" ? "رنگ تأکیدی" : "رنگ پس‌زمینه صفحه"}</span><div><input type="color" value={settings[key]} onChange={e => update(key, e.target.value)}/><input value={settings[key]} onChange={e => update(key, e.target.value)} aria-label="کد رنگ HEX"/></div></label>)}<div className="admin-color-preview" style={{ background: settings.pageBackground, borderColor: settings.primaryColor }}><b style={{ color: settings.primaryColor }}>پیش‌نمایش رنگ‌های انتخابی</b><span className="admin-color-preview-button" style={{ background: settings.primaryColor }}>دکمه اصلی</span><span style={{ color: settings.accentColor }}>رنگ تأکیدی</span></div></div>}
    {section === "destinations" && <div className="admin-catalog">
      <div className="admin-catalog-head"><div><h3>مدیریت مقصدهای گردشگری</h3><p>افزودن، ویرایش و حذف مقصدها؛ تغییرات در فهرست گردشگری و نقشه منطقه‌ای همین مرورگر اعمال می‌شود.</p></div><button className="admin-action" type="button" onClick={() => { setEditingDestinationId(null); setDraftDestination({ name: "", province: "", region: "مرکز", tag: "", description: "", image: "", bestSeason: "", duration: "", difficulty: "", featured: false }); }}>+ مقصد جدید</button></div>
      <form className="admin-product-form" onSubmit={event => { event.preventDefault(); const name = draftDestination.name.trim(); const image = draftDestination.image.trim(); if (!name || !draftDestination.province.trim() || !draftDestination.tag.trim() || !draftDestination.description.trim() || !/^https?:\/\//i.test(image)) { setNotice("نام، استان، نوع جاذبه، توضیح و نشانی معتبر تصویر (https://) الزامی است."); return; } const item = { ...draftDestination, name, province: draftDestination.province.trim(), tag: draftDestination.tag.trim(), description: draftDestination.description.trim(), image }; if (editingDestinationId !== null) onDestinationsChange(destinationCatalog.map(d => d.id === editingDestinationId ? { ...d, ...item } : d)); else onDestinationsChange([{ id: Math.max(0, ...destinationCatalog.map(d => d.id)) + 1, ...item }, ...destinationCatalog]); setEditingDestinationId(null); setDraftDestination({ name: "", province: "", region: "مرکز", tag: "", description: "", image: "", bestSeason: "", duration: "", difficulty: "", featured: false }); setNotice("فهرست مقصدهای گردشگری در این مرورگر به‌روزرسانی شد."); }}>
        <label className="admin-field"><span>نام مقصد</span><input value={draftDestination.name} onChange={e => setDraftDestination(v => ({...v,name:e.target.value}))} required/></label>
        <label className="admin-field"><span>استان</span><input value={draftDestination.province} onChange={e => setDraftDestination(v => ({...v,province:e.target.value}))} required/></label>
        <label className="admin-field"><span>منطقه</span><select value={draftDestination.region} onChange={e => setDraftDestination(v => ({...v,region:e.target.value}))}><option>شمال</option><option>غرب</option><option>مرکز</option><option>جنوب</option><option>شرق</option><option>شمال‌غرب</option></select></label>
        <label className="admin-field"><span>نوع جاذبه / برچسب</span><input value={draftDestination.tag} onChange={e => setDraftDestination(v => ({...v,tag:e.target.value}))} required/></label>
        <label className="admin-field"><span>بهترین فصل</span><input value={draftDestination.bestSeason} onChange={e => setDraftDestination(v => ({...v,bestSeason:e.target.value}))}/></label>
        <label className="admin-field"><span>مدت بازدید پیشنهادی</span><input value={draftDestination.duration} onChange={e => setDraftDestination(v => ({...v,duration:e.target.value}))}/></label>
        <label className="admin-field"><span>سطح دشواری</span><input value={draftDestination.difficulty} onChange={e => setDraftDestination(v => ({...v,difficulty:e.target.value}))}/></label>
        <label className="admin-field admin-product-image-field"><span>آدرس تصویر مقصد</span><input value={draftDestination.image} onChange={e => setDraftDestination(v => ({...v,image:e.target.value}))} placeholder="https://..." required/></label>
        <label className="admin-field admin-product-image-field"><span>توضیحات مقصد</span><textarea rows={3} value={draftDestination.description} onChange={e => setDraftDestination(v => ({...v,description:e.target.value}))} required/></label>
        <label className="admin-field"><span><input type="checkbox" checked={draftDestination.featured} onChange={e => setDraftDestination(v => ({...v,featured:e.target.checked}))}/> مقصد منتخب صفحه گردشگری</span></label>
        <div className="admin-product-form-actions"><button className="admin-action" type="submit">{editingDestinationId === null ? "افزودن مقصد" : "ذخیره ویرایش مقصد"}</button>{editingDestinationId !== null && <button className="admin-secondary" type="button" onClick={() => { setEditingDestinationId(null); setDraftDestination({ name: "", province: "", region: "مرکز", tag: "", description: "", image: "", bestSeason: "", duration: "", difficulty: "", featured: false }); }}>انصراف</button>}</div>
      </form>
      <div className="admin-product-list">{destinationCatalog.map(d => <article className="admin-product-row" key={d.id}><img src={d.image} alt="" loading="lazy" decoding="async"/><div><b>{d.name}</b><small>{d.province} · {d.region} · {d.tag}</small></div><button className="admin-secondary" type="button" onClick={() => { setEditingDestinationId(d.id); setDraftDestination({ name:d.name, province:d.province, region:d.region, tag:d.tag, description:d.description, image:d.image, bestSeason:d.bestSeason || "", duration:d.duration || "", difficulty:d.difficulty || "", featured:d.featured === true }); }}>ویرایش</button><button className="admin-secondary danger" type="button" onClick={() => { if (window.confirm("این مقصد از فهرست محلی گردشگری حذف شود؟")) onDestinationsChange(destinationCatalog.filter(x => x.id !== d.id)); }}>حذف</button></article>)}</div>
      <p className="admin-save-note">اطلاعات مقصدها در این نسخه فقط روی همین مرورگر ذخیره می‌شود. پیش از انتشار عمومی، متن‌ها و تصاویر باید راستی‌آزمایی شوند.</p>
    </div>}
    {section === "home" && <div className="admin-form-grid">{field("متن بالای عنوان", "heroEyebrow")}{field("عنوان اصلی صفحه نخست", "heroTitle", true, "برای رفتن به خط بعدی از Enter استفاده کن.")}{field("توضیح زیر عنوان", "heroDescription", true)}{field("متن دکمه اصلی", "heroButton")}{field("نوار اطلاع‌رسانی بالای صفحه نخست", "announcement", false, "خالی بگذاری نمایش داده نمی‌شود.")}{field("متن پایین سایت", "footerText", true)}</div>}
    {section === "seo" && <div className="admin-form-grid">{field("عنوان صفحه و تب مرورگر", "seoTitle")}{field("توضیحات متا", "seoDescription", true, "این مقدار فعلاً عنوان مرورگر را به‌روزرسانی می‌کند؛ متای ایندکس‌شده باید در نسخه سروری/استاتیک هم تنظیم شود.")}</div>}
    {section === "backup" && <div className="admin-backup"><h3>پشتیبان تنظیمات ظاهری و محتوایی</h3><p>از هویت برند، رنگ‌ها، متن‌ها، کاتالوگ محصولات و مقصدهای گردشگری یک فایل پشتیبان کامل JSON بساز یا آن را بازیابی کن.</p><div><button className="admin-action" onClick={exportSettings}>خروجی گرفتن از تنظیمات</button><button className="admin-secondary" onClick={importSettings}>بازیابی تنظیمات از فایل</button><button className="admin-secondary danger" onClick={() => { onChange(defaultSiteSettings); setNotice("تنظیمات به حالت اولیه برگشت."); }}>بازنشانی همه تنظیمات</button></div></div>}
    {notice && <p className="admin-inline-notice" role="status">{notice}</p>}
    <div className="admin-save-note">تغییرات فرم‌ها ابتدا پیش‌نمایش می‌شوند؛ برای انتشار تنظیمات ظاهری و محتوایی برای همه کاربران، «ذخیره تنظیمات مرکزی» را بزن.</div>
  </section>;
}
