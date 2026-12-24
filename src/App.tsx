import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import {
  ArrowLeft, Backpack, BookmarkCheck, BookOpen, CalendarDays, CheckCircle2, Compass,
  Download, Heart, Map, MapPin, Menu, Minus, Mountain, Package, Plus, Search,
  ShieldCheck, ShoppingBag, SlidersHorizontal, Trash2, Users, Wifi, WifiOff,
  X, Tent, Route, Upload, ChartNoAxesCombined, ClipboardList, Store
} from "lucide-react";
import { destinations, products, toman } from "./data";
const CustomerAccountModal = lazy(() => import("./components/CustomerAccountModal").then(module => ({ default: module.CustomerAccountModal })));
const AdminAuthGate = lazy(() => import("./components/AdminAuthGate"));
const AdminConsole = lazy(() => import("./components/AdminConsole"));
const MapExplorer = lazy(() => import("./components/MapExplorer"));
const TourismPage = lazy(() => import("./components/PublicCatalogPages").then(module => ({ default: module.TourismPage })));
const StorePage = lazy(() => import("./components/PublicCatalogPages").then(module => ({ default: module.StorePage })));
const TripPlannerPage = lazy(() => import("./components/TripPlannerPage").then(module => ({ default: module.TripPlannerPage })));
const TravelJournalBook = lazy(() => import("./components/TravelJournalBook"));
const DestinationModal = lazy(() => import("./components/PublicModals").then(module => ({ default: module.DestinationModal })));
const ProductModal = lazy(() => import("./components/PublicModals").then(module => ({ default: module.ProductModal })));
const CartModal = lazy(() => import("./components/PublicModals").then(module => ({ default: module.CartModal })));
const CheckoutModal = lazy(() => import("./components/PublicModals").then(module => ({ default: module.CheckoutModal })));
const VendorPortal = lazy(() => import("./components/VendorPortal"));

const ModuleModal = lazy(() => import("./components/PublicModals").then(module => ({ default: module.ModuleModal })));
import { getPublicSiteSettings, listPublishedProducts, listPublishedDestinations, listPublishedContentPages, getPublishedContentPage, getUserTripPlannerState, saveUserTripPlannerState, listUserTripPlannerHistory, restoreUserTripPlannerHistory, type UserTripPlannerHistoryEntry, type HomeSectionKey, type NavItemKey, type SiteSettings } from "./lib/adminData";
import { buildMainAppTabUrl, isValidDateRange, isValidIsoDate, matchesSearch, normalizePackingTitle, resolveMainAppTab } from "./lib/app-utils";
import { mergeUserTripPlannerState, normalizeUserTripPlannerState } from "./lib/planner-sync";
import { recommendDestinations, recordDestinationView } from "./lib/home-recommendations";
import { matchesDestinationSeason } from "./lib/destination-filters";
import { normalizeStoreCart, summarizeStoreCart, updateStoreCartQuantity } from "./lib/store-cart";
import { getAccessibleTextColor } from "./lib/color-contrast";
import { MotionShell } from "./components/motion/MotionShell";
import { ScrollMotion } from "./components/motion/ScrollMotion";
import { MotionLoading } from "./components/motion/MotionLoading";
import { AnimatedAsset } from "./components/motion/AnimatedAsset";
import brandMotionSrc from "./assets/kojachee-brand.json?url";

type Tab = "home" | "tourism" | "map" | "store" | "trips" | "journal" | "content" | "management";
import type { TripPlan, PackingItem } from "./components/TripPlannerPage";
type PublicContentPage = { title: string; slug: string; summary: string | null; content: unknown; seo_title: string | null; seo_description: string | null };
const defaultSiteSettings: SiteSettings = {
  brandName: "کجاچی", tagline: "سفر از اینجا شروع می‌شود", logoUrl: "",
  primaryColor: "#24533e", accentColor: "#a9875a", pageBackground: "#f4efe3",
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
  storeIntro: "تجهیزات کاربردی سفر و طبیعت‌گردی را در یک‌جا ببین.", heroImageUrl: "", homeShopImageUrl: "",
  luxuryBackground: "#f4efe3", luxuryPanel: "#fffaf1", luxuryText: "#293b31", adminTextColor: "#202b23", adminMutedTextColor: "#526055", searchSurface: "#fff8e9", goldTone: "#a9875a", borderTone: "#b9a17c", headerTone: "#f8f3e8", heroTone: "#173b2c", heroTextColor: "#fffaf1", heroBackgroundImageUrl: "", buttonTone: "#285b43", cardTone: "#fffaf1", radiusScale: 1, glowIntensity: 0.28, backgroundTexture: true,
  forestTabTone: "#285b43", turquoiseTabTone: "#285b43", cherryTabTone: "#285b43", carbonTabTone: "#285b43", jadeTabTone: "#285b43", roseTabTone: "#285b43", goldTabTone: "#285b43",
  motionEnabled: true, motionPage: true, motionScroll: true, motionHover: true, motionButtons: true, motionModals: true, motionSpeed: 1,
  riveHeroAnimationUrl: ""
};


const VISUAL_GOOGLE_FONTS: Record<string,string> = {
  "Vazirmatn":"Vazirmatn:wght@300;400;500;600;700;800;900",
  "Estedad":"Estedad:wght@300;400;500;600;700;800;900",
  "Noto Sans Arabic":"Noto+Sans+Arabic:wght@300;400;500;600;700;800;900",
  "IBM Plex Sans Arabic":"IBM+Plex+Sans+Arabic:wght@300;400;500;600;700",
  "Lalezar":"Lalezar",
  "Markazi Text":"Markazi+Text:wght@400;500;600;700"
};
function ensureVisualFont(doc: Document, family?: string) {
  if (!family || !VISUAL_GOOGLE_FONTS[family]) return;
  const key = family.toLowerCase().replace(/[^a-z0-9]+/g,"-");
  if (doc.head.querySelector('[data-kojachee-font="'+key+'"]')) return;
  const link=doc.createElement("link");link.rel="stylesheet";link.dataset.kojacheeFont=key;
  link.href="https://fonts.googleapis.com/css2?family="+VISUAL_GOOGLE_FONTS[family]+"&display=swap";
  doc.head.appendChild(link);
}
function applyVisualCustomFonts(doc: Document, customFonts: SiteSettings["visualCustomFonts"] = []) {
  for(const font of customFonts||[]){if(!font?.family||!font.dataUrl)continue;const family=font.family.replace(/["\\{};]/g,"").slice(0,48);if(!family)continue;const styleId="kojachee-custom-font-"+font.id.replace(/[^a-zA-Z0-9_-]/g,"");if(doc.getElementById(styleId))continue;const style=doc.createElement("style");style.id=styleId;const format=font.format==="ttf"?"truetype":font.format==="otf"?"opentype":font.format;style.textContent='@font-face{font-family:"'+family+'";src:url("'+font.dataUrl+'") format("'+format+'");font-display:swap;font-weight:100 900}';doc.head.appendChild(style);}
}
function applyVisualOverrides(root: HTMLElement, page: string, overrides: SiteSettings["visualPageOverrides"], customFonts: SiteSettings["visualCustomFonts"] = []) {
  const pageData=overrides?.[page]; if(!pageData)return;
  const responsiveRules:string[]=[];
  for(const font of customFonts||[]){if(!font?.family||!font.dataUrl)continue;const family=font.family.replace(/["\\\\{};]/g,"").slice(0,48);if(!family)continue;const styleId="kojachee-custom-font-"+font.id.replace(/[^a-zA-Z0-9_-]/g,"");if(root.ownerDocument.getElementById(styleId))continue;const style=root.ownerDocument.createElement("style");style.id=styleId;style.textContent='@font-face{font-family:"'+family+'";src:url("'+font.dataUrl+'") format("'+(font.format==="woff2"?"woff2":font.format)+ '");font-display:swap;font-weight:100 900}';root.ownerDocument.head.appendChild(style);}
  for(const [selector,patch] of Object.entries(pageData.elements||{})){
    try { const element=root.querySelector(selector) as HTMLElement|null; if(!element)continue;
      if(patch.responsive){const token=Array.from(selector).reduce((hash,char)=>((hash*31)+char.charCodeAt(0))>>>0,7).toString(36);element.dataset.kojacheeResponsive=token;const declarations=(values:NonNullable<typeof patch.responsive.desktop>)=>Object.entries(values).filter(([key,value])=>key!=="hidden"&&value!==undefined).map(([key,value])=>key.replace(/[A-Z]/g,letter=>"-"+letter.toLowerCase())+":"+String(value)).concat(values.hidden?["display:none"]:[]).join(";");const mobile=patch.responsive.mobile?declarations(patch.responsive.mobile):"";const tablet=patch.responsive.tablet?declarations(patch.responsive.tablet):"";const desktop=patch.responsive.desktop?declarations(patch.responsive.desktop):"";if(mobile)responsiveRules.push('@media(max-width:640px){[data-kojachee-responsive="'+token+'"]{'+mobile+'}}');if(tablet)responsiveRules.push('@media(min-width:641px) and (max-width:1024px){[data-kojachee-responsive="'+token+'"]{'+tablet+'}}');if(desktop)responsiveRules.push('@media(min-width:1025px){[data-kojachee-responsive="'+token+'"]{'+desktop+'}}');}
      if(patch.hidden)element.style.display="none";
      for(const deviceStyles of Object.values(patch.responsive||{}))if(deviceStyles?.fontFamily)ensureVisualFont(root.ownerDocument,deviceStyles.fontFamily);
      if(patch.color)element.style.color=patch.color;
      if(patch.backgroundColor)element.style.backgroundColor=patch.backgroundColor;
      if(patch.imageUrl!==undefined){const safeImage=safeVisualImageSource(patch.imageUrl);if(element.tagName.toLowerCase()==="img"){if(safeImage)(element as HTMLImageElement).src=safeImage;else element.removeAttribute("src");}else element.style.backgroundImage=safeImage?"url("+JSON.stringify(safeImage)+")":"none";}
      if(patch.linkUrl!==undefined&&element.tagName.toLowerCase()==="a"){const target=patch.linkUrl.trim();if(!target)element.removeAttribute("href");else if(/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(target)&&!target.startsWith("//"))element.setAttribute("href",target);}
      if(patch.imagePosition){if(element.tagName.toLowerCase()==="img")(element as HTMLImageElement).style.objectPosition=patch.imagePosition;else element.style.backgroundPosition=patch.imagePosition;}
      if(patch.text!==undefined){const nodes=Array.from(element.childNodes).filter(item=>item.nodeType===Node.TEXT_NODE);const index=Number.isInteger(patch.textNodeIndex)?Math.max(0,patch.textNodeIndex as number):0;const node=nodes[index];if(node)node.textContent=patch.text;else element.insertBefore(document.createTextNode(patch.text),element.firstChild);}
      if(patch.fontFamily){ensureVisualFont(root.ownerDocument,patch.fontFamily);element.style.fontFamily='"'+patch.fontFamily+'",Tahoma,sans-serif';}
      const styleValues:Record<string,string|undefined>={fontSize:patch.fontSize,fontWeight:patch.fontWeight,lineHeight:patch.lineHeight,letterSpacing:patch.letterSpacing,textAlign:patch.textAlign,width:patch.width,height:patch.height,minWidth:patch.minWidth,maxWidth:patch.maxWidth,minHeight:patch.minHeight,maxHeight:patch.maxHeight,padding:patch.padding,margin:patch.margin,borderRadius:patch.borderRadius,borderWidth:patch.borderWidth,borderStyle:patch.borderStyle,borderColor:patch.borderColor,opacity:patch.opacity,boxShadow:patch.boxShadow,textDecoration:patch.textDecoration,objectFit:patch.objectFit};
      for(const [property,value] of Object.entries(styleValues))if(value!==undefined)element.style.setProperty(property.replace(/[A-Z]/g,letter=>"-"+letter.toLowerCase()),value);
    } catch { /* Ignore stale selectors after a page redesign. */ }
  }
  const responsiveStyleId="kojachee-responsive-overrides-"+page.replace(/[^a-zA-Z0-9_-]/g,"-");let responsiveStyle=root.ownerDocument.getElementById(responsiveStyleId) as HTMLStyleElement|null;if(!responsiveStyle){responsiveStyle=root.ownerDocument.createElement("style");responsiveStyle.id=responsiveStyleId;root.ownerDocument.head.appendChild(responsiveStyle);}responsiveStyle.textContent=responsiveRules.join("\n").replace(/\{([^{}]+)\}/g,(_,declarations:string)=>"{"+declarations.split(";").filter(Boolean).map(rule=>rule.includes(":")?rule+"!important":rule).join(";")+"}");
  const insertionCursors = new globalThis.Map<string, Element>();
  for(const block of pageData.blocks||[]){
    if(block.hidden)continue;
    if(root.querySelector('[data-kojachee-custom-block="'+block.id+'"]'))continue;
    try{const anchor=insertionCursors.get(block.after)||root.querySelector(block.after);if(!anchor?.parentElement)continue;const section=document.createElement("section");section.dataset.kojacheeCustomBlock=block.id;section.style.cssText="padding:"+(block.padding||"18px")+";margin:12px 0;border-radius:"+(block.borderRadius||"16px")+";line-height:2;color:"+(block.color||"#293b31")+";background:"+(block.backgroundColor||"#fffaf1");if(block.fontFamily){ensureVisualFont(root.ownerDocument,block.fontFamily);section.style.fontFamily='"'+block.fontFamily+'",Tahoma,sans-serif';}if(block.fontSize)section.style.fontSize=block.fontSize;if(block.fontWeight)section.style.fontWeight=block.fontWeight;
      if((block.type==="image"||block.type==="cover")&&block.imageUrl){const img=document.createElement("img");img.src=safeVisualImageSource(block.imageUrl)||"";img.alt=block.imageAlt||block.title||block.text;img.loading="lazy";img.style.cssText=block.type==="cover"?"display:block;width:100%;height:clamp(220px,38vw,460px);object-fit:cover;border-radius:inherit":"display:block;width:100%;max-height:360px;object-fit:cover;border-radius:12px";img.style.objectPosition=block.imagePosition||"center";section.append(img);if(block.type==="cover"&&(block.title||block.text)){const caption=document.createElement("div");caption.style.cssText="padding:12px 16px;font-weight:800";caption.textContent=block.title||block.text;section.append(caption);}}
      else if(block.type==="button"){const link=document.createElement("a");link.textContent=block.buttonLabel||block.text;link.href=safePageUrl(block.href)||"#";link.style.cssText="display:inline-flex;padding:10px 18px;border-radius:999px;background:#285b43;color:#fffaf1;text-decoration:none";section.append(link);}
      else if(block.type==="divider"){section.style.cssText="padding:0;margin:18px 0;background:transparent";const line=document.createElement("hr");line.style.cssText="border:0;border-top:1px solid "+(block.backgroundColor||"#dfe5dc");section.append(line);}
      else if(block.type==="badge"){section.style.cssText+=";display:inline-flex;width:max-content;padding:5px 12px;border-radius:999px;font-weight:800";section.textContent=block.text||block.title||"نشان جدید";}
      else {if(block.type==="card"&&block.imageUrl){const img=document.createElement("img");img.src=safeVisualImageSource(block.imageUrl)||"";img.alt=block.imageAlt||block.title||block.text;img.loading="lazy";img.style.cssText="display:block;width:100%;max-height:260px;object-fit:cover;border-radius:12px;margin-bottom:12px";img.style.objectPosition=block.imagePosition||"center";section.append(img);}if(block.title){const heading=document.createElement("h3");heading.textContent=block.title;section.append(heading);}const bodyText=block.description||block.text;if(bodyText){const body=document.createElement("p");body.textContent=bodyText;section.append(body);}}
      anchor.insertAdjacentElement("afterend",section);insertionCursors.set(block.after,section);}catch{/* Ignore obsolete anchors. */}
  }
}

function normalizeSiteSettings(input: Partial<SiteSettings> = {}): SiteSettings {
  const merged = { ...defaultSiteSettings, ...input };
  const legacyDefaults: Record<string, string> = {
    primaryColor: "#173b2c", accentColor: "#e0bd72", pageBackground: "#080d0c",
    luxuryBackground: "#080d0c", luxuryPanel: "#142820", luxuryText: "#f6ecd7",
    searchSurface: "#fff8e9", goldTone: "#e0bd72", borderTone: "#cba45f",
    headerTone: "#091a14", heroTone: "#173b2c", buttonTone: "#c79a4d", cardTone: "#142820",
    forestTabTone: "#237b54", turquoiseTabTone: "#16a0a5", cherryTabTone: "#b83b61",
    carbonTabTone: "#526474", jadeTabTone: "#149777", roseTabTone: "#bd8b84", goldTabTone: "#d4a84f"
  };
  for (const [key, legacyValue] of Object.entries(legacyDefaults)) {
    if ((input as Record<string, unknown>)[key] === legacyValue) {
      (merged as unknown as Record<string, unknown>)[key] =
        (defaultSiteSettings as unknown as Record<string, unknown>)[key];
    }
  }
  return merged;
}

type PublishedProductRow = {
  id: string; name: string; category_label?: string|null; description: string | null; is_demo?: boolean; price_toman: number | string;
  stock_quantity: number; gallery_urls: string[] | null; shipping_fee_toman: number | string; shipping_additional_unit_toman: number | string;
  brand: string | null; sku: string | null; barcode: string | null; unit: string | null; compare_at_price_toman: number | string | null; low_stock_threshold: number;
  categories?: { name?: string } | null;
  product_media?: Array<{id:string;media_type:"image"|"video";media_url:string;alt_text?:string;is_primary:boolean;sort_order:number}>;
  product_specifications?: Array<{id:string;label:string;value:string;sort_order:number}>;
  seller_stores?: {store_name:string;brand_name:string;logo_url:string|null;slug:string;description:string|null}|null;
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
    id: stableCatalogId(row.id), name: row.name, isDemo: Boolean(row.is_demo),
    category: row.categories?.name || row.category_label || "تجهیزات سفر",
    price: Math.max(0, Number(row.price_toman) || 0),
    tag: row.seller_stores?.brand_name || "محصول کجاچی", image: row.product_media?.find(item=>item.is_primary&&item.media_type==="image")?.media_url || row.gallery_urls?.[0] || "", description: row.description || "",
    media: (row.product_media||[]).map(item=>({id:item.id,mediaType:item.media_type,url:item.media_url,altText:item.alt_text||"",isPrimary:item.is_primary,sortOrder:item.sort_order})),
    specifications: (row.product_specifications||[]).map(item=>({id:item.id,label:item.label,value:item.value,sortOrder:item.sort_order})),
    seller: row.seller_stores ? {storeName:row.seller_stores.store_name,brandName:row.seller_stores.brand_name,logoUrl:row.seller_stores.logo_url,slug:row.seller_stores.slug,description:row.seller_stores.description||""} : null,
    brand: row.brand || "", sku: row.sku || "", barcode: row.barcode || "", unit: row.unit || "عدد",
    compareAtPrice: row.compare_at_price_toman === null ? null : Math.max(0, Number(row.compare_at_price_toman) || 0),
    lowStockThreshold: Math.max(0, Number(row.low_stock_threshold) || 0),
    dbId: row.id, stockQuantity: row.is_demo ? 0 : Math.max(0, Number(row.stock_quantity) || 0),
    shippingFeeToman: Math.max(0, Number(row.shipping_fee_toman) || 0),
    shippingAdditionalUnitToman: Math.max(0, Number(row.shipping_additional_unit_toman) || 0)
  };
}
function safePageUrl(value?:string):string|null{if(!value)return null;try{const url=new URL(value,window.location.href);return url.protocol==="https:"||url.protocol==="http:"?url.href:null;}catch{return null;}}
function safeVisualImageSource(value?:string):string|null{if(!value)return null;if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)&&value.length<=1250000)return value;return safePageUrl(value);}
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
  const modern = readStore<unknown>("tripPlans", null);
  if (Array.isArray(modern)) return normalizeUserTripPlannerState({ trips: modern }).trips;
  const legacy = readStore<string[]>("trips", []).map((title, index) => ({
    id: "legacy-" + index + "-" + Date.now(), title, destinationId: null,
    startDate: "", endDate: "", notes: "", status: "planning", createdAt: new Date().toISOString()
  }));
  return normalizeUserTripPlannerState({ trips: legacy }).trips;
}
function persist(key: string, value: unknown) {
  try { localStorage.setItem("kojachee:" + key, JSON.stringify(value)); } catch { /* Storage may be unavailable or full. */ }
}
const packingCategories = ["ضروری", "مدارک و ارتباطات", "پوشاک و بهداشت", "کمپ و خواب", "آشپزی", "ایمنی و امداد", "خودرو و جاده", "تفریح و عکاسی", "کودکان", "متفرقه"];
const defaultPackingItems: PackingItem[] = [];

const nav: { id: Tab; label: string; icon: typeof Mountain }[] = [
  { id: "home", label: "خانه", icon: Mountain },
  { id: "tourism", label: "گردشگری", icon: Compass },
  { id: "map", label: "نقشه ایران", icon: Map },
  { id: "store", label: "فروشگاه", icon: ShoppingBag },
  { id: "trips", label: "سفر من", icon: Backpack },
  { id: "journal", label: "دفتر سفر", icon: BookOpen }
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
  const navigationHistory = useRef<Tab[]>((() => {
    const current = resolveMainAppTab(window.location.href);
    const saved = readStore<Tab[]>("navigationStack", []);
    const valid = Array.isArray(saved) ? saved.filter(item => ["home","tourism","map","store","trips","journal","content","management"].includes(item)) : [];
    return valid.length && valid[valid.length - 1] === current ? valid : [...valid, current].slice(-30);
  })());
  const persistNavigationHistory = (stack: Tab[]) => {
    navigationHistory.current = stack.slice(-30);
    persist("navigationStack", navigationHistory.current);
  };
  const [query, setQuery] = useState("");
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [cart, setCart] = useState<Record<number, number>>(() => readStore("cart", {}));
  const [saved, setSaved] = useState<number[]>(() => readStore("saved", []));
  const [trips, setTrips] = useState<TripPlan[]>(loadTrips);
  const [packingItems, setPackingItems] = useState<PackingItem[]>(() => readStore<PackingItem[]>("packingItems", defaultPackingItems).filter(item => !item.id.startsWith("pack-")).map(item => ({ ...item, createdAt: item.createdAt || new Date().toISOString(), updatedAt: item.updatedAt || item.createdAt || new Date().toISOString() })));
  const [deletedTrips, setDeletedTrips] = useState<{id:string;deletedAt:string}[]>(() => readStore("deletedTrips", []));
  const [deletedPackingItems, setDeletedPackingItems] = useState<{id:string;deletedAt:string}[]>(() => readStore("deletedPackingItems", []));
  const plannerStateRef = useRef({ trips, packingItems, savedDestinationIds: saved, deletedTrips, deletedPackingItems });
  plannerStateRef.current = { trips, packingItems, savedDestinationIds: saved, deletedTrips, deletedPackingItems };
  const [plannerCloudUserId, setPlannerCloudUserId] = useState<string | null>(null);
  const [plannerCloudReady, setPlannerCloudReady] = useState(false);
  const [plannerSyncAttempt, setPlannerSyncAttempt] = useState(0);
  const [plannerSyncBusy, setPlannerSyncBusy] = useState(false);
  const [plannerSyncNotice, setPlannerSyncNotice] = useState("برنامه‌ها و چک‌لیست در این دستگاه ذخیره می‌شوند.");
  const [plannerHistory, setPlannerHistory] = useState<UserTripPlannerHistoryEntry[]>([]);
  const [plannerHistoryLoading, setPlannerHistoryLoading] = useState(false);
  const [packingTitle, setPackingTitle] = useState("");
  const [packingCategory, setPackingCategory] = useState("ضروری");
  const [tripTitle, setTripTitle] = useState("");
  const [tripDestination, setTripDestination] = useState("");
  const [tripStart, setTripStart] = useState("");
  const [tripEnd, setTripEnd] = useState("");
  const [tripNotes, setTripNotes] = useState("");
  const [tripType, setTripType] = useState<TripPlan["tripType"]>("nature");
  const [transportMode, setTransportMode] = useState<TripPlan["transportMode"]>("car");
  const [travelersCount, setTravelersCount] = useState("2");
  const [budgetToman, setBudgetToman] = useState("");
  const [menu, setMenu] = useState(false);
  const [sellerPortalOpen, setSellerPortalOpen] = useState(false);
  const [announcementNow,setAnnouncementNow] = useState(Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setAnnouncementNow(Date.now()),30000);return()=>window.clearInterval(timer);},[]);

  const [selectedDestination, setSelectedDestination] = useState<number | null>(null);
  useEffect(() => { if (selectedDestination !== null) recordDestinationView(selectedDestination); }, [selectedDestination]);
  const [selectedProduct, setSelectedProduct] = useState<number | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [remoteProductIds, setRemoteProductIds] = useState<string[] | null>(null);
  useEffect(() => {
    const query = productQuery.trim();
    if (query.length < 2) {
      setRemoteProductIds(null);
      return;
    }
    setRemoteProductIds(null);
    let active = true;
    const timer = window.setTimeout(async () => {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.functions.invoke("product-search", {
          body: { query, limit: 100 },
        });
        if (error) throw error;
        if (active && Array.isArray(data?.ids)) {
          setRemoteProductIds(data.ids.map((id: unknown) => String(id)));
        }
      } catch {
        if (active) {
          setRemoteProductIds(null);
        }
      }
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [productQuery]);
  const [productCategory, setProductCategory] = useState("همه");
  const [storeInStockOnly, setStoreInStockOnly] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [provinceFilter, setProvinceFilter] = useState("همه استان‌ها");
  const [tagFilter, setTagFilter] = useState("همه موضوع‌ها");
  const [regionFilter, setRegionFilter] = useState("");
  const [seasonFilter, setSeasonFilter] = useState("همه فصل‌ها");
  const [sortProducts, setSortProducts] = useState("recommended");
  const [toast, setToast] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    if (!payment) return;
    const orderNumber = params.get("order");
    if (payment === "success") {
      setToast(`پرداخت سفارش ${orderNumber || ""} با موفقیت تأیید شد.`);
      setCart({});
    } else if (payment === "failed") {
      setToast(`پرداخت سفارش ${orderNumber || ""} ناموفق بود؛ موجودی سفارش آزاد شد.`);
    } else {
      setToast(`وضعیت پرداخت سفارش ${orderNumber || ""} در حال بررسی است؛ از پرداخت مجدد خودداری کن.`);
    }
    params.delete("payment");
    params.delete("order");
    const query = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (query ? `?${query}` : "") + window.location.hash);
  }, []);
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => normalizeSiteSettings(readStore<Partial<SiteSettings>>("siteSettings", {})));
  const [catalogProducts, setCatalogProducts] = useState<typeof products>(() => readStore("adminProducts", products));
  const [catalogDestinations, setCatalogDestinations] = useState<typeof destinations>(() => readStore("adminDestinations", destinations));
  const [publicProducts, setPublicProducts] = useState<Array<(typeof products)[number] & { dbId?: string; isDemo?: boolean }>>(() => readStore("publicCatalogProducts", products));
  const [favoriteProductIds, setFavoriteProductIds] = useState<number[]>(() => readStore("favoriteProductIds", []));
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
      const stack = [...navigationHistory.current];
      if (stack[stack.length - 1] !== next) {
        if (stack.includes(next)) { while (stack.length > 1 && stack[stack.length - 1] !== next) stack.pop(); }
        else stack.push(next);
      }
      persistNavigationHistory(stack);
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
        if (active) { setFavoriteProductIds(readStore<number[]>("favoriteProductIds:guest", [])); setPlannerCloudUserId(null);setPlannerCloudReady(true);setPlannerHistory([]);setPlannerHistoryLoading(false);setPlannerSyncNotice("ذخیره محلی فعال است؛ برای همگام‌سازی بین دستگاه‌ها وارد حساب کاربری شو."); }
        return;
      }
      setFavoriteProductIds(readStore<number[]>("favoriteProductIds:" + session.user.id, []));
      setPlannerCloudReady(false);setPlannerHistory([]);setPlannerHistoryLoading(true);setPlannerSyncNotice("در حال دریافت برنامه‌های سفر و چک‌لیست از فضای ابری…");
      try {
        const remote = await getUserTripPlannerState();
        if (!active) return;
        if (remote) {
          const localState = normalizeUserTripPlannerState(plannerStateRef.current);
          const mergedState = mergeUserTripPlannerState(localState, remote);
          setTrips(mergedState.trips);
          setPackingItems(mergedState.packingItems);
          setSaved(mergedState.savedDestinationIds);
          setDeletedTrips(mergedState.deletedTrips);
          setDeletedPackingItems(mergedState.deletedPackingItems);
        }
        setPlannerCloudUserId(session.user.id);setPlannerCloudReady(true);setPlannerSyncNotice("برنامه‌های سفر و چک‌لیست به حساب کاربری متصل شدند.");
        void listUserTripPlannerHistory()
          .then(history => { if (active) setPlannerHistory(history); })
          .catch(() => { if (active) setPlannerHistory([]); })
          .finally(() => { if (active) setPlannerHistoryLoading(false); });
      } catch {
        if (active) { setPlannerCloudUserId(session.user.id);setPlannerCloudReady(false);setPlannerHistory([]);setPlannerHistoryLoading(false);setPlannerSyncNotice("همگام‌سازی ابری در دسترس نیست؛ اطلاعات محلی حفظ شده‌اند. برای تلاش مجدد بزن."); }
      }
    };
    void supabase.auth.getSession().then(({data})=>syncSession(data.session)).catch(()=>{if(active)setPlannerSyncNotice("دریافت وضعیت حساب ناموفق بود؛ اطلاعات محلی حفظ شده‌اند.");});
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{queueMicrotask(()=>{void syncSession(session);});});
    return ()=>{active=false;subscription.unsubscribe();};
  }, [plannerSyncAttempt]);

  const restorePlannerHistory = async (version: number) => {
    if (!window.confirm("نسخه انتخاب‌شده جایگزین اطلاعات فعلی سفر و چک‌لیست شود؟ نسخه فعلی نیز در تاریخچه نگهداری می‌شود.")) return;
    setPlannerHistoryLoading(true);
    try {
      const restored = await restoreUserTripPlannerHistory(version);
      setTrips(restored.trips);
      setPackingItems(restored.packingItems);
      setSaved(restored.savedDestinationIds);
      setDeletedTrips(restored.deletedTrips);
      setDeletedPackingItems(restored.deletedPackingItems);
      setPlannerHistory(await listUserTripPlannerHistory());
      setPlannerSyncNotice("نسخه " + version + " با موفقیت بازیابی شد.");
    } catch (error) {
      setPlannerSyncNotice(error instanceof Error ? error.message : "بازیابی نسخه قبلی انجام نشد.");
    } finally {
      setPlannerHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (!plannerCloudReady || !plannerCloudUserId) return;
    let active = true;
    const timeout = window.setTimeout(async () => {
      setPlannerSyncBusy(true);
      try {
        await saveUserTripPlannerState({trips,packingItems,savedDestinationIds:saved,deletedTrips,deletedPackingItems});
        const history = await listUserTripPlannerHistory();
        if (active) { setPlannerHistory(history); setPlannerSyncNotice("آخرین تغییرات سفر و چک‌لیست در حساب کاربری ذخیره شد."); }
      } catch {
        if (active) setPlannerSyncNotice("ذخیره ابری انجام نشد؛ نسخه محلی حفظ شد و پس از تغییر بعدی دوباره تلاش می‌شود.");
      } finally { if (active) setPlannerSyncBusy(false); }
    }, 850);
    return ()=>{active=false;window.clearTimeout(timeout);};
  }, [plannerCloudReady,plannerCloudUserId,trips,packingItems,saved,deletedTrips,deletedPackingItems]);

  useEffect(() => { persist("adminProducts", catalogProducts); }, [catalogProducts]);

  useEffect(() => {
    let active = true;
    void getPublicSiteSettings().then(remote => {
      if (active && remote) setSiteSettings(normalizeSiteSettings(remote));
    }).catch(() => {
      // Keep local defaults if the public settings endpoint is temporarily unavailable.
    });
    return () => { active = false; };
  }, []);


  useEffect(() => {
    const root = document.documentElement;
    const tokens: Record<string, string> = {
      "--kojachee-bg": siteSettings.luxuryBackground || "#082b23",
      "--kojachee-panel": siteSettings.luxuryPanel || "#123a2c",
      "--kojachee-text": siteSettings.luxuryText || "#f5ecd8",
      "--kojachee-admin-text": siteSettings.adminTextColor || "#202b23",
      "--kojachee-admin-muted-text": siteSettings.adminMutedTextColor || "#526055",
      "--kojachee-search": siteSettings.searchSurface || "#f4ead5",
      "--kojachee-gold": siteSettings.goldTone || "#d8b56e",
      "--kojachee-border": siteSettings.borderTone || "#d8b56e",
      "--kojachee-header": siteSettings.headerTone || "#08271f",
      "--kojachee-hero": siteSettings.heroTone || "#123a2c",
      "--kojachee-button": siteSettings.buttonTone || "#c79a4d",
      "--kojachee-card": siteSettings.cardTone || "#123a2c",
      "--kojachee-radius-scale": String(Math.min(1.4, Math.max(0.7, siteSettings.radiusScale ?? 1))),
      "--kojachee-glow": String(Math.min(1, Math.max(0, siteSettings.glowIntensity ?? 0.6))),
      "--kojachee-tab-forest": siteSettings.forestTabTone || "#176747",
      "--kojachee-tab-turquoise": siteSettings.turquoiseTabTone || "#07848c",
      "--kojachee-tab-cherry": siteSettings.cherryTabTone || "#9b2e51",
      "--kojachee-tab-carbon": siteSettings.carbonTabTone || "#425563",
      "--kojachee-tab-jade": siteSettings.jadeTabTone || "#08765f",
      "--kojachee-tab-rose": siteSettings.roseTabTone || "#b77d75",
      "--kojachee-tab-gold": siteSettings.goldTabTone || "#c69a4d",
      "--kojachee-motion-speed": String(Math.min(1.6, Math.max(0.5, siteSettings.motionSpeed ?? 1)))
    };
    Object.entries(tokens).forEach(([key, value]) => root.style.setProperty(key, value));
    root.dataset.backgroundTexture = siteSettings.backgroundTexture === false ? "off" : "on";
    root.dataset.motion = siteSettings.motionEnabled === false ? "off" : "on";
    root.dataset.motionPage = siteSettings.motionPage === false ? "off" : "on";
    root.dataset.motionScroll = siteSettings.motionScroll === false ? "off" : "on";
    root.dataset.motionHover = siteSettings.motionHover === false ? "off" : "on";
    root.dataset.motionButtons = siteSettings.motionButtons === false ? "off" : "on";
    root.dataset.motionModals = siteSettings.motionModals === false ? "off" : "on";
    return () => {
      Object.keys(tokens).forEach(key => root.style.removeProperty(key));
      ["motion","motionPage","motionScroll","motionHover","motionButtons","motionModals","backgroundTexture"].forEach(key => delete root.dataset[key]);
    };
  }, [siteSettings]);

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
  useEffect(() => {
    if (tab === "management") return;
    const root=document.querySelector<HTMLElement>("#root")||document.body;
    const apply=()=>{
      let overrides=siteSettings.visualPageOverrides;
      if(new URLSearchParams(window.location.search).get("visualEditorPreview")==="1"){
        try{const raw=localStorage.getItem("kojachee:visual-draft:"+tab);if(raw){const draft=JSON.parse(raw);if(draft&&typeof draft.elements==="object"&&Array.isArray(draft.blocks))overrides={...(overrides||{}),[tab]:draft};}}catch{/* Ignore an invalid local draft and keep published content. */}
      }
      applyVisualCustomFonts(root.ownerDocument,siteSettings.visualCustomFonts);
      applyVisualOverrides(root,tab,overrides);
    };
    apply(); const observer=new MutationObserver(apply); observer.observe(root,{childList:true,subtree:true});
    return ()=>observer.disconnect();
  },[tab,siteSettings.visualPageOverrides,siteSettings.visualCustomFonts]);
  useEffect(() => {
    if(tab==="management"||publicPage)return;
    const params=new URLSearchParams(window.location.search);
    let pageSeo=siteSettings.visualPageSeo?.[tab];
    if(params.get("visualEditorPreview")==="1"){
      try{const raw=localStorage.getItem("kojachee:visual-seo-draft:"+tab);if(raw)pageSeo=JSON.parse(raw);}catch{/* Use published SEO values. */}
    }
    const title=pageSeo?.title||siteSettings.seoTitle||siteSettings.brandName;
    const description=pageSeo?.description||siteSettings.seoDescription||"";
    document.title=title;
    const setMeta=(selector:string,attribute:"name"|"property",key:string,value:string)=>{
      let node=document.querySelector<HTMLMetaElement>(selector);
      if(!node){node=document.createElement("meta");node.setAttribute(attribute,key);document.head.appendChild(node);}
      node.content=value;
    };
    setMeta('meta[name="description"]',"name","description",description);
    setMeta('meta[property="og:title"]',"property","og:title",title);
    setMeta('meta[property="og:description"]',"property","og:description",description);
    setMeta('meta[name="twitter:card"]',"name","twitter:card","summary_large_image");
    if(pageSeo?.imageUrl&&safePageUrl(pageSeo.imageUrl)){setMeta('meta[property="og:image"]',"property","og:image",safePageUrl(pageSeo.imageUrl)||"");setMeta('meta[name="twitter:image"]',"name","twitter:image",safePageUrl(pageSeo.imageUrl)||"");}
  },[tab,publicPage,siteSettings.visualPageSeo,siteSettings.seoTitle,siteSettings.seoDescription,siteSettings.brandName]);
  useEffect(() => { persist("siteSettings", siteSettings); document.documentElement.style.setProperty("--green", siteSettings.heroTone || siteSettings.primaryColor); document.documentElement.style.setProperty("--gold", siteSettings.goldTone || siteSettings.accentColor); document.documentElement.style.setProperty("--cream", siteSettings.luxuryBackground || siteSettings.pageBackground); document.body.style.backgroundColor = siteSettings.luxuryBackground || siteSettings.pageBackground; document.title = publicPage ? (publicPage.seo_title || (publicPage.title + " | " + siteSettings.brandName)) : (siteSettings.seoTitle || defaultSiteSettings.seoTitle); const descriptionMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]') ?? document.createElement("meta"); if (!descriptionMeta.isConnected) { descriptionMeta.name = "description"; document.head.appendChild(descriptionMeta); } descriptionMeta.content = publicPage ? (publicPage.seo_description || publicPage.summary || "") : (siteSettings.seoDescription || defaultSiteSettings.seoDescription); }, [siteSettings, publicPage]);

  useEffect(() => { persist("cart", cart); }, [cart]);
  useEffect(() => {
    if (!publicProductsLive) return;
    setCart(current => normalizeStoreCart(current, publicProducts));
  }, [publicProducts, publicProductsLive]);
  useEffect(() => {
    if (publicProductsLive && selectedProduct !== null && !publicProducts.some(product => product.id === selectedProduct)) {
      setSelectedProduct(null);
    }
  }, [publicProducts, publicProductsLive, selectedProduct]);
  useEffect(() => { persist("saved", saved); }, [saved]);
  useEffect(() => { persist(plannerCloudUserId ? "favoriteProductIds:" + plannerCloudUserId : "favoriteProductIds:guest", favoriteProductIds); }, [favoriteProductIds, plannerCloudUserId]);
  useEffect(() => {
    if (!supabase || !plannerCloudUserId || !publicProductsLive) return;
    let active = true;
    void (async () => {
      const { data, error } = await supabase.from("user_product_favorites").select("product_id").eq("user_id", plannerCloudUserId).limit(500);
      if (error) throw error;
      if (!active) return;
      const idByDbId = new globalThis.Map(publicProducts.filter(product => product.dbId).map(product => [product.dbId!, product.id]));
      const cloudIds = (data || []).map(row => idByDbId.get(row.product_id)).filter((id): id is number => typeof id === "number");
      const merged = Array.from(new Set([...favoriteProductIds, ...cloudIds])).slice(0, 500);
      setFavoriteProductIds(merged);
      const missingRemote = publicProducts.filter(product => product.dbId && merged.includes(product.id)).map(product => ({ user_id: plannerCloudUserId, product_id: product.dbId! }));
      if (missingRemote.length) {
        const { error: syncError } = await supabase.from("user_product_favorites").upsert(missingRemote, { onConflict: "user_id,product_id", ignoreDuplicates: true });
        if (syncError) throw syncError;
      }
    })().catch(() => { if (active) setToast("همگام‌سازی علاقه‌مندی‌ها انجام نشد؛ فهرست این دستگاه حفظ شده است."); });
    return () => { active = false; };
  }, [plannerCloudUserId, publicProducts, publicProductsLive]);
  useEffect(() => { persist("tripPlans", trips); }, [trips]);
  useEffect(() => { persist("packingItems", packingItems); }, [packingItems]);
  useEffect(() => { persist("deletedTrips", deletedTrips); }, [deletedTrips]);
  useEffect(() => { persist("deletedPackingItems", deletedPackingItems); }, [deletedPackingItems]);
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
        setSelectedDestination(null); setSelectedProduct(null); setCartOpen(false); setSelectedModule(null); setMenu(false); setGlobalSearchOpen(false);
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
      (!regionFilter || d.region === regionFilter) &&
      matchesDestinationSeason(d.bestSeason, seasonFilter);
  }), [publicDestinations, query, provinceFilter, tagFilter, regionFilter, seasonFilter]);
  const cartSummary = summarizeStoreCart(cart, publicProducts);
  const count = cartSummary.count;
  const total = cartSummary.subtotal;
  const shippingTotal = cartSummary.shipping;
  const productCategories = ["همه", ...Array.from(new Set(publicProducts.map(product => product.category)))];
  const filteredProducts = useMemo(() => {
    const useRemoteIds = productQuery.trim().length >= 2 && remoteProductIds !== null;
    const result = publicProducts.filter(product =>
      (productCategory === "همه" || product.category === productCategory) &&
      (!storeInStockOnly || (product.stockQuantity ?? 0) > 0) &&
      (useRemoteIds
        ? Boolean(product.dbId && remoteProductIds.includes(product.dbId))
        : matchesSearch(productQuery, [product.name, product.category, product.tag, product.brand, product.sku, product.barcode, product.description]))
    );
    if (sortProducts === "price-low") return [...result].sort((a, b) => a.price - b.price);
    if (sortProducts === "price-high") return [...result].sort((a, b) => b.price - a.price);
    return result;
  }, [publicProducts, productCategory, productQuery, remoteProductIds, sortProducts, storeInStockOnly]);

  const navLabels: Record<string, string> = {
    home: siteSettings.navHomeLabel, tourism: siteSettings.navTourismLabel,
    map: siteSettings.navMapLabel, store: siteSettings.navStoreLabel, trips: siteSettings.navTripsLabel, journal: "دفتر سفر"
  };
  const orderedNav = [...(Array.isArray(siteSettings.navOrder) ? siteSettings.navOrder : ["home", "tourism", "map", "store", "trips"]), "journal"];
  const visibleNav = nav.map(item => ({ ...item, label: navLabels[item.id] || item.label }))
    .filter(item => item.id === "home" || (item.id === "tourism" && siteSettings.enableTourism) || (item.id === "map" && siteSettings.enableMap) || (item.id === "store" && siteSettings.enableStore) || (item.id === "trips" && siteSettings.enableTrips) || item.id === "journal")
    .sort((a, b) => orderedNav.indexOf(a.id as NavItemKey) - orderedNav.indexOf(b.id as NavItemKey));
  const activeCustomNavLinks=(siteSettings.customNavLinks||[]).filter(link=>link.enabled&&link.label?.trim()&&safePageUrl(link.url));
  const customNavGroups=Array.from(new Set(activeCustomNavLinks.filter(link=>!link.parentId).map(link=>link.group?.trim()).filter((group):group is string=>Boolean(group))));
  const rootCustomNavLinks=activeCustomNavLinks.filter(link=>!link.parentId);
  const ungroupedCustomNavLinks=rootCustomNavLinks.filter(link=>!link.group?.trim());
  const customNavChildren=(parentId:string)=>activeCustomNavLinks.filter(link=>link.parentId===parentId);
  const go = (next: Tab) => {
    const enabled = next === "management" || next === "journal" || (!siteSettings.maintenanceMode && (
      next === "home" ||
      (next === "tourism" && siteSettings.enableTourism) ||
      (next === "map" && siteSettings.enableMap) ||
      (next === "store" && siteSettings.enableStore) ||
      (next === "trips" && siteSettings.enableTrips)
    ));
    if (!enabled) { setToast("این بخش در حال حاضر از تنظیمات مدیریت غیرفعال شده است."); return; }
    const nextUrl = buildMainAppTabUrl(window.location.href, next, publicPageSlug);
    const currentUrl = window.location.pathname + window.location.search + window.location.hash;
    if (nextUrl !== currentUrl) {
      const stack = [...navigationHistory.current];
      if (stack[stack.length - 1] !== next) stack.push(next);
      persistNavigationHistory(stack);
      window.history.pushState({ tab: next, navigationStack: stack, kojacheeInternal: true }, "", nextUrl);
    }
    setTab(next);
    setMenu(false);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const goBack = () => {
    const stack = [...navigationHistory.current];
    if (stack.length > 1) {
      if (window.history.state?.kojacheeInternal === true) { window.history.back(); return; }
      const previous = stack[stack.length - 2];
      const nextStack = stack.slice(0, -1);
      persistNavigationHistory(nextStack);
      const previousUrl = buildMainAppTabUrl(window.location.href, previous, publicPageSlug);
      window.history.pushState({ tab: previous, navigationStack: nextStack, kojacheeInternal: true }, "", previousUrl);
      setTab(previous); setMenu(false); setSelectedDestination(null); setSelectedProduct(null); setCartOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (tab !== "home") { go("home"); return; }
    setMenu(false);
  };
  const toggleSaved = (id: number) => setSaved(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const toggleFavoriteProduct = (id: number) => {
    const product = publicProducts.find(item => item.id === id);
    const removing = favoriteProductIds.includes(id);
    setFavoriteProductIds(current => removing ? current.filter(item => item !== id) : Array.from(new Set([...current, id])).slice(0, 500));
    if (!supabase || !plannerCloudUserId || !product?.dbId || !publicProductsLive) {
      setToast(removing ? "از علاقه‌مندی‌های این دستگاه حذف شد." : "ذخیره شد؛ برای همگام‌سازی بین دستگاه‌ها وارد حساب کاربری شو.");
      return;
    }
    void (async () => {
      const query = supabase.from("user_product_favorites");
      const result = removing
        ? await query.delete().eq("user_id", plannerCloudUserId).eq("product_id", product.dbId!)
        : await query.upsert({ user_id: plannerCloudUserId, product_id: product.dbId! }, { onConflict: "user_id,product_id", ignoreDuplicates: true });
      if (result.error) throw result.error;
      setToast(removing ? "از علاقه‌مندی‌ها حذف شد." : "به علاقه‌مندی‌های حساب کاربری اضافه شد.");
    })().catch(() => setToast("ذخیره ابری انجام نشد؛ وضعیت فعلی روی همین دستگاه نگهداری می‌شود."));
  };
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
    const normalizedBudget = budgetToman.trim().replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[٬,،\s]/g, "");
    const budget = normalizedBudget ? Number(normalizedBudget) : null;
    const people = Number(travelersCount);
    if (budget !== null && (!Number.isSafeInteger(budget) || budget < 0 || budget > 1_000_000_000_000)) { setToast("بودجه باید عددی معتبر و به تومان باشد."); return; }
    if (!Number.isSafeInteger(people) || people < 1 || people > 500) { setToast("تعداد هم‌سفران باید بین ۱ تا ۱۰۰ نفر باشد."); return; }
    const plan: TripPlan = {
      id: String(Date.now()) + "-" + Math.random().toString(36).slice(2, 8),
      title: tripTitle.trim(), destinationId: tripDestination ? Number(tripDestination) : null,
      startDate: tripStart, endDate: tripEnd, notes: tripNotes.trim(), status: "planning",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), tripType, transportMode, travelersCount: people,
      budgetToman: budget, members: Array.from({ length: people }, (_, index) => ({ id: "member-" + Date.now() + "-" + index, name: "هم‌سفر " + (index + 1), gender: "unspecified" as const, ageGroup: "adult" as const, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })), activities: [], expenses: [], checklist: [], tasks: [], stays: [], settlementPayments: []
    };
    setTrips(current => [plan, ...current]); setTripTitle(""); setTripDestination("");
    setTripStart(""); setTripEnd(""); setTripNotes(""); setBudgetToman(""); setTripType("nature");
    setTransportMode("car"); setTravelersCount("2"); setToast("پرونده سفر ساخته شد؛ می‌توانی برنامه روزانه و هزینه‌ها را ثبت کنی.");
  };
  const updateTrip = (updated: TripPlan) => {
    setTrips(current => current.map(trip => trip.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : trip));
  };
  const changeTripStatus = (id: string) => setTrips(current => current.map(trip => trip.id === id ? { ...trip, status: trip.status === "completed" ? "planning" : "completed", updatedAt: new Date().toISOString() } : trip));
  const deleteTrip = (id: string) => {
    const deletedAt = new Date().toISOString();
    setTrips(current => current.filter(trip => trip.id !== id));
    setDeletedTrips(current => [...current.filter(item => item.id !== id), { id, deletedAt }].slice(-2000));
    setToast("برنامه سفر حذف شد و حذف آن برای همگام‌سازی ثبت شد.");
  };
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
    setProvinceFilter("همه استان‌ها"); setTagFilter("همه موضوع‌ها"); setRegionFilter(""); setSeasonFilter("همه فصل‌ها"); setQuery("");
  };
  const addPackingItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = packingTitle.trim();
    if (!title) return;
    if (packingItems.some(item => normalizePackingTitle(item.title) === normalizePackingTitle(title))) {
      setToast("این مورد در چک‌لیست وجود دارد.");
      return;
    }
    setPackingItems(current => { const now = new Date().toISOString(); return [{ id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), title, category: packingCategory, checked: false, createdAt: now, updatedAt: now }, ...current]; });
    setPackingTitle("");
    setToast("مورد جدید به چک‌لیست اضافه شد.");
  };
  const addPackingItemToCategory = (rawTitle: string, category: string) => {
    const title = rawTitle.trim();
    if (!title) return;
    if (packingItems.some(item => normalizePackingTitle(item.title) === normalizePackingTitle(title))) { setToast("این مورد در چک‌لیست وجود دارد."); return; }
    setPackingItems(current => { const now = new Date().toISOString(); return [{ id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), title: title.slice(0, 80), category, checked: false, createdAt: now, updatedAt: now }, ...current]; });
    setToast("مورد به دسته «" + category + "» اضافه شد.");
  };
  const togglePackingItem = (id: string) => setPackingItems(current => current.map(item => item.id === id ? { ...item, checked: !item.checked, updatedAt: new Date().toISOString() } : item));
  const deletePackingItem = (id: string) => {
    const deletedAt = new Date().toISOString();
    setPackingItems(current => current.filter(item => item.id !== id));
    setDeletedPackingItems(current => [...current.filter(item => item.id !== id), { id, deletedAt }].slice(-2000));
  };
  const resetPackingChecks = () => { setPackingItems(current => current.map(item => ({ ...item, checked: false, updatedAt: new Date().toISOString() }))); setToast("علامت‌های چک‌لیست پاک شدند."); };

  const exportPersonalBackup = () => {
    const payload = { format: "kojachee-personal-backup", version: 3, exportedAt: new Date().toISOString(), trips, savedDestinationIds: saved, packingItems, deletedTrips, deletedPackingItems };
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
        const payload = JSON.parse(await file.text()) as { format?: string; version?: number; trips?: unknown; savedDestinationIds?: unknown; packingItems?: unknown; deletedTrips?: unknown; deletedPackingItems?: unknown };
        if (payload.format !== "kojachee-personal-backup" || ![1, 2, 3].includes(payload.version ?? 0) || !Array.isArray(payload.trips) || !Array.isArray(payload.savedDestinationIds)) throw new Error("Invalid backup schema");
        const allowedDestinations = new Set(catalogDestinations.map(destination => destination.id));
        const normalizedBackup = normalizeUserTripPlannerState({
          trips: payload.trips,
          packingItems: payload.packingItems,
          savedDestinationIds: payload.savedDestinationIds,
          deletedTrips: payload.deletedTrips,
          deletedPackingItems: payload.deletedPackingItems
        });
        const importedTrips: TripPlan[] = normalizedBackup.trips.map(trip => ({
          ...trip,
          destinationId: trip.destinationId !== null && allowedDestinations.has(trip.destinationId) ? trip.destinationId : null
        }));
        const importedSaved = normalizedBackup.savedDestinationIds.filter(id => allowedDestinations.has(id));
        const importedPacking: PackingItem[] = normalizedBackup.packingItems.map(item => ({
          ...item,
          category: packingCategories.includes(item.category) ? item.category : "ضروری"
        }));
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
        setDeletedTrips(current => [...new globalThis.Map<string, {id:string;deletedAt:string}>([...current, ...normalizedBackup.deletedTrips].map(item => [item.id, item] as const)).values()].slice(-2000));
        setDeletedPackingItems(current => [...new globalThis.Map<string, {id:string;deletedAt:string}>([...current, ...normalizedBackup.deletedPackingItems].map(item => [item.id, item] as const)).values()].slice(-2000));
        setToast("بازیابی انجام شد؛ " + uniqueTrips.length + " سفر، " + (nextSaved.length - saved.length) + " مقصد و " + uniquePacking.length + " مورد چک‌لیست اضافه شد.");
      } catch { setToast("فایل پشتیبان قابل خواندن نیست یا ساختار معتبری ندارد."); }
    };
    input.click();
  };

  const homeRecommendations = recommendDestinations(publicDestinations, saved, readStore<number[]>("recentDestinationViews", []));
  const announcementStart=siteSettings.announcementStartAt?Date.parse(siteSettings.announcementStartAt):null;
  const announcementEnd=siteSettings.announcementEndAt?Date.parse(siteSettings.announcementEndAt):null;
  const announcementActive=Boolean(siteSettings.announcement?.trim())&&siteSettings.announcementEnabled!==false&&(announcementStart===null||announcementNow>=announcementStart)&&(announcementEnd===null||announcementNow<=announcementEnd);
  const homeSectionNodes: Record<HomeSectionKey, ReactNode> = {
    hero: siteSettings.showHomeHero ? <section className="hero">{announcementActive && <div className="site-announcement"><span>{siteSettings.announcement}</span>{siteSettings.announcementLink&&siteSettings.announcementLinkLabel&&<a href={safePageUrl(siteSettings.announcementLink)||"#"} target="_blank" rel="noopener noreferrer">{siteSettings.announcementLinkLabel}<ArrowLeft size={13}/></a>}</div>}<div className="hero-copy" style={{color:getAccessibleTextColor(siteSettings.heroTextColor||"#fffaf1","#173b2c"),"--hero-foreground":getAccessibleTextColor(siteSettings.heroTextColor||"#fffaf1","#173b2c"),backgroundColor:siteSettings.heroTone||"#173b2c",backgroundImage:siteSettings.heroBackgroundImageUrl&&safePageUrl(siteSettings.heroBackgroundImageUrl) ? "linear-gradient(115deg,rgba(8,28,20,.88),rgba(8,28,20,.62)),url("+JSON.stringify(safePageUrl(siteSettings.heroBackgroundImageUrl))+")" : undefined,backgroundSize:"cover",backgroundPosition:"center"}}><span className="eyebrow">{siteSettings.heroEyebrow}</span><h1>{siteSettings.heroTitle.split("\\n").map((line, index) => <span key={index}>{index > 0 && <br/>}{line}</span>)}</h1><p>{siteSettings.heroDescription}</p><button className="primary" onClick={() => go(siteSettings.heroButtonTarget)}>{siteSettings.heroButton} <ArrowLeft size={18}/></button></div><div className="hero-image" role="img" aria-label="چشم‌انداز طبیعت ایران">{siteSettings.heroImageUrl&&<img src={siteSettings.heroImageUrl} alt="چشم‌انداز طبیعت ایران" loading="eager" fetchPriority="high" decoding="async"/>}<div className="hero-photo-caption"><span className="hero-caption-mark"><Mountain size={15}/></span><span><b>ایران، فراتر از مقصد</b><small>مسیرهایی برای کشف دوباره</small></span></div><span className="hero-photo-index">01 <i/> 06</span></div></section> : null,
    search: siteSettings.showHomeSearch && siteSettings.enableTourism ? <section className="searchbox home-search global-home-search" role="search"><Search/><input aria-label="جست‌وجوی سراسری کجاچی" placeholder="در تمام کجاچی جست‌وجو کن؛ مقصد، محصول، صفحه و امکانات..." value={globalSearchQuery} onFocus={() => setGlobalSearchOpen(true)} onChange={event => { setGlobalSearchQuery(event.target.value); setGlobalSearchOpen(true); }}/><button type="button" onClick={() => setGlobalSearchOpen(true)}>جست‌وجو</button><span className="global-search-hint">جست‌وجوی کل اپلیکیشن</span></section> : null,
    destinations: siteSettings.showHomeDestinations && siteSettings.enableTourism ? <>
      {!publicDestinationsLive && <div className="demo-notice">مقصدهای این بخش نمونهٔ نمایشی هستند؛ پس از انتشار مقصدهای واقعی در پنل مدیریت، اطلاعات اصلی جایگزین می‌شوند.</div>}
      <div className="sectionhead"><div><span className="eyebrow">{siteSettings.homeDestinationsEyebrow}</span><h2>{siteSettings.homeDestinationsTitle}</h2></div><button className="textbtn" onClick={() => go(siteSettings.homeDestinationsButtonTarget)}>{siteSettings.homeDestinationsButton} <ArrowLeft size={16}/></button></div>
      <DestinationGrid items={(publicDestinations.some(item => item.featured) ? publicDestinations.filter(item => item.featured) : publicDestinations).slice(0, 3)} saved={saved} toggle={toggleSaved} open={setSelectedDestination}/>
      {homeRecommendations.length > 0 && <section className="home-discovery" aria-labelledby="home-discovery-title">
        <div className="sectionhead"><div><span className="eyebrow">بر پایه علاقه‌مندی‌ها و بازدیدهای تو</span><h2 id="home-discovery-title">پیشنهادهای اختصاصی کجاچی</h2></div></div>
        <DestinationGrid items={homeRecommendations.slice(0, 3)} saved={saved} toggle={toggleSaved} open={setSelectedDestination}/>
      </section>}
      {trips.length > 0 && <section className="home-resume-trip"><div><span className="eyebrow">ادامه از آخرین برنامه</span><h3>{trips[0].title || "برنامه سفر ذخیره‌شده"}</h3><p>{publicDestinations.find(destination => destination.id === trips[0].destinationId)?.name || "برنامه‌ریزی سفر را ادامه بده"}</p></div><button className="primary" onClick={() => go("trips")}>ادامه برنامه سفر <ArrowLeft size={16}/></button></section>}
      {siteSettings.enableStore && publicProducts.length > 0 && <section className="home-travel-products"><div className="sectionhead"><div><span className="eyebrow">همراه مسیرهای پیش رو</span><h2>تجهیزات پیشنهادی سفر</h2></div><button className="textbtn" onClick={() => go("store")}>مشاهده فروشگاه <ArrowLeft size={15}/></button></div><div className="home-product-links">{publicProducts.filter(item => (item.stockQuantity ?? 0) > 0).slice(0, 4).map(item => <button key={item.id} onClick={() => setSelectedProduct(item.id)}><span>{item.name}</span><b>{toman(item.price)}</b></button>)}</div></section>}
    </> : null,
    features: siteSettings.showHomeFeatures ? <section className="feature-strip" aria-label="دسترسی سریع"><button type="button" className="feature-card" onClick={() => { setQuery(""); setRegionFilter(""); setProvinceFilter("همه استان‌ها"); setTagFilter("همه موضوع‌ها"); go("tourism"); }} aria-label={siteSettings.homeFeature1Title + "؛ مشاهده مقصدهای گردشگری"}><Mountain/><b>{siteSettings.homeFeature1Title}</b><small>{siteSettings.homeFeature1Description}</small><span className="feature-card-action">مشاهده مقصدها <ArrowLeft size={14}/></span></button>{siteSettings.enableMap && <button type="button" className="feature-card" onClick={() => go("map")} aria-label={siteSettings.homeFeature2Title + "؛ باز کردن نقشه ایران"}><Map/><b>{siteSettings.homeFeature2Title}</b><small>{siteSettings.homeFeature2Description}</small><span className="feature-card-action">باز کردن نقشه <ArrowLeft size={14}/></span></button>}{siteSettings.enableStore && <button type="button" className="feature-card" onClick={() => go("store")} aria-label={siteSettings.homeFeature3Title + "؛ مشاهده تجهیزات سفر"}><Tent/><b>{siteSettings.homeFeature3Title}</b><small>{siteSettings.homeFeature3Description}</small><span className="feature-card-action">مشاهده تجهیزات <ArrowLeft size={14}/></span></button>}</section> : null,
    store: siteSettings.showHomeStore && siteSettings.enableStore ? <section className="home-shop-banner"><div className="home-shop-photo" role="img" aria-label="تجهیزات کمپینگ در طبیعت">{siteSettings.homeShopImageUrl&&<img src={siteSettings.homeShopImageUrl} alt="تجهیزات کمپینگ در طبیعت" loading="lazy" decoding="async"/>}</div><div className="home-shop-content"><span className="eyebrow">{siteSettings.homeShopEyebrow}</span><h2>{siteSettings.homeShopTitle}</h2><p>{siteSettings.homeShopDescription}</p><button className="secondary-action" onClick={() => go(siteSettings.homeShopButtonTarget)}>{siteSettings.homeShopButton} <ArrowLeft size={16}/></button></div></section> : null,
    planner: siteSettings.showHomePlanner && siteSettings.enableTrips ? <section className="home-planner"><div><span className="eyebrow">{siteSettings.homePlannerEyebrow}</span><h2>{siteSettings.homePlannerTitle}</h2><p>{siteSettings.homePlannerDescription}</p></div><button className="primary" onClick={() => go(siteSettings.homePlannerButtonTarget)}>{siteSettings.homePlannerButton} <ArrowLeft size={17}/></button></section> : null
  };
  const orderedHomeSections = [...siteSettings.homeSectionOrder, ...(["hero", "search", "destinations", "features", "store", "planner"] as HomeSectionKey[]).filter(section => !siteSettings.homeSectionOrder.includes(section))];

  return <div className="app">
    <header className="top">
      <button className="iconbtn" onClick={() => setMenu(!menu)} aria-label="باز کردن منو" aria-expanded={menu}><Menu /></button>
      <button className="brand" onClick={() => go("home")} aria-label="صفحه اصلی کجاچی">{siteSettings.logoUrl ? <img className="brand-logo-image" src={siteSettings.logoUrl} alt={siteSettings.brandName} loading="eager" decoding="async"/> : <span className="brandmark">ک</span>}<span><b>{siteSettings.brandName}</b><small>{siteSettings.tagline}</small></span><AnimatedAsset kind="lottie" src={brandMotionSrc} label="نشان متحرک کجاچی" fallback={null}/><AnimatedAsset kind="rive" src={safePageUrl(siteSettings.riveHeroAnimationUrl) || undefined} label="نشان تعاملی کجاچی" fallback={null}/></button>
      <nav className="desktop-nav" aria-label="ناوبری اصلی دسکتاپ">{visibleNav.map(item => <button key={item.id} className={tab === item.id ? "active" : ""} onClick={() => go(item.id)}><item.icon size={16}/><span>{item.label}</span></button>)}{ungroupedCustomNavLinks.map(link=>customNavChildren(link.id).length?<details className="custom-nav-group custom-nav-parent" key={link.id}><summary>{link.label}</summary><div>{customNavChildren(link.id).map(child=><a key={child.id} href={child.url} target={child.target==="same"?"_self":"_blank"} rel={child.target==="same"?undefined:"noopener noreferrer"}>{child.label}</a>)}</div></details>:<a key={link.id} href={link.url} target={link.target==="same"?"_self":"_blank"} rel={link.target==="same"?undefined:"noopener noreferrer"}>{link.label}</a>)}{customNavGroups.map(group=><details className="custom-nav-group" key={group}><summary>{group}</summary><div>{rootCustomNavLinks.filter(link=>link.group?.trim()===group).map(link=>customNavChildren(link.id).length?<details className="custom-nav-subgroup" key={link.id}><summary>{link.label}</summary><div>{customNavChildren(link.id).map(child=><a key={child.id} href={child.url} target={child.target==="same"?"_self":"_blank"} rel={child.target==="same"?undefined:"noopener noreferrer"}>{child.label}</a>)}</div></details>:<a key={link.id} href={link.url} target={link.target==="same"?"_self":"_blank"} rel={link.target==="same"?undefined:"noopener noreferrer"}>{link.label}</a>)}</div></details>)}</nav>
      <div className={"connection-state " + (online ? "is-online" : "is-offline")} title={online ? "اتصال اینترنت برقرار است" : "اتصال اینترنت قطع است"}>{online ? <Wifi size={15}/> : <WifiOff size={15}/>}<span>{online ? "آنلاین" : "آفلاین"}</span></div>
      {installPrompt && <button className="installbtn" onClick={installApp}><Download size={16}/> نصب اپ</button>}
      <button className="stafflink" onClick={() => go("management")}>مدیریت کسب‌وکار</button>
      {!siteSettings.maintenanceMode && <button className="accountbtn" type="button" aria-haspopup="dialog" aria-expanded={accountOpen} aria-controls="kojachee-customer-account" onClick={() => { setMenu(false); setAccountOpen(true); }}><Users size={18}/>حساب من</button>}
      {!siteSettings.maintenanceMode && siteSettings.enableStore && publicProductsLive && publicProducts.some(product => (product.stockQuantity ?? 0) > 0) && <button className="cartbtn" onClick={() => { go("store"); setCartOpen(true); }} aria-label={"سبد خرید، " + count + " کالا"}><ShoppingBag size={19}/>{count > 0 && <i>{count}</i>}</button>}
    </header>
    {menu && <div className="menupanel" role="menu">{visibleNav.map(item => <button key={item.id} role="menuitem" onClick={() => go(item.id)}><item.icon size={18}/>{item.label}</button>)}{ungroupedCustomNavLinks.map(link=><a key={link.id} role="menuitem" href={link.url} target={link.target==="same"?"_self":"_blank"} rel={link.target==="same"?undefined:"noopener noreferrer"}>{link.label}</a>)}{customNavGroups.map(group=><details className="custom-nav-group" key={group}><summary>{group}</summary><div>{activeCustomNavLinks.filter(link=>link.group?.trim()===group).map(link=><a key={link.id} role="menuitem" href={link.url} target={link.target==="same"?"_self":"_blank"} rel={link.target==="same"?undefined:"noopener noreferrer"}>{link.label}</a>)}</div></details>)}<button role="menuitem" onClick={() => {setMenu(false);setSellerPortalOpen(true);}}><Store size={18}/>فروشگاه من</button><button role="menuitem" onClick={() => go("management")}><ShieldCheck size={18}/>پنل مدیریت</button></div>}

    <MotionShell pageKey={tab} enabled={siteSettings.motionEnabled !== false && siteSettings.motionPage !== false} speed={siteSettings.motionSpeed ?? 1} className={"page-stage page-stage-" + tab} style={{ viewTransitionName: "kojachee-page" }}>
      {siteSettings.maintenanceMode && tab !== "management" ? <section className="empty maintenance-screen" role="status"><Mountain/><b>کجاچی موقتاً در حال به‌روزرسانی است</b><span>{siteSettings.maintenanceMessage}</span><button className="primary" onClick={() => go("management")}>ورود مدیر <ShieldCheck size={16}/></button></section> : <>
      {tab === "home" && <>
        {orderedHomeSections.map(section => <Fragment key={section}>{homeSectionNodes[section]}</Fragment>)}
        <section className="home-planner"><div><span className="eyebrow">یادگار مسیرهای تو</span><h2>دفتر سفر کجاچی</h2><p>برنامه روزانه، هزینه‌ها، چک‌لیست تجهیزات و خاطرات سفرت را در یک دفتر نگه دار.</p></div><button className="primary" onClick={() => go("journal")}>باز کردن دفتر سفر <BookOpen size={17}/></button></section>
      </>}

      {tab === "tourism" && <Suspense fallback={<MotionLoading label="در حال بارگذاری مقصدهای گردشگری…"/>}><TourismPage
        intro={siteSettings.tourismIntro}
        publicDestinationsLive={publicDestinationsLive}
        query={query} setQuery={setQuery}
        provinceFilter={provinceFilter} setProvinceFilter={setProvinceFilter}
        tagFilter={tagFilter} setTagFilter={setTagFilter}
        regionFilter={regionFilter} setRegionFilter={setRegionFilter}
        seasonFilter={seasonFilter} setSeasonFilter={setSeasonFilter}
        provinceOptions={provinceOptions} tagOptions={tagOptions}
        clearDestinationFilters={clearDestinationFilters}
        filteredDestinations={filteredDestinations}
        publicDestinations={publicDestinations}
        publicCatalogLoading={publicCatalogLoading}
        saved={saved} toggleSaved={toggleSaved}
        openDestination={setSelectedDestination}
      /></Suspense>}

      {tab === "map" && <Suspense fallback={<MotionLoading label="در حال آماده‌سازی نقشه کجاچی…"/>}><MapExplorer onExit={goBack}/></Suspense>}

      {tab === "store" && <Suspense fallback={<MotionLoading label="در حال بارگذاری فروشگاه…"/>}><StorePage
        intro={siteSettings.storeIntro}
        publicProducts={publicProducts}
        publicProductsLive={publicProductsLive}
        publicCatalogLoading={publicCatalogLoading}
        productQuery={productQuery} setProductQuery={setProductQuery}
        productCategory={productCategory} setProductCategory={setProductCategory}
        productCategories={productCategories}
        storeInStockOnly={storeInStockOnly} setStoreInStockOnly={setStoreInStockOnly}
        sortProducts={sortProducts} setSortProducts={setSortProducts}
        filteredProducts={filteredProducts}
        favoriteProductIds={favoriteProductIds} toggleFavoriteProduct={toggleFavoriteProduct}
        cart={cart} setCart={setCart}
        setSelectedProduct={setSelectedProduct}
        setToast={setToast}
        count={count} total={total}
        openCart={() => setCartOpen(true)}
      /></Suspense>}

      {tab === "trips" && <Suspense fallback={<MotionLoading label="در حال بارگذاری برنامه‌ریز سفر…"/>}><TripPlannerPage
        publicProducts={publicProducts}
        plannerCloudUserId={plannerCloudUserId} plannerCloudReady={plannerCloudReady}
        plannerSyncBusy={plannerSyncBusy} plannerSyncNotice={plannerSyncNotice}
        openAccount={() => setAccountOpen(true)} retrySync={() => setPlannerSyncAttempt(value => value + 1)}
        exportBackup={exportPersonalBackup} importBackup={importPersonalBackup}
        plannerHistory={plannerHistory} plannerHistoryLoading={plannerHistoryLoading} restoreHistory={restorePlannerHistory}
        packingItems={packingItems} packingCategories={packingCategories}
        packingTitle={packingTitle} setPackingTitle={setPackingTitle}
        packingCategory={packingCategory} setPackingCategory={setPackingCategory}
        addPackingItem={addPackingItem} addPackingItemToCategory={addPackingItemToCategory} togglePackingItem={togglePackingItem}
        deletePackingItem={deletePackingItem} resetPackingChecks={resetPackingChecks}
        trips={trips} tripTitle={tripTitle} setTripTitle={setTripTitle}
        tripDestination={tripDestination} setTripDestination={setTripDestination}
        tripStart={tripStart} setTripStart={setTripStart} tripEnd={tripEnd} setTripEnd={setTripEnd}
        tripNotes={tripNotes} setTripNotes={setTripNotes}
        tripType={tripType} setTripType={setTripType} transportMode={transportMode} setTransportMode={setTransportMode}
        travelersCount={travelersCount} setTravelersCount={setTravelersCount} budgetToman={budgetToman} setBudgetToman={setBudgetToman}
        publicDestinations={publicDestinations} createTrip={createTrip} updateTrip={updateTrip}
        changeTripStatus={changeTripStatus} deleteTrip={deleteTrip}
        savedCount={saved.length}
        savedContent={saved.length > 0 ? <DestinationGrid items={publicDestinations.filter(destination => saved.includes(destination.id))} saved={saved} toggle={toggleSaved} open={setSelectedDestination}/> : null}
        goTourism={() => go("tourism")}
      /></Suspense>}

      {tab === "journal" && <Suspense fallback={<MotionLoading label="در حال آماده‌سازی دفتر سفر کجاچی…"/>}><TravelJournalBook/></Suspense>}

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
        <Suspense fallback={<MotionLoading label="در حال بارگذاری پنل مدیریت…"/>}><AdminAuthGate><Suspense fallback={<MotionLoading label="در حال آماده‌سازی مرکز مدیریت کجاچی…"/>}><AdminConsole settings={siteSettings} onChange={setSiteSettings} products={catalogProducts} onProductsChange={setCatalogProducts} destinations={catalogDestinations} onDestinationsChange={setCatalogDestinations} defaultSettings={defaultSiteSettings} contentPages={publicPages}/></Suspense></AdminAuthGate></Suspense>
      </>}
      </>}
      <ScrollMotion enabled={siteSettings.motionEnabled !== false && siteSettings.motionScroll !== false} speed={siteSettings.motionSpeed ?? 1} pageKey={tab}/>
    </MotionShell>

    {globalSearchOpen && <div className="global-search-backdrop" role="presentation" onMouseDown={event => { if(event.target===event.currentTarget) setGlobalSearchOpen(false); }}>
      <section className="global-search-dialog" role="dialog" aria-modal="true" aria-label="جست‌وجوی سراسری کجاچی">
        <div className="global-search-head"><div><span className="eyebrow">جست‌وجوی هوشمند کجاچی</span><h2>هر چیزی را در کجاچی پیدا کن</h2><small>مقصدها، محصولات، صفحات و بخش‌های اپلیکیشن</small></div><button type="button" aria-label="بستن جست‌وجو" onClick={() => setGlobalSearchOpen(false)}><X/></button></div>
        <label className="global-search-input"><Search/><input autoFocus value={globalSearchQuery} onChange={event=>setGlobalSearchQuery(event.target.value)} placeholder="مثلاً کویر، چادر، برنامه سفر، نقشه ایران..."/><kbd>ESC</kbd></label>
        <div className="global-search-results">
          {!globalSearchQuery.trim() ? <div className="global-search-empty">برای شروع، نام مقصد، محصول، صفحه یا یکی از امکانات کجاچی را بنویس.</div> : <>
            {publicDestinations.filter(item=>matchesSearch(globalSearchQuery,[item.name,item.province,item.region,item.tag,item.description])).slice(0,6).map(item=><button className="global-search-result" key={"d-"+item.id} onClick={()=>{setGlobalSearchOpen(false);setSelectedDestination(item.id);}}><span className="global-result-icon"><Mountain/></span><span><b>{item.name}</b><small>مقصد گردشگری · {item.province}</small></span><ArrowLeft/></button>)}
            {publicProducts.filter(item=>matchesSearch(globalSearchQuery,[item.name,item.category,item.tag,item.description])).slice(0,6).map(item=><button className="global-search-result" key={"p-"+item.id} onClick={()=>{setGlobalSearchOpen(false);setSelectedProduct(item.id);}}><span className="global-result-icon"><ShoppingBag/></span><span><b>{item.name}</b><small>فروشگاه · {item.category}</small></span><ArrowLeft/></button>)}
            {publicPages.filter(item=>matchesSearch(globalSearchQuery,[item.title,item.slug])).slice(0,5).map(item=><button className="global-search-result" key={"c-"+item.slug} onClick={()=>{setGlobalSearchOpen(false);window.location.href=window.location.pathname+"?page="+encodeURIComponent(item.slug);}}><span className="global-result-icon"><Package/></span><span><b>{item.title}</b><small>صفحه محتوایی کجاچی</small></span><ArrowLeft/></button>)}
            {([{label:"گردشگری و مقصدها",terms:["گردشگری","مقصد","جاذبه"],target:"tourism" as Tab,icon:Compass},{label:"نقشه تعاملی ایران",terms:["نقشه","مسیر","مکان"],target:"map" as Tab,icon:Map},{label:"فروشگاه تجهیزات سفر",terms:["فروشگاه","خرید","تجهیزات","کمپ"],target:"store" as Tab,icon:ShoppingBag},{label:"برنامه‌ریزی سفر من",terms:["برنامه سفر","سفر من","پلنر"],target:"trips" as Tab,icon:Backpack},{label:"چک‌لیست لوازم سفر",terms:["چک لیست","وسایل سفر","لوازم"],target:"trips" as Tab,icon:ClipboardList} ]).filter(item=>matchesSearch(globalSearchQuery,[item.label,...item.terms])).map(item=><button className="global-search-result" key={"m-"+item.target+"-"+item.label} onClick={()=>{setGlobalSearchOpen(false);go(item.target);}}><span className="global-result-icon"><item.icon/></span><span><b>{item.label}</b><small>بخش اپلیکیشن</small></span><ArrowLeft/></button>)}
            {!publicDestinations.some(item=>matchesSearch(globalSearchQuery,[item.name,item.province,item.region,item.tag,item.description]))&&!publicProducts.some(item=>matchesSearch(globalSearchQuery,[item.name,item.category,item.tag,item.description]))&&!publicPages.some(item=>matchesSearch(globalSearchQuery,[item.title,item.slug]))&&!["گردشگری","مقصد","جاذبه","نقشه","مسیر","مکان","فروشگاه","خرید","تجهیزات","کمپ","برنامه سفر","سفر من","پلنر","چک لیست","وسایل سفر","لوازم"].some(term=>matchesSearch(globalSearchQuery,[term]))&&<div className="global-search-empty">نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کن.</div>}
          </>}
        </div>
        <div className="global-search-foot">نتایج بر اساس اطلاعات منتشرشده و بخش‌های فعال اپلیکیشن نمایش داده می‌شوند.</div>
      </section>
    </div>}

    <footer><div className="footbrand">{siteSettings.brandName} <small>{siteSettings.tagline}</small></div><p>{siteSettings.footerText}</p>
      <div className="footer-content-links" aria-label="صفحات کجاچی">{publicPages.map(page=><a key={page.slug} href={window.location.origin+window.location.pathname+"?page="+encodeURIComponent(page.slug)}>{page.title}</a>)}</div>
      {(siteSettings.customFooterLinks||[]).filter(link=>link.enabled&&link.label?.trim()&&Boolean(safePageUrl(link.url))).map(link=><a key={link.id} href={link.url} target={link.target==="same"?"_self":"_blank"} rel={link.target==="same"?undefined:"noopener noreferrer"}>{link.label}</a>)}
      <div className="footer-contact-links">
        {siteSettings.contactPhone && <a href={"tel:"+siteSettings.contactPhone}>تماس با ما</a>}
        {siteSettings.whatsapp && <a href={"https://wa.me/"+siteSettings.whatsapp.replace(/\D/g,"")} target="_blank" rel="noopener noreferrer">واتساپ</a>}
        {siteSettings.supportEmail && <a href={"mailto:"+siteSettings.supportEmail}>ایمیل پشتیبانی</a>}
        {siteSettings.instagramUrl && <a href={siteSettings.instagramUrl} target="_blank" rel="noopener noreferrer">اینستاگرام</a>}{(siteSettings.customSocialLinks||[]).filter(link=>link.enabled&&link.label?.trim()&&safePageUrl(link.url)).map(link=><a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>)}
      </div>
      <small>نسخه در حال توسعه · KOJACHEE</small></footer>
    {selectedDestination !== null && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی…</section></div>}><DestinationModal destination={publicDestinations.find(d => d.id === selectedDestination)!} live={publicDestinationsLive} close={() => setSelectedDestination(null)} save={() => toggleSaved(selectedDestination)} saved={saved.includes(selectedDestination)} plan={() => addTrip(selectedDestination)}/></Suspense> }
    {selectedProduct !== null && publicProducts.some(product => product.id === selectedProduct) && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی…</section></div>}><ProductModal product={publicProducts.find(product => product.id === selectedProduct)!} live={publicProductsLive} available={(publicProducts.find(product => product.id === selectedProduct)?.stockQuantity ?? 0) > 0} canAdd={(cart[selectedProduct] || 0) < Math.min(publicProducts.find(product => product.id === selectedProduct)?.stockQuantity ?? 0, 20)} close={() => setSelectedProduct(null)} add={() => { const product = publicProducts.find(item => item.id === selectedProduct); if (!product || !publicProductsLive) return; setCart(current => updateStoreCartQuantity(current, product, 1)); setSelectedProduct(null); setToast("محصول به سبد خرید اضافه شد."); }}/></Suspense>}
    {cartOpen && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی…</section></div>}><CartModal items={publicProducts.filter(product => (cart[product.id] || 0) > 0)} cart={cart} live={publicProductsLive} shippingFee={shippingTotal} change={(id, delta) => setCart(current => { const product = publicProducts.find(item => item.id === id); return product ? updateStoreCartQuantity(current, product, delta) : current; })} total={total} checkout={() => { setCartOpen(false); setCheckoutOpen(true); }} close={() => setCartOpen(false)} clear={() => { setCart({}); setCartOpen(false); setToast("سبد خرید پاک شد."); }}/></Suspense>}
    {checkoutOpen && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی…</section></div>}><CheckoutModal items={publicProducts.filter(product => (cart[product.id] || 0) > 0)} cart={cart} shippingFee={shippingTotal} close={() => setCheckoutOpen(false)} onSuccess={(orderNumber,discountToman=0) => { setCheckoutOpen(false); setCart({}); setToast("سفارش شماره "+orderNumber+" با موفقیت ثبت شد."+(discountToman>0?" · تخفیف اعمال‌شده: "+new Intl.NumberFormat("fa-IR").format(discountToman)+" تومان":"")); }}/></Suspense>}
    {accountOpen && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی حساب کاربری…</section></div>}><CustomerAccountModal close={() => setAccountOpen(false)}/></Suspense>}
    {sellerPortalOpen && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی فروشگاه شما…</section></div>}><VendorPortal close={() => setSellerPortalOpen(false)}/></Suspense>}
    {selectedModule && <Suspense fallback={<div className="modalback" role="status"><section className="empty">در حال آماده‌سازی…</section></div>}><ModuleModal module={adminModules.find(item => item.name === selectedModule)!} close={() => setSelectedModule(null)}/></Suspense>}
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

function Stat({ icon: Icon, label, value }: { icon: typeof Package; label: string; value: string }) {
  return <div className="stat"><Icon/><small>{label}</small><b>{value}</b></div>;
}
