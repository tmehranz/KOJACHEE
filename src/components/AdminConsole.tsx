import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "../lib/supabase";
import { destinations, products } from "../data";
import { getPublicSiteSettings, savePublicSiteSettings, getAdminDataBank, saveAdminDataBank, type SiteSettings, type VisualElementOverride, type VisualContentBlock, type VisualBlockPreset, type VisualPageRevision, type VisualPageTemplate, type VisualDevice, type VisualBrandPalette, type VisualCustomFont } from "../lib/adminData";

const AdminServerCatalog = lazy(() => import("./AdminServerCatalog"));
const MapExplorer = lazy(() => import("./MapExplorer"));
const AdminOperations = lazy(() => import("./AdminOperations"));
const AdminDataBank = lazy(() => import("./AdminDataBank"));
const AdminResearchBank = lazy(() => import("./AdminResearchBank"));

type AdminHistory = { past: Record<string, unknown>[]; future: Record<string, unknown>[] };
const SETTINGS_GROUPS: Record<string, string[]> = {
  visual: ["visualPageOverrides","visualBlockPresets","visualPagePublishedAt","visualPageRevisions","visualPageTemplates","visualPageSeo","visualBrandPalettes","visualCustomFonts"],
  brand: ["brandName","tagline","logoUrl"],
  appearance: ["primaryColor","accentColor","pageBackground","adminTextColor","adminMutedTextColor","luxuryBackground","luxuryPanel","luxuryText","headerTone","heroTone","cardTone","searchSurface","buttonTone","goldTone","borderTone","radiusScale","glowIntensity","backgroundTexture"],
  design: ["luxuryBackground","luxuryPanel","luxuryText","adminTextColor","adminMutedTextColor","headerTone","heroTone","cardTone","searchSurface","buttonTone","goldTone","borderTone","forestTabTone","turquoiseTabTone","cherryTabTone","carbonTabTone","jadeTabTone","roseTabTone","goldTabTone","radiusScale","glowIntensity","backgroundTexture"],
  motion: ["motionEnabled","motionPage","motionScroll","motionHover","motionButtons","motionModals","motionSpeed"],
  home: ["heroEyebrow","heroTitle","heroDescription","heroButton","heroButtonTarget","heroImageUrl","homeSearchPlaceholder","homeSearchButton","homeDestinationsEyebrow","homeDestinationsTitle","homeDestinationsButton","homeFeature1Title","homeFeature1Description","homeFeature2Title","homeFeature2Description","homeFeature3Title","homeFeature3Description","homeShopEyebrow","homeShopTitle","homeShopDescription","homeShopButton","homePlannerEyebrow","homePlannerTitle","homePlannerDescription","homePlannerButton","tourismIntro","mapIntro","storeIntro","homeSectionOrder","showHomeHero","showHomeSearch","showHomeDestinations","showHomeFeatures","showHomeStore","showHomePlanner"],
  seo: ["seoTitle","seoDescription"],
  operations: ["footerText","announcement","contactPhone","whatsapp","supportEmail","instagramUrl","maintenanceMode","maintenanceMessage","enableStore","enableTourism","enableMap","enableTrips","navHomeLabel","navTourismLabel","navMapLabel","navStoreLabel","navTripsLabel","navOrder"],
  ideas: ["dataBankCategories","dataBankEntries"],
  sellers: ["dataBankCategories","dataBankEntries"],
  data: ["dataBankCategories","dataBankEntries"]
};
function pickSettings(settings: SiteSettings, keys: string[]) {
  return Object.fromEntries(keys.filter(key => key in settings).map(key => [key, settings[key as keyof SiteSettings]]));
}
function sameSnapshot(a: Record<string, unknown>, b: Record<string, unknown>) {
  return JSON.stringify(a) === JSON.stringify(b);
}
function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem("kojachee:" + key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

export default function AdminConsole({ settings, onChange, products: catalog, onProductsChange, destinations: destinationCatalog, onDestinationsChange, defaultSettings, contentPages = [] }: { settings: SiteSettings; onChange: (value: SiteSettings) => void; products: typeof products; onProductsChange: (value: typeof products) => void; destinations: typeof destinations; onDestinationsChange: (value: typeof destinations) => void; defaultSettings: SiteSettings; contentPages?: Array<{title:string;slug:string}> }) {
  const [section, setSection] = useState(() => { const requested = new URLSearchParams(window.location.search).get("adminSection"); const allowed = ["overview","visual","brand","appearance","design","motion","home","server","ideas","sellers","data","map","operations","seo","backup"]; const stored = readStore<string>("adminSection","overview"); return allowed.includes(requested || "") ? requested! : allowed.includes(stored) ? stored : "overview"; });
  const [notice, setNotice] = useState("");
  const [visualPage, setVisualPage] = useState("home");
  const [visualContentSlug,setVisualContentSlug] = useState(()=>new URLSearchParams(window.location.search).get("page")||contentPages[0]?.slug||"");
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [previewDevice, setPreviewDevice] = useState<"desktop"|"tablet"|"mobile">("desktop");
  const [mediaSearch, setMediaSearch] = useState("");
  const visualFrame = useRef<HTMLIFrameElement>(null);
  const visualSelectionElementRef = useRef<HTMLElement|null>(null);
  const [visualInteractionMode,setVisualInteractionMode] = useState(false);
  const visualInteractionModeRef = useRef(false);
  const toggleVisualInteractionMode = () => { const next=!visualInteractionModeRef.current;visualInteractionModeRef.current=next;setVisualInteractionMode(next); };
  const [visualSelection, setVisualSelection] = useState<{selector:string;tag:string;text:string;textNodeIndex:number;linkUrl?:string;color:string;backgroundColor:string;imageUrl:string;imagePosition:string;objectFit:string;fontFamily:string;fontSize:string;fontWeight:string;lineHeight:string;letterSpacing:string;textAlign:string;width:string;height:string;minWidth:string;maxWidth:string;minHeight:string;maxHeight:string;padding:string;margin:string;borderRadius:string;borderWidth:string;borderColor:string;opacity:string;boxShadow:string;textDecoration:string} | null>(null);
  const [visualFieldHistory,setVisualFieldHistory] = useState<Record<string,{past:string[];future:string[]}>>({});
  const [paletteName,setPaletteName]=useState("");
  const [fontFamilyName,setFontFamilyName]=useState("");
  const [fontUploadBusy,setFontUploadBusy]=useState(false);
  const suppressVisualHistory=useRef(false);
  const [newBlockText, setNewBlockText] = useState("");
  const [newBlockTitle, setNewBlockTitle] = useState("");
  const [newBlockImageUrl, setNewBlockImageUrl] = useState("");
  const [newBlockHref, setNewBlockHref] = useState("/tourism");
  const [newBlockType, setNewBlockType] = useState<VisualContentBlock["type"]>("text");
  const [visualFrameReady, setVisualFrameReady] = useState(false);
  const [history, setHistory] = useState<Record<string, AdminHistory>>(() => readStore("adminSettingsHistory", {}));
  const previousSettings = useRef(settings);
  const skipHistoryCapture = useRef(false);

  useEffect(() => {
    let alive = true;
    void getAdminDataBank().then(bank => {
      if (!alive) return;
      onChange({ ...settings, dataBankCategories: bank.categories, dataBankEntries: bank.entries });
    }).catch(error => {
      if (alive) setNotice("بارگذاری بانک اطلاعات خصوصی ناموفق بود: " + (error instanceof Error ? error.message : "خطای نامشخص"));
    }).finally(() => { if (alive) setDataBankLoading(false); });
    return () => { alive = false; };
  }, []);

  const [savingSettings, setSavingSettings] = useState(false);
  const [dataBankLoading, setDataBankLoading] = useState(true);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [draftProduct, setDraftProduct] = useState({ name: "", category: "تجهیزات سفر", price: "0", tag: "جدید", image: "" });
  const [editingDestinationId, setEditingDestinationId] = useState<number | null>(null);
  const [draftDestination, setDraftDestination] = useState({ name: "", province: "", region: "مرکز", tag: "", description: "", image: "", bestSeason: "", duration: "", difficulty: "", featured: false });
  const update = (key: keyof SiteSettings, value: string) => onChange({ ...settings, [key]: value });
  const historyFor = (id: string): AdminHistory => history[id] || { past: [], future: [] };
  const changeHistory = (id: string, next: AdminHistory) => setHistory(current => {
    const updated = { ...current, [id]: { past: next.past.slice(-5), future: next.future.slice(-5) } };
    try { localStorage.setItem("kojachee:adminSettingsHistory", JSON.stringify(updated)); } catch { /* History remains available for this session. */ }
    return updated;
  });
  useEffect(() => {
    const before = previousSettings.current;
    if (skipHistoryCapture.current) { skipHistoryCapture.current = false; previousSettings.current = settings; return; }
    for (const [id, keys] of Object.entries(SETTINGS_GROUPS)) {
      const oldSnapshot = pickSettings(before, keys);
      const newSnapshot = pickSettings(settings, keys);
      if (!sameSnapshot(oldSnapshot, newSnapshot)) {
        const currentHistory = historyFor(id);
        changeHistory(id, { past: [...currentHistory.past, oldSnapshot].slice(-5), future: [] });
      }
    }
    previousSettings.current = settings;
  }, [settings]);
  useEffect(()=>{if(!visualSelection)return;let frameId=0;frameId=window.requestAnimationFrame(()=>{const doc=visualFrame.current?.contentDocument;const element=doc?.querySelector(visualSelection.selector) as HTMLElement|null;if(!element)return;const style=doc?.defaultView?.getComputedStyle(element);if(!style)return;setVisualSelection(current=>current?{...current,color:style.color,backgroundColor:style.backgroundColor,fontFamily:(style.fontFamily||"").split(",")[0].replace(/[\"']/g,""),fontSize:style.fontSize,fontWeight:style.fontWeight,lineHeight:style.lineHeight,letterSpacing:style.letterSpacing,textAlign:style.textAlign,width:style.width,height:style.height,minWidth:style.minWidth,maxWidth:style.maxWidth,minHeight:style.minHeight,maxHeight:style.maxHeight,padding:style.padding,margin:style.margin,borderRadius:style.borderRadius,borderWidth:style.borderWidth,borderColor:style.borderColor,opacity:style.opacity,boxShadow:style.boxShadow,textDecoration:style.textDecorationLine,objectFit:style.objectFit,imagePosition:element.tagName.toLowerCase()==="img"?style.objectPosition:style.backgroundPosition}:current);});return()=>window.cancelAnimationFrame(frameId);},[previewDevice]);
  const restoreSectionSnapshot = (id: string, direction: "undo" | "redo") => {
    const currentHistory = historyFor(id);
    const source = direction === "undo" ? currentHistory.past : currentHistory.future;
    if (!source.length) return;
    const target = source[source.length - 1];
    const currentSnapshot = pickSettings(settings, SETTINGS_GROUPS[id] || []);
    const nextHistory = direction === "undo"
      ? { past: source.slice(0, -1), future: [...currentHistory.future, currentSnapshot].slice(-5) }
      : { past: [...currentHistory.past, currentSnapshot].slice(-5), future: source.slice(0, -1) };
    changeHistory(id, nextHistory);
    skipHistoryCapture.current = true;
    const restored = { ...settings, ...target } as SiteSettings;
    previousSettings.current = restored;
    onChange(restored);
    setNotice(direction === "undo" ? "ویرایش قبلی این بخش بازیابی شد." : "ویرایش بعدی این بخش بازیابی شد.");
  };
  const saveCurrentSection = async () => {
    if (savingSettings) return;
    if (["ideas","sellers","data"].includes(section) && dataBankLoading) { setNotice("بانک اطلاعات خصوصی هنوز بارگذاری نشده است؛ کمی صبر کن و دوباره تلاش کن."); return; }
    setSavingSettings(true); setNotice("");
    try {
      const keys = SETTINGS_GROUPS[section] || [];
      if (["ideas","sellers","data"].includes(section)) {
        const savedBank = await saveAdminDataBank(settings.dataBankCategories || [], settings.dataBankEntries || []);
        onChange({ ...settings, dataBankCategories: savedBank.categories, dataBankEntries: savedBank.entries });
        setNotice("بانک اطلاعات خصوصی با مجوز مدیر ذخیره شد؛ اطلاعات تماس و یادداشت‌ها در تنظیمات عمومی سایت قرار نمی‌گیرند.");
      } else {
        const latestRemote = await getPublicSiteSettings();
        const mergedSettings = { ...defaultSettings, ...(latestRemote || {}), ...pickSettings(settings, keys) } as SiteSettings;
        const savedSettings = await savePublicSiteSettings(mergedSettings);
        onChange({ ...settings, ...pickSettings(savedSettings, keys) } as SiteSettings);
        setNotice("فقط تنظیمات بخش «" + ({brand:"هویت برند",appearance:"رنگ و ظاهر",design:"طراحی اجزا",motion:"موشن‌گرافی",home:"صفحه اصلی",seo:"سئو و اطلاعات",operations:"عملیات و محتوا"}[section] || section) + "» در پایگاه داده مرکزی ذخیره شد؛ تغییرات ذخیره‌نشده سایر بخش‌ها باقی ماند.");
      }
    } catch (error) {
      setNotice("ذخیره این بخش انجام نشد: " + (error instanceof Error ? error.message : "خطای نامشخص"));
    } finally { setSavingSettings(false); }
  };

  useEffect(() => {
    const onAdminNavigate = (event: Event) => {
      const detail = (event as CustomEvent<{section?:string}>).detail;
      if (detail?.section) {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", "management");
        url.searchParams.set("adminSection", detail.section);
        window.history.pushState({ ...(window.history.state || {}), tab:"management", adminSection:detail.section, kojacheeInternal:true }, "", url.pathname + url.search + url.hash);
        setSection(detail.section);
      }
    };
    window.addEventListener("kojachee:admin-navigate", onAdminNavigate);
    return () => window.removeEventListener("kojachee:admin-navigate", onAdminNavigate);
  }, [section]);

  useEffect(() => {
    const onAdminPopState = () => {
      const requested = new URLSearchParams(window.location.search).get("adminSection");
      const allowed = ["overview","visual","brand","appearance","design","motion","home","server","ideas","sellers","data","map","operations","seo","backup"];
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
    try { const savedSettings = await savePublicSiteSettings(settings);onChange({ ...defaultSettings, ...savedSettings });setNotice("تنظیمات مرکزی سایت با موفقیت در Supabase ذخیره شد و برای کاربران قابل دریافت است."); }
    catch (error) { setNotice("ذخیره تنظیمات مرکزی انجام نشد: " + (error instanceof Error ? error.message : "خطای نامشخص")); }
    finally { setSavingSettings(false); }
  };
  const tabs = [
    ["overview", "نمای کلی"], ["visual", "ویرایش بصری صفحات"], ["brand", "هویت برند"], ["appearance", "رنگ و ظاهر"], ["design", "طراحی اجزا"], ["motion", "موشن‌گرافی"], ["home", "صفحه اصلی"],
    ["server", "محصولات و مقصدها"], ["ideas", "ایده‌ها"], ["sellers", "فروشندگان"], ["data", "سایر بانک‌های اطلاعات"], ["map", "نقشه و مکان‌ها"], ["operations", "عملیات و محتوا"], ["seo", "سئو و اطلاعات"], ["backup", "پشتیبان‌گیری"]
  ];
  const navigateSection = (next: string) => {
    if (next === section) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "management");
    url.searchParams.set("adminSection", next);
    window.history.pushState({ ...(window.history.state || {}), tab:"management", adminSection:next, kojacheeInternal:true }, "", url.pathname + url.search + url.hash);
    setSection(next);
  };

  const visualPageOptions = [["home","صفحه اصلی"],["tourism","گردشگری"],["map","نقشه ایران"],["store","فروشگاه"],["trips","سفر من"],...(contentPages.length?[ ["content","صفحات محتوایی"] as const ]:[])] as const;
  const visualPreviewUrl = window.location.pathname+"?tab="+visualPage+(visualPage==="content"&&visualContentSlug?"&page="+encodeURIComponent(visualContentSlug):"")+"&visualEditorPreview=1";
  const getPageOverrides = (page = visualPage) => settings.visualPageOverrides?.[page] || { elements: {}, blocks: [] };
  const getPageSeo = (page = visualPage) => {const seo=settings.visualPageSeo?.[page];return {title:seo?.title||"",description:seo?.description||"",imageUrl:seo?.imageUrl||""};};
  const updatePageSeo = (patch:Partial<{title:string;description:string;imageUrl:string}>) => onChange({...settings,visualPageSeo:{...(settings.visualPageSeo||{}),[visualPage]:{...getPageSeo(),...patch}}});
  const saveVisualPageDraft = () => {
    try{localStorage.setItem("kojachee:visual-draft:"+visualPage,JSON.stringify(getPageOverrides()));localStorage.setItem("kojachee:visual-seo-draft:"+visualPage,JSON.stringify(getPageSeo()));setPreviewReloadKey(value=>value+1);setNotice("پیش‌نویس این صفحه فقط روی همین دستگاه ذخیره شد و هنوز برای کاربران منتشر نشده است.");}
    catch{setNotice("ذخیره پیش‌نویس انجام نشد؛ فضای ذخیره‌سازی مرورگر کافی نیست.");}
  };
  const loadVisualPageDraft = () => {
    try{
      const raw=localStorage.getItem("kojachee:visual-draft:"+visualPage);
      if(!raw){setNotice("برای این صفحه پیش‌نویس ذخیره‌شده‌ای وجود ندارد.");return;}
      const draft=JSON.parse(raw);
      if(!draft||typeof draft.elements!=="object"||!Array.isArray(draft.blocks)){setNotice("ساختار پیش‌نویس معتبر نیست.");return;}
      let seo=getPageSeo();try{const seoRaw=localStorage.getItem("kojachee:visual-seo-draft:"+visualPage);if(seoRaw)seo=JSON.parse(seoRaw);}catch{/* Keep current page SEO. */}
      onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:draft},visualPageSeo:{...(settings.visualPageSeo||{}),[visualPage]:seo}});
      setPreviewReloadKey(value=>value+1);setNotice("پیش‌نویس بازیابی شد؛ برای نمایش عمومی باید آن را منتشر کنی.");
    }catch{setNotice("خواندن پیش‌نویس ناموفق بود.");}
  };
  const saveVisualPageTemplate = () => {
    const name=window.prompt("نام قالب صفحه را وارد کن:",(visualPageOptions.find(([id])=>id===visualPage)?.[1]||visualPage)+" · قالب");
    if(!name?.trim())return;
    const template:VisualPageTemplate={id:"template-"+Date.now(),name:name.trim(),sourcePage:visualPage,createdAt:new Date().toISOString(),overrides:JSON.parse(JSON.stringify(getPageOverrides()))};
    onChange({...settings,visualPageTemplates:[...(settings.visualPageTemplates||[]),template].slice(-20)});
    setNotice("قالب صفحه در کتابخانه مرکزی ذخیره شد.");
  };
  const applyVisualPageTemplate = (template:VisualPageTemplate) => {
    if(getPageOverrides().blocks.length||Object.keys(getPageOverrides().elements||{}).length){
      if(!window.confirm("محتوای فعلی صفحه با این قالب جایگزین شود؟ تغییرات منتشر نمی‌شوند."))return;
    }
    const next={...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:template.overrides}};
    onChange(next);
    try{localStorage.setItem("kojachee:visual-draft:"+visualPage,JSON.stringify(template.overrides));}catch{/* The page remains editable in this session. */}
    setPreviewReloadKey(value=>value+1);setVisualSelection(null);setNotice("قالب به‌صورت پیش‌نویس روی این صفحه اعمال شد؛ برای کاربران منتشر نشده است.");
  };
  const removeVisualPageTemplate = (templateId:string) => {
    onChange({...settings,visualPageTemplates:(settings.visualPageTemplates||[]).filter(template=>template.id!==templateId)});
    setNotice("قالب از کتابخانه حذف شد.");
  };
  const restoreVisualRevision = async (revision:VisualPageRevision,publishNow:boolean) => {
    if(publishNow&&!window.confirm("این نسخه فوراً برای کاربران منتشر شود؟"))return;
    if(!publishNow){
      try{localStorage.setItem("kojachee:visual-draft:"+visualPage,JSON.stringify(revision.overrides));onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:revision.overrides}});setPreviewReloadKey(value=>value+1);setNotice("نسخه انتخاب‌شده به پیش‌نویس بازیابی شد؛ هنوز منتشر نشده است.");}
      catch{setNotice("بازیابی نسخه به پیش‌نویس انجام نشد.");}
      return;
    }
    if(savingSettings)return;
    setSavingSettings(true);setNotice("");
    try{
      const latest=await getPublicSiteSettings();const now=new Date().toISOString();
      const restored:VisualPageRevision={id:"revision-"+Date.now(),publishedAt:now,overrides:revision.overrides,restoredFrom:revision.id};
      const revisions={...(latest?.visualPageRevisions||{}),[visualPage]:[...(latest?.visualPageRevisions?.[visualPage]||[]),restored].slice(-10)};
      const merged={...defaultSettings,...(latest||{}),visualPageOverrides:{...(latest?.visualPageOverrides||{}),[visualPage]:revision.overrides},visualPagePublishedAt:{...(latest?.visualPagePublishedAt||{}),[visualPage]:now},visualPageRevisions:revisions} as SiteSettings;
      const saved=await savePublicSiteSettings(merged);
      onChange({...settings,visualPageOverrides:saved.visualPageOverrides,visualPagePublishedAt:saved.visualPagePublishedAt,visualPageRevisions:saved.visualPageRevisions,visualPageSeo:saved.visualPageSeo});
      localStorage.removeItem("kojachee:visual-draft:"+visualPage);localStorage.removeItem("kojachee:visual-seo-draft:"+visualPage);setPreviewReloadKey(value=>value+1);setNotice("نسخه انتخاب‌شده بازیابی و منتشر شد.");
    }catch(error){setNotice("بازگردانی نسخه انجام نشد: "+(error instanceof Error?error.message:"خطای نامشخص"));}
    finally{setSavingSettings(false);}
  };
  const publishVisualPage = async () => {
    if(savingSettings)return;
    setSavingSettings(true);setNotice("");
    try{
      const latest=await getPublicSiteSettings();
      const publishedAt={...(latest?.visualPagePublishedAt||{}),[visualPage]:new Date().toISOString()};
      const revision:VisualPageRevision={id:"revision-"+Date.now(),publishedAt:publishedAt[visualPage],overrides:JSON.parse(JSON.stringify(getPageOverrides()))};
      const visualPageRevisions={...(latest?.visualPageRevisions||{}),[visualPage]:[...(latest?.visualPageRevisions?.[visualPage]||[]),revision].slice(-10)};
      const merged={...defaultSettings,...(latest||{}),visualPageOverrides:{...(latest?.visualPageOverrides||{}),[visualPage]:getPageOverrides()},visualBlockPresets:settings.visualBlockPresets??latest?.visualBlockPresets??[],visualPagePublishedAt:publishedAt,visualPageRevisions,visualPageSeo:{...(latest?.visualPageSeo||{}),[visualPage]:getPageSeo()}} as SiteSettings;
      const saved=await savePublicSiteSettings(merged);
      onChange({...settings,visualPageOverrides:saved.visualPageOverrides,visualBlockPresets:saved.visualBlockPresets,visualPagePublishedAt:saved.visualPagePublishedAt,visualPageRevisions:saved.visualPageRevisions,visualPageSeo:saved.visualPageSeo});
      localStorage.removeItem("kojachee:visual-draft:"+visualPage);setPreviewReloadKey(value=>value+1);
      setNotice("صفحه «"+(visualPageOptions.find(([id])=>id===visualPage)?.[1]||visualPage)+"» در پایگاه داده مرکزی منتشر شد.");
    }catch(error){setNotice("انتشار صفحه انجام نشد: "+(error instanceof Error?error.message:"خطای نامشخص"));}
    finally{setSavingSettings(false);}
  };
  const makeVisualSelector = (element: Element) => {
    const doc=visualFrame.current?.contentDocument;
    const pageStage=doc?.querySelector(".page-stage");
    const root=doc?.querySelector("#root");
    const insidePage=Boolean(pageStage&&pageStage.contains(element));
    const boundary=insidePage?pageStage:root;
    const parts: string[] = []; let node: Element | null = element;
    while (node && node !== boundary) {
      const current: Element = node;
      const parentElement: Element | null = current.parentElement; if (!parentElement) break;
      const siblings: Element[] = Array.from(parentElement.children) as Element[];
      const sameTagSiblings = siblings.filter((candidate: Element) => candidate.tagName === current.tagName);
      parts.unshift(current.tagName.toLowerCase() + ":nth-of-type(" + (sameTagSiblings.indexOf(current) + 1) + ")");
      node = parentElement;
    }
    return (insidePage?".page-stage > ":"#root > ")+parts.join(" > ");
  };
  const readDirectText = (element: Element, textNodeIndex = 0) => (Array.from(element.childNodes).filter(node => node.nodeType === Node.TEXT_NODE)[textNodeIndex]?.textContent || "").trim();
  const onVisualFrameLoad = () => {
    const frame = visualFrame.current; const doc = frame?.contentDocument; if (!doc) return;
    setVisualFrameReady(true);
    visualSelectionElementRef.current=null;
    const style = doc.createElement("style"); style.dataset.kojacheeEditor = "true";
    style.textContent = "body{cursor:crosshair!important}#root *{cursor:crosshair!important}#root *:hover{outline:2px dashed #a9875a!important;outline-offset:2px}#root [data-kojachee-custom-block]{outline:2px solid #285b43!important}[data-kojachee-selected]{outline:3px solid #d59b35!important;outline-offset:3px;position:relative;z-index:2}";
    doc.head.appendChild(style);
    doc.addEventListener("click", event => {
      if(visualInteractionModeRef.current)return;
      const eventNode=event.target as Node|null;
      const target = eventNode?.nodeType===Node.ELEMENT_NODE?eventNode as Element:eventNode?.parentElement;
      if(!target||target.closest("svg,script,style,link,meta,input,textarea,select,option,video,audio"))return;
      const range=doc.caretRangeFromPoint?.(event.clientX,event.clientY);
      const caretDoc=doc as Document&{caretPositionFromPoint?:(x:number,y:number)=>{offsetNode:Node}|null};
      const caretPosition=caretDoc.caretPositionFromPoint?.(event.clientX,event.clientY);
      const textNodeAtPoint=range?.startContainer||caretPosition?.offsetNode;
      const clickedTextNode=textNodeAtPoint?.nodeType===Node.TEXT_NODE?textNodeAtPoint as ChildNode:null;
      const textElement=clickedTextNode?.parentElement;
      const textIsInStage=Boolean(textElement&&(doc.querySelector(".page-stage")?.contains(textElement)||textElement.closest("header.top,footer")));
      const element = (textIsInStage?textElement:target.closest("#root *, #root > header.top *, #root > footer *")) as Element|null; if (!element) return;
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      visualSelectionElementRef.current?.removeAttribute("data-kojachee-selected");
      (element as HTMLElement).setAttribute("data-kojachee-selected","true");
      visualSelectionElementRef.current=element as HTMLElement;
      const selector = makeVisualSelector(element);
      const directTextNodes=Array.from(element.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE);
      const textNodeIndex=clickedTextNode&&clickedTextNode.parentElement===element?Math.max(0,directTextNodes.indexOf(clickedTextNode)):0;
      const computed=doc.defaultView?.getComputedStyle(element);
      const lineRatio=computed&&computed.lineHeight!=="normal"?String(Math.round((Number.parseFloat(computed.lineHeight)/Math.max(1,Number.parseFloat(computed.fontSize)))*10)/10):"normal";
      const shadowPresets=["none","0 4px 14px rgba(30,55,40,.10)","0 12px 30px rgba(30,55,40,.14)","0 20px 50px rgba(30,55,40,.20)","0 0 24px rgba(199,168,108,.30)"];
      const isImageElement=element.tagName.toLowerCase()==="img";
      const backgroundImageUrl=computed?.backgroundImage.match(/url\([\"']?(.*?)[\"']?\)/)?.[1]||"";
      setVisualSelection({ selector, tag:element.tagName.toLowerCase(), text:readDirectText(element,textNodeIndex), textNodeIndex, color:computed?.color||"", backgroundColor:computed?.backgroundColor||"", imageUrl:isImageElement?(element as HTMLImageElement).src:backgroundImageUrl, imagePosition:isImageElement?computed?.objectPosition||"center":computed?.backgroundPosition||"center",objectFit:computed?.objectFit||"cover",fontFamily:(computed?.fontFamily||"").split(",")[0].replace(/[\"']/g,""),fontSize:computed?.fontSize||"16px",fontWeight:computed?.fontWeight||"400",lineHeight:lineRatio,letterSpacing:computed?.letterSpacing||"normal",textAlign:computed?.textAlign||"right",width:computed?.width||"auto",height:computed?.height||"auto",minWidth:computed?.minWidth||"0px",maxWidth:computed?.maxWidth||"none",minHeight:computed?.minHeight||"0px",maxHeight:computed?.maxHeight||"none",padding:computed?.padding||"0px",margin:computed?.margin||"0px",borderRadius:computed?.borderRadius||"0px",borderWidth:computed?.borderWidth||"0px",borderColor:computed?.borderColor||"transparent",opacity:computed?.opacity||"1",boxShadow:shadowPresets.includes(computed?.boxShadow||"none")?computed?.boxShadow||"none":"none",textDecoration:computed?.textDecorationLine||"none"});
      if(element.tagName.toLowerCase()==="a")setVisualSelection(current=>current?{...current,linkUrl:element.getAttribute("href")||""}:current);
      doc.querySelectorAll("[data-kojachee-selected]").forEach(node=>node.removeAttribute("data-kojachee-selected"));
      element.setAttribute("data-kojachee-selected","true");
    }, true);
  };
  const updateVisualElement = (patch: VisualElementOverride) => {
    if (!visualSelection) return;
    const styleKeys=["color","backgroundColor","imagePosition","objectFit","fontFamily","fontSize","fontWeight","lineHeight","letterSpacing","textAlign","width","height","minWidth","maxWidth","minHeight","maxHeight","padding","margin","borderRadius","borderWidth","borderStyle","borderColor","opacity","boxShadow","textDecoration","hidden"] as const;
    if(!suppressVisualHistory.current){for(const key of Object.keys(patch)){const previous=(visualSelection as unknown as Record<string,unknown>)[key];if(previous!==undefined&&key!=="responsive"){const value=String(previous);setVisualFieldHistory(state=>{const id=visualFieldKey(key);const item=state[id]||{past:[],future:[]};if(item.past[item.past.length-1]===value)return state;return {...state,[id]:{past:[...item.past,value].slice(-30),future:[]}};});}}}
    if(patch.imageUrl!==undefined&&patch.imageUrl.trim()&&!isSafeVisualImage(patch.imageUrl.trim())){setNotice("نشانی تصویر باید با http یا https شروع شود و به تصویر معتبر اشاره کند.");return;}
    if(patch.linkUrl!==undefined&&patch.linkUrl.trim()&&!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(patch.linkUrl.trim())){setNotice("پیوند باید با https، http، mailto، tel، / یا # شروع شود.");return;}
    if(patch.linkUrl?.trim().startsWith("//")){setNotice("پیوندهای پروتکل‌نسبی پذیرفته نمی‌شوند؛ از https:// استفاده کن.");return;}
    const frameElement = visualFrame.current?.contentDocument?.querySelector(visualSelection.selector) as HTMLElement | null;
    if (frameElement) {
      if (patch.text !== undefined) { const textNodes=Array.from(frameElement.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE);const index=Number.isInteger(patch.textNodeIndex)?Math.max(0,patch.textNodeIndex as number):visualSelection.textNodeIndex;const textNode=textNodes[index];if(textNode)textNode.textContent=patch.text;else frameElement.insertBefore(frameElement.ownerDocument.createTextNode(patch.text),frameElement.firstChild); }
      if (patch.color) frameElement.style.color=patch.color;
      if (patch.backgroundColor) frameElement.style.backgroundColor=patch.backgroundColor;
      if (patch.imageUrl !== undefined) { if(frameElement.tagName.toLowerCase()==="img"){if(patch.imageUrl)(frameElement as HTMLImageElement).src=patch.imageUrl;else frameElement.removeAttribute("src");}else frameElement.style.backgroundImage=patch.imageUrl?"url("+JSON.stringify(patch.imageUrl)+")":"none"; }
      if(patch.imagePosition){if(frameElement.tagName.toLowerCase()==="img")(frameElement as HTMLImageElement).style.objectPosition=patch.imagePosition;else frameElement.style.backgroundPosition=patch.imagePosition;}
      if(patch.fontFamily){const fontKey=patch.fontFamily.toLowerCase().replace(/[^a-z0-9]+/g,"-");const fontQueries:Record<string,string>={"vazirmatn":"Vazirmatn:wght@300;400;500;600;700;800;900","estedad":"Estedad:wght@300;400;500;600;700;800;900","noto-sans-arabic":"Noto+Sans+Arabic:wght@300;400;500;600;700;800;900","ibm-plex-sans-arabic":"IBM+Plex+Sans+Arabic:wght@300;400;500;600;700","lalezar":"Lalezar","markazi-text":"Markazi+Text:wght@400;500;600;700"};if(fontQueries[fontKey]&&!frameElement.ownerDocument.head.querySelector('[data-kojachee-font="'+fontKey+'"]')){const link=frameElement.ownerDocument.createElement("link");link.rel="stylesheet";link.dataset.kojacheeFont=fontKey;link.href="https://fonts.googleapis.com/css2?family="+fontQueries[fontKey]+"&display=swap";frameElement.ownerDocument.head.appendChild(link);}frameElement.style.fontFamily='"'+patch.fontFamily+'",Tahoma,sans-serif';}
      const styleValues:Record<string,string|undefined>={fontSize:patch.fontSize,fontWeight:patch.fontWeight,lineHeight:patch.lineHeight,letterSpacing:patch.letterSpacing,textAlign:patch.textAlign,width:patch.width,height:patch.height,minWidth:patch.minWidth,maxWidth:patch.maxWidth,minHeight:patch.minHeight,maxHeight:patch.maxHeight,padding:patch.padding,margin:patch.margin,borderRadius:patch.borderRadius,borderWidth:patch.borderWidth,borderStyle:patch.borderStyle,borderColor:patch.borderColor,opacity:patch.opacity,boxShadow:patch.boxShadow,textDecoration:patch.textDecoration,objectFit:patch.objectFit};
      for(const [property,value] of Object.entries(styleValues))if(value!==undefined)frameElement.style.setProperty(property.replace(/[A-Z]/g,letter=>"-"+letter.toLowerCase()),value);
      if (patch.hidden !== undefined) frameElement.style.display=patch.hidden?"none":"";
    }
    const current=getPageOverrides();
    const currentElement=current.elements[visualSelection.selector]||{};
    const stylePatch=Object.fromEntries(Object.entries(patch).filter(([key])=>(styleKeys as readonly string[]).includes(key))) as VisualElementOverride;
    const nonStylePatch=Object.fromEntries(Object.entries(patch).filter(([key])=>!(styleKeys as readonly string[]).includes(key))) as VisualElementOverride;
    const savedPatch:VisualElementOverride={...nonStylePatch,...(Object.keys(stylePatch).length?{responsive:{...(currentElement.responsive||{}),[previewDevice]:{...(currentElement.responsive?.[previewDevice]||{}),...stylePatch}}}:{}) ,...(patch.text!==undefined?{textNodeIndex:visualSelection.textNodeIndex}:{})};
    const next={...current,elements:{...current.elements,[visualSelection.selector]:{...currentElement,...savedPatch}}};
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:next}});
    setVisualSelection(value=>value?{...value,...patch}:value);
  };
  const visualFieldKey = (key:string) => (visualSelection?.selector || "none")+"::"+previewDevice+"::"+key;
  const restoreVisualField = (key:string,direction:"undo"|"redo",apply:(value:string)=>void,current:string) => {const id=visualFieldKey(key);const item=visualFieldHistory[id]||{past:[],future:[]};const source=direction==="undo"?item.past:item.future;if(!source.length)return;const value=source[source.length-1];setVisualFieldHistory(state=>({...state,[id]:direction==="undo"?{past:source.slice(0,-1),future:[...item.future,current].slice(-30)}:{past:[...item.past,current].slice(-30),future:source.slice(0,-1)}}));suppressVisualHistory.current=true;apply(value);queueMicrotask(()=>{suppressVisualHistory.current=false;});};
  const saveVisualField = async () => {if(savingSettings)return;setSavingSettings(true);setNotice("");try{const remote=await getPublicSiteSettings();const merged={...defaultSettings,...(remote||{}),...pickSettings(settings,["visualPageOverrides","visualPageSeo"]) } as SiteSettings;await savePublicSiteSettings(merged);setNotice("تنظیمات جزء انتخاب‌شده در پایگاه داده مرکزی ذخیره شد.");}catch(error){setNotice("ذخیره جزء انجام نشد: "+(error instanceof Error?error.message:"خطای نامشخص"));}finally{setSavingSettings(false);}};
  const visualFieldActions = (key:string,current:string,apply:(value:string)=>void) => {const item=visualFieldHistory[visualFieldKey(key)]||{past:[],future:[]};return <div className="admin-visual-field-actions" aria-label="بازگشت، انجام مجدد و ذخیره این تنظیم"><button type="button" className="admin-secondary" title="بازگشت تغییر این فیلد" disabled={!item.past.length} onClick={()=>restoreVisualField(key,"undo",apply,current)}>↶ قبل</button><button type="button" className="admin-secondary" title="انجام مجدد تغییر این فیلد" disabled={!item.future.length} onClick={()=>restoreVisualField(key,"redo",apply,current)}>بعد ↷</button><button type="button" className="admin-action" title="ذخیره همین فیلد" disabled={savingSettings} onClick={()=>void saveVisualField()}>ذخیره</button></div>;};
  const saveBrandPalette=()=>{const name=paletteName.trim();if(!name){setNotice("برای پالت رنگ یک نام وارد کن.");return;}const colors=Array.from(new Set([settings.primaryColor,settings.accentColor,settings.pageBackground,settings.luxuryBackground,settings.luxuryPanel,settings.luxuryText].filter((value):value is string=>/^#[0-9a-f]{6}$/i.test(value||""))));if(colors.length<2){setNotice("برای ساخت پالت حداقل دو رنگ معتبر لازم است.");return;}const palette:VisualBrandPalette={id:"palette-"+crypto.randomUUID(),name,colors,createdAt:new Date().toISOString()};onChange({...settings,visualBrandPalettes:[...(settings.visualBrandPalettes||[]),palette].slice(-30)});setPaletteName("");setNotice("پالت رنگ در تنظیمات برند ثبت شد؛ برای ماندگاری روی ذخیره بخش بزن.");};
  const uploadVisualFont=async(file?:File)=>{if(!file||fontUploadBusy)return;const ext=file.name.split(".").pop()?.toLowerCase()||"";if(!["woff2","woff","ttf","otf"].includes(ext)){setNotice("فقط فونت‌های WOFF2، WOFF، TTF و OTF پذیرفته می‌شوند.");return;}if(file.size>900*1024){setNotice("حجم هر فونت حداکثر ۹۰۰ کیلوبایت است؛ برای وب از WOFF2 استفاده کن.");return;}const family=fontFamilyName.trim().replace(/["'{};\\]/g,"").slice(0,48);if(!family){setNotice("نام نمایشی فونت را وارد کن.");return;}if((settings.visualCustomFonts||[]).some(font=>font.family.toLowerCase()===family.toLowerCase())){setNotice("این نام فونت قبلاً ثبت شده است.");return;}setFontUploadBusy(true);try{const dataUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(new Error("خواندن فایل فونت ناموفق بود."));reader.onerror=()=>reject(new Error("خواندن فایل فونت ناموفق بود."));reader.readAsDataURL(file);});if(!dataUrl.startsWith("data:font/")&&!dataUrl.startsWith("data:application/")&&!dataUrl.startsWith("data:application/octet-stream"))throw new Error("نوع محتوای فایل فونت معتبر نیست.");const font:VisualCustomFont={id:"font-"+crypto.randomUUID(),family,format:ext as VisualCustomFont["format"],dataUrl,createdAt:new Date().toISOString()};onChange({...settings,visualCustomFonts:[...(settings.visualCustomFonts||[]),font].slice(-8)});const doc=visualFrame.current?.contentDocument;if(doc){const style=doc.createElement("style");style.textContent='@font-face{font-family:"'+family+'";src:url("'+dataUrl+'") format("'+(ext==="woff2"?"woff2":ext)+'");font-display:swap;font-weight:100 900}';doc.head.appendChild(style);}setFontFamilyName("");setNotice("فونت بارگذاری و به کتابخانه فونت‌های اختصاصی اضافه شد؛ برای ذخیره دائمی، ذخیره بخش و انتشار صفحه را انجام بده.");}catch(error){setNotice(error instanceof Error?error.message:"بارگذاری فونت ناموفق بود.");}finally{setFontUploadBusy(false);}};
  const addVisualBlock = () => {
    if (!visualSelection || (newBlockType!=="divider"&&!newBlockText.trim()&&!newBlockTitle.trim())) return;
    if((newBlockType==="image"||newBlockType==="cover"||newBlockType==="card")&&newBlockImageUrl.trim()&&!isSafeVisualImage(newBlockImageUrl.trim())){setNotice("نشانی تصویر باید یک تصویر معتبر HTTP یا HTTPS باشد.");return;}
    if((newBlockType==="image"||newBlockType==="cover")&&!newBlockImageUrl.trim()){setNotice("برای جزء تصویری، نشانی تصویر لازم است.");return;}
    if(newBlockType==="button"&&!isSafeVisualLink(newBlockHref)){setNotice("پیوند دکمه معتبر نیست.");return;}
    const title=newBlockTitle.trim();const body=newBlockText.trim();
    const block: VisualContentBlock={id:"visual-"+Date.now(),after:visualSelection.selector,type:newBlockType,text:body||title,title,description:body,buttonLabel:body||title||"بیشتر بدانید",href:newBlockHref.trim(),imageUrl:newBlockImageUrl.trim()||undefined,imageAlt:title||body,color:"#293b31",backgroundColor:"#fffaf1",padding:"18px",borderRadius:"16px"};
    const current=getPageOverrides();const next={...current,blocks:[...current.blocks,block]};
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:next}});
    try{localStorage.setItem("kojachee:visual-draft:"+visualPage,JSON.stringify(next));}catch{/* Keep the in-memory draft if local storage is unavailable. */}
    setPreviewReloadKey(value=>value+1);setVisualSelection(null);setNewBlockText("");setNewBlockTitle("");setNewBlockImageUrl("");setNotice("جزء جدید در پیش‌نمایش قرار گرفت؛ برای انتشار عمومی «انتشار همین صفحه» را بزن.");
  };
  const updateVisualBlock = (blockId: string, patch: Partial<VisualContentBlock>) => {
    const current=getPageOverrides();
    const blocks=current.blocks.map(block=>block.id===blockId?{...block,...patch}:block);
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:{...current,blocks}}});
    const preview=visualFrame.current?.contentDocument?.querySelector('[data-kojachee-custom-block="'+blockId+'"]') as HTMLElement|null;
    if(preview){
      if(patch.text!==undefined||patch.title!==undefined||patch.description!==undefined||patch.buttonLabel!==undefined||patch.href!==undefined||patch.imageUrl!==undefined||patch.imagePosition!==undefined||patch.type!==undefined){
        const updatedBlock=blocks.find(block=>block.id===blockId);
        if(updatedBlock){preview.replaceChildren();if((updatedBlock.type==="image"||updatedBlock.type==="cover")&&updatedBlock.imageUrl){const img=document.createElement("img");img.src=isSafeVisualImage(updatedBlock.imageUrl||"")?updatedBlock.imageUrl||"":"";img.alt=updatedBlock.imageAlt||updatedBlock.title||updatedBlock.text;img.style.cssText=updatedBlock.type==="cover"?"width:100%;height:280px;object-fit:cover;border-radius:inherit":"width:100%;max-height:300px;object-fit:cover;border-radius:12px";img.style.objectPosition=updatedBlock.imagePosition||"center";preview.append(img);if(updatedBlock.type==="cover"&&(updatedBlock.title||updatedBlock.text)){const caption=document.createElement("div");caption.textContent=updatedBlock.title||updatedBlock.text;caption.style.cssText="padding:12px 16px;font-weight:800";preview.append(caption);}}else if(updatedBlock.type==="button"){const link=document.createElement("a");link.textContent=updatedBlock.buttonLabel||updatedBlock.text;link.href=isSafeVisualLink(updatedBlock.href||"")?updatedBlock.href||"": "#";link.style.cssText="display:inline-flex;padding:10px 18px;border-radius:999px;background:#285b43;color:#fffaf1;text-decoration:none";preview.append(link);}else if(updatedBlock.type==="divider"){const line=document.createElement("hr");line.style.cssText="border:0;border-top:1px solid "+(updatedBlock.backgroundColor||"#dfe5dc");preview.append(line);}else if(updatedBlock.type==="badge"){const badge=document.createElement("span");badge.textContent=updatedBlock.text||updatedBlock.title||"نشان جدید";badge.style.cssText="display:inline-flex;padding:5px 12px;border-radius:999px;font-weight:800";preview.append(badge);}else{if(updatedBlock.type==="card"&&updatedBlock.imageUrl){const img=document.createElement("img");img.src=isSafeVisualImage(updatedBlock.imageUrl||"")?updatedBlock.imageUrl||"":"";img.alt=updatedBlock.imageAlt||updatedBlock.title||updatedBlock.text;img.style.cssText="width:100%;max-height:240px;object-fit:cover;border-radius:12px";img.style.objectPosition=updatedBlock.imagePosition||"center";preview.append(img);}if(updatedBlock.title){const heading=document.createElement("h3");heading.textContent=updatedBlock.title;preview.append(heading);}const bodyText=updatedBlock.description||updatedBlock.text;if(bodyText){const body=document.createElement("p");body.textContent=bodyText;preview.append(body);}}}
      }
      if(patch.color)preview.style.color=patch.color;
      if(patch.backgroundColor)preview.style.backgroundColor=patch.backgroundColor;
      if(patch.imagePosition){const img=preview.querySelector("img");if(img)img.style.objectPosition=patch.imagePosition;else preview.style.backgroundPosition=patch.imagePosition;}
      if(patch.hidden!==undefined)preview.style.display=patch.hidden?"none":"";
    } else if(patch.hidden===false) {
      const restored=blocks.find(block=>block.id===blockId);
      const doc=visualFrame.current?.contentDocument;
      const anchor=restored&&doc?.querySelector(restored.after);
      if(restored&&anchor?.parentElement){
        const section=doc!.createElement("section");section.dataset.kojacheeCustomBlock=restored.id;
        section.style.cssText="padding:18px;margin:12px 0;border-radius:16px;line-height:2;color:"+(restored.color||"#293b31")+";background:"+(restored.backgroundColor||"#fffaf1");
        if(restored.type==="image"&&restored.imageUrl){const img=doc!.createElement("img");img.src=isSafeVisualImage(restored.imageUrl)?restored.imageUrl:"";img.alt=restored.text;img.style.cssText="width:100%;max-height:300px;object-fit:cover;border-radius:12px";section.append(img);}
        else if(restored.type==="button"){const link=doc!.createElement("a");link.textContent=restored.buttonLabel||restored.text;link.href=isSafeVisualLink(restored.href||"")?restored.href||"": "#";section.append(link);}
        else {if(restored.type==="card"&&restored.imageUrl){const img=doc!.createElement("img");img.src=isSafeVisualImage(restored.imageUrl)?restored.imageUrl:"";img.alt=restored.title||restored.text;img.style.cssText="width:100%;max-height:240px;object-fit:cover;border-radius:12px";section.append(img);}if(restored.title){const heading=doc!.createElement("h3");heading.textContent=restored.title;section.append(heading);}const body=doc!.createElement("p");body.textContent=restored.description||restored.text;section.append(body);}
        anchor.insertAdjacentElement("afterend",section);
      }
    }
  };
  const moveVisualBlock = (blockId: string, direction: -1 | 1) => {
    const current=getPageOverrides();
    const index=current.blocks.findIndex(block=>block.id===blockId);
    const target=index+direction;
    if(index<0||target<0||target>=current.blocks.length||current.blocks[target].after!==current.blocks[index].after)return;
    const blocks=[...current.blocks];
    [blocks[index],blocks[target]]=[blocks[target],blocks[index]];
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:{...current,blocks}}});
    const doc=visualFrame.current?.contentDocument;
    const ordered=blocks.filter(block=>block.after===blocks[index].after);
    let cursor=doc?.querySelector(ordered[0]?.after||"");
    for(const block of ordered){const node=doc?.querySelector('[data-kojachee-custom-block="'+block.id+'"]');if(node&&cursor?.parentElement){cursor.insertAdjacentElement("afterend",node);cursor=node;}}
  };
  const isSafeVisualImage = (value: string) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)&&value.length<=1250000 || isSafeVisualLink(value);
  const optimizeVisualImage = async (file:File):Promise<File> => {
    try{
      const bitmap=await createImageBitmap(file);
      const scale=Math.min(1,1920/bitmap.width,1920/bitmap.height);
      const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d");if(!context){bitmap.close();return file;}
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.82));
      if(!blob)return file;
      if(blob.size>=file.size&&file.size<=8*1024*1024)return file;
      return new File([blob],file.name.replace(/\.[^.]+$/,"")+".webp",{type:"image/webp",lastModified:Date.now()});
    }catch{return file;}
  };
  const uploadImageToStorage = async (file: File): Promise<string|null> => {
    const allowed=["image/jpeg","image/png","image/webp","image/avif"];
    if(!allowed.includes(file.type)){setNotice("فقط تصاویر JPG، PNG، WebP و AVIF پذیرفته می‌شوند.");return null;}
    if(file.size>25*1024*1024){setNotice("تصویر خام نباید بیشتر از ۲۵ مگابایت باشد.");return null;}
    if(!supabase){setNotice("اتصال امن فضای ذخیره‌سازی در دسترس نیست.");return null;}
    try{
      setNotice("در حال بهینه‌سازی تصویر…");
      const optimizedFile=await optimizeVisualImage(file);
      if(optimizedFile.size>8*1024*1024){setNotice("پس از بهینه‌سازی، حجم تصویر هنوز بیشتر از ۸ مگابایت است.");return null;}
      const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
      if(sessionError||!sessionData.session){setNotice("برای بارگذاری تصویر باید با حساب مدیر وارد شوی.");return null;}
      const safeName=optimizedFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-90)||"image";
      const path="visual/"+Date.now()+"-"+safeName;
      const {data,error}=await supabase.storage.from("kojachee-media").upload(path,optimizedFile,{cacheControl:"31536000",upsert:false,contentType:optimizedFile.type});
      if(error){setNotice("بارگذاری تصویر انجام نشد: "+error.message);return null;}
      const {data:publicData}=supabase.storage.from("kojachee-media").getPublicUrl(data.path);
      setNotice("تصویر با موفقیت در کتابخانه رسانه کجاچی ذخیره شد.");
      return publicData.publicUrl;
    }catch(error){setNotice(error instanceof Error?"خطا در بارگذاری تصویر: "+error.message:"خطای نامشخص در بارگذاری تصویر.");return null;}
  };
  const uploadVisualBlockImage = (blockId: string) => {
    const input=document.createElement("input");input.type="file";input.accept="image/png,image/jpeg,image/webp,image/avif";
    input.onchange=async()=>{const file=input.files?.[0];if(!file)return;const url=await uploadImageToStorage(file);if(url)updateVisualBlock(blockId,{imageUrl:url});};input.click();
  };
  const isSafeVisualLink = (value: string) => {
    if(!value.trim())return false;
    try{const url=new URL(value,window.location.origin);return url.protocol==="https:"||url.protocol==="http:";}catch{return false;}
  };
  const saveVisualBlockPreset = (blockId: string) => {
    const block=getPageOverrides().blocks.find(item=>item.id===blockId);
    if(!block)return;
    const name=window.prompt("نام الگوی محتوا را وارد کن:",block.title||block.text.slice(0,40)||"الگوی جدید");
    if(!name?.trim())return;
    const preset:VisualBlockPreset={id:"preset-"+Date.now(),name:name.trim(),block:{type:block.type,text:block.text,title:block.title,description:block.description,imageAlt:block.imageAlt,buttonLabel:block.buttonLabel,href:block.href,color:block.color,backgroundColor:block.backgroundColor,imageUrl:block.imageUrl,hidden:false}};
    onChange({...settings,visualBlockPresets:[...(settings.visualBlockPresets||[]),preset]});
    setNotice("الگوی محتوایی در کتابخانه مرکزی ذخیره شد.");
  };
  const removeVisualBlockPreset = (presetId:string) => {
    onChange({...settings,visualBlockPresets:(settings.visualBlockPresets||[]).filter(preset=>preset.id!==presetId)});
    setNotice("الگوی انتخاب‌شده از کتابخانه حذف شد.");
  };
  const insertVisualBlockPreset = (preset:VisualBlockPreset) => {
    if(!visualSelection){setNotice("ابتدا محل قرارگیری را در پیش‌نمایش انتخاب کن.");return;}
    const block:VisualContentBlock={...preset.block,id:"visual-"+Date.now(),after:visualSelection.selector,hidden:false};
    const current=getPageOverrides();
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:{...current,blocks:[...current.blocks,block]}}});
    const doc=visualFrame.current?.contentDocument;const anchor=doc?.querySelector(block.after);
    if(doc&&anchor?.parentElement){const section=doc.createElement("section");section.dataset.kojacheeCustomBlock=block.id;section.style.cssText="padding:18px;margin:12px 0;border-radius:16px;line-height:2;color:"+(block.color||"#293b31")+";background:"+(block.backgroundColor||"#fffaf1");
      if(block.type==="image"&&block.imageUrl){const img=doc.createElement("img");img.src=isSafeVisualImage(block.imageUrl)?block.imageUrl:"";img.alt=block.imageAlt||block.text;img.style.cssText="width:100%;max-height:300px;object-fit:cover;border-radius:12px";section.append(img);}
      else if(block.type==="button"){const link=doc.createElement("a");link.textContent=block.buttonLabel||block.text;link.href=isSafeVisualLink(block.href||"")?block.href||"": "#";section.append(link);}
      else{if(block.type==="card"&&block.imageUrl){const img=doc.createElement("img");img.src=isSafeVisualImage(block.imageUrl)?block.imageUrl:"";img.alt=block.imageAlt||block.title||block.text;img.style.cssText="width:100%;max-height:240px;object-fit:cover;border-radius:12px";section.append(img);}if(block.title){const h=doc.createElement("h3");h.textContent=block.title;section.append(h);}const p=doc.createElement("p");p.textContent=block.description||block.text;section.append(p);}
      anchor.insertAdjacentElement("afterend",section);
    }
    setNotice("الگوی انتخاب‌شده به صفحه اضافه شد.");
  };
  const moveVisualBlockToSelection = (blockId: string) => {
    if(!visualSelection)return;
    const current=getPageOverrides();
    const block=current.blocks.find(item=>item.id===blockId);
    if(!block||block.after===visualSelection.selector||visualSelection.selector.includes(blockId))return;
    const blocks=current.blocks.map(item=>item.id===blockId?{...item,after:visualSelection.selector}:item);
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:{...current,blocks}}});
    const doc=visualFrame.current?.contentDocument;
    const node=doc?.querySelector('[data-kojachee-custom-block="'+blockId+'"]');
    const target=doc?.querySelector(visualSelection.selector);
    if(node&&target?.parentElement){
      node.remove();
      const siblings=blocks.filter(item=>item.after===visualSelection.selector&&item.id!==blockId);
      const last=siblings.map(item=>doc?.querySelector('[data-kojachee-custom-block="'+item.id+'"]')).filter((item):item is Element=>Boolean(item)).pop();
      (last||target).insertAdjacentElement("afterend",node as HTMLElement);
    }
    setNotice("جایگاه این محتوا به بخش انتخاب‌شده منتقل شد.");
  };
  const duplicateVisualBlock = (blockId: string) => {
    const current=getPageOverrides();
    const index=current.blocks.findIndex(block=>block.id===blockId);
    if(index<0)return;
    const source=current.blocks[index];
    const copy:VisualContentBlock={...source,id:source.id+"-copy-"+Date.now(),title:source.title?source.title+" (کپی)":source.title};
    const blocks=[...current.blocks];blocks.splice(index+1,0,copy);
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:{...current,blocks}}});
    const doc=visualFrame.current?.contentDocument;
    const original=doc?.querySelector('[data-kojachee-custom-block="'+blockId+'"]');
    if(original){const clone=original.cloneNode(true) as HTMLElement;clone.dataset.kojacheeCustomBlock=copy.id;original.insertAdjacentElement("afterend",clone);}
    setNotice("یک نسخه مستقل از این محتوا ساخته شد.");
  };
  const removeVisualBlock = (blockId: string) => {
    const current=getPageOverrides();
    onChange({...settings,visualPageOverrides:{...(settings.visualPageOverrides||{}),[visualPage]:{...current,blocks:current.blocks.filter(block=>block.id!==blockId)}}});
    visualFrame.current?.contentDocument?.querySelector('[data-kojachee-custom-block="'+blockId+'"]')?.remove();
    setNotice("بلوک محتوایی از صفحه حذف شد؛ برای ثبت نهایی، تنظیمات مرکزی را ذخیره کن.");
  };
  const uploadVisualImage = () => {
    const input=document.createElement("input");input.type="file";input.accept="image/png,image/jpeg,image/webp,image/avif";
    input.onchange=async()=>{const file=input.files?.[0];if(!file)return;const url=await uploadImageToStorage(file);if(url)updateVisualElement({imageUrl:url});};input.click();
  };
  const visualMediaItems = (() => {
    const found:{url:string;label:string;source:string}[]=[];
    for(const [page,data] of Object.entries(settings.visualPageOverrides||{})){
      for(const patch of Object.values(data.elements||{}))if(patch.imageUrl)found.push({url:patch.imageUrl,label:page+" · تصویر صفحه",source:page});
      for(const block of data.blocks||[])if(block.imageUrl)found.push({url:block.imageUrl,label:block.imageAlt||block.title||block.text||"تصویر بلوک",source:page});
    }
    for(const preset of settings.visualBlockPresets||[])if(preset.block.imageUrl)found.push({url:preset.block.imageUrl,label:preset.name,source:"الگو"});
    return Array.from(new Map(found.map(item=>[item.url,item])).values()).filter(item=>(item.label+" "+item.source).toLowerCase().includes(mediaSearch.toLowerCase()));
  })();
  const visualQualityIssues = (() => {
    const issues:{level:"error"|"warning";message:string}[]=[];
    const page=getPageOverrides();const doc=visualFrame.current?.contentDocument;
    for(const [selector] of Object.entries(page.elements||{})){
      try{if(doc&&!doc.querySelector(selector))issues.push({level:"warning",message:"عنصر ذخیره‌شده دیگر در صفحه پیدا نشد: "+selector.slice(0,55)});}
      catch{issues.push({level:"error",message:"مسیر انتخاب عنصر نامعتبر است."});}
    }
    for(const block of page.blocks){
      if(block.hidden)continue;
      if(block.type==="image"&&!block.imageUrl)issues.push({level:"error",message:"برای بلوک تصویری، تصویر انتخاب نشده است."});
      if((block.type==="image"||block.type==="card")&&block.imageUrl&&!isSafeVisualImage(block.imageUrl))issues.push({level:"error",message:"نشانی تصویر یکی از بلوک‌ها معتبر نیست."});
      if((block.type==="image"||block.type==="card")&&block.imageUrl&&!block.imageAlt?.trim())issues.push({level:"warning",message:"برای یکی از تصاویر متن جایگزین دسترس‌پذیری ثبت نشده است."});
      if(block.type==="button"&&(!block.buttonLabel?.trim()||!isSafeVisualLink(block.href||"")))issues.push({level:"error",message:"متن یا نشانی دکمه یکی از بلوک‌ها ناقص یا نامعتبر است."});
      if((!block.type||block.type==="text")&&!block.text.trim())issues.push({level:"error",message:"یک بلوک متنی خالی وجود دارد."});
      if(block.type==="card"&&!block.title?.trim()&&!block.text.trim())issues.push({level:"warning",message:"کارت معرفی بدون عنوان یا متن است."});
    }
    if(!getPageSeo().title.trim())issues.push({level:"warning",message:"عنوان اختصاصی سئو برای این صفحه ثبت نشده است."});
    if(!getPageSeo().description.trim())issues.push({level:"warning",message:"توضیحات متای این صفحه ثبت نشده است."});
    return issues;
  })();
  const colorSwatches = [...Array.from({length:1152},(_,index)=>{const hue=Math.floor(index/48)*15;const saturation=[20,35,50,65,80,95][Math.floor((index%48)/8)];const lightness=[15,25,35,45,55,65,75,85][index%8];return "hsl("+hue+" "+saturation+"% "+lightness+"%)";}),...Array.from({length:12},(_,index)=>"hsl(0 0% "+(index*9)+"%)")];

  const exportSettings = () => {
    const blob = new Blob([JSON.stringify({ format: "kojachee-admin-backup", version: 2, exportedAt: new Date().toISOString(), settings, products: catalog, destinations: destinationCatalog }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "kojachee-admin-backup.json"; a.click(); URL.revokeObjectURL(url);
    setNotice("فایل پشتیبان تنظیمات دانلود شد.");
  };
  const importSettings = () => {
    const input = document.createElement("input"); input.type = "file"; input.accept = "application/json,.json";
    input.onchange = async () => { const file = input.files?.[0]; if (!file) return; try {
      const parsed = JSON.parse(await file.text());
      if (parsed.format === "kojachee-site-settings" && parsed.settings && typeof parsed.settings === "object") { onChange({ ...defaultSettings, ...parsed.settings }); setNotice("تنظیمات قدیمی بازیابی شد؛ کاتالوگ بدون تغییر ماند."); return; }
      if (parsed.format !== "kojachee-admin-backup" || parsed.version !== 2 || !parsed.settings || typeof parsed.settings !== "object" || !Array.isArray(parsed.products) || !Array.isArray(parsed.destinations)) throw new Error();
      const validProducts = parsed.products.every((item: unknown) => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "number" && typeof (item as Record<string, unknown>).name === "string" && typeof (item as Record<string, unknown>).category === "string" && typeof (item as Record<string, unknown>).price === "number" && typeof (item as Record<string, unknown>).tag === "string" && typeof (item as Record<string, unknown>).image === "string");
      const validDestinations = parsed.destinations.every((item: unknown) => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "number" && typeof (item as Record<string, unknown>).name === "string" && typeof (item as Record<string, unknown>).province === "string" && typeof (item as Record<string, unknown>).region === "string" && typeof (item as Record<string, unknown>).tag === "string" && typeof (item as Record<string, unknown>).description === "string" && typeof (item as Record<string, unknown>).image === "string");
      if (!validProducts || !validDestinations || parsed.products.length > 2000 || parsed.destinations.length > 5000) throw new Error();
      onChange({ ...defaultSettings, ...parsed.settings }); onProductsChange(parsed.products); onDestinationsChange(parsed.destinations); setNotice("پشتیبان محلی بازیابی شد؛ فقط تنظیمات و کاتالوگ اولیه این مرورگر جایگزین شدند. داده‌های عملیاتی Supabase تغییر نکردند.");
    } catch { setNotice("فایل انتخاب‌شده معتبر نیست."); } }; input.click();
  };
  const uploadLogo = () => {
    const input = document.createElement("input"); input.type = "file"; input.accept = "image/png,image/jpeg,image/webp,image/svg+xml";
    input.onchange = async () => { const file = input.files?.[0]; if (!file) return; if (file.size > 900000) { setNotice("حجم لوگو باید کمتر از ۹۰۰ کیلوبایت باشد."); return; }
      const reader = new FileReader(); reader.onload = () => { if (typeof reader.result === "string") update("logoUrl", reader.result); setNotice("لوگو آماده شد؛ برای انتشار آن روی همه دستگاه‌ها «ذخیره تنظیمات مرکزی» را بزن."); }; reader.readAsDataURL(file);
    }; input.click();
  };
  type StringSettingKey = Exclude<{ [K in keyof SiteSettings]: SiteSettings[K] extends string ? K : never }[keyof SiteSettings], undefined>;
  const field = (label: string, key: StringSettingKey, multiline = false, hint = "") => <label className="admin-field"><span>{label}</span>{multiline ? <textarea value={settings[key]} onChange={e => update(key, e.target.value)} rows={3}/> : <input value={settings[key]} onChange={e => update(key, e.target.value)}/ >}{hint && <small>{hint}</small>}</label>;
  return <section className="admin-console">
    <div className="admin-console-head"><div><span className="eyebrow">مدیریت قابل ویرایش</span><h2>مرکز فرمان کجاچی</h2><p>کنترل هویت برند، ظاهر، صفحه اصلی، محصولات، مقصدها، نقشه، رسانه، عملیات و تنظیمات مرکزی.</p></div><div className="admin-console-head-actions"><span className="admin-demo-badge">ADMIN AUTHENTICATED</span><button className="admin-action" type="button" onClick={()=>void saveCentralSettings()} disabled={savingSettings}>{savingSettings?"در حال ذخیره…":"ذخیره تنظیمات مرکزی"}</button></div></div>
    <div className="admin-warning"><ShieldCheck size={18}/><span><b>مدیریت مرکزی:</b> تنظیمات عمومی اپ را در «عملیات و محتوا ← تنظیمات اپ» و کاتالوگ واقعی را در «داده‌های سرور» مدیریت کن. اطلاعات حساس، کلیدهای خصوصی و رمزها نباید در تنظیمات عمومی ذخیره شوند.</span></div>
    <div className="admin-navigation"><div className="admin-tabs" role="tablist" aria-label="بخش‌های پنل مدیریت">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={section === id} className={section === id ? "active" : ""} onClick={() => navigateSection(id)}>{label}</button>)}</div>{section !== "overview" && <div className="admin-editor-back"><span>مدیریت کجاچی / {tabs.find(([id])=>id===section)?.[1] || section}</span><button className="admin-secondary" type="button" onClick={() => navigateSection("overview")}>بازگشت به نمای کلی</button></div>}</div>
    {SETTINGS_GROUPS[section] && <div className="admin-section-history" aria-label="تاریخچه و ذخیره تنظیمات این بخش">
      <div className="admin-history-status"><b>مدیریت نسخه‌های این بخش</b><small>تا ۵ نسخه قبلی نگهداری می‌شود · {historyFor(section).past.length} نسخه قبل · {historyFor(section).future.length} نسخه بعد</small></div>
      <div className="admin-history-actions">
        <button className="admin-secondary" type="button" onClick={() => restoreSectionSnapshot(section,"undo")} disabled={!historyFor(section).past.length}>↶ بازگشت به قبل</button>
        <button className="admin-secondary" type="button" onClick={() => restoreSectionSnapshot(section,"redo")} disabled={!historyFor(section).future.length}>بازگشت به بعد ↷</button>
        <button className="admin-action" type="button" onClick={() => void saveCurrentSection()} disabled={savingSettings}>{savingSettings ? "در حال ذخیره…" : "ذخیره همین بخش"}</button>
      </div>
    </div>}
    {section === "overview" && <div className="admin-overview"><div className="admin-overview-card"><b>هویت برند</b><strong>{settings.brandName}</strong><small>نام و لوگوی سربرگ</small></div><div className="admin-overview-card"><b>رنگ اصلی</b><strong className="color-preview"><i style={{ background: settings.primaryColor }}/>{settings.primaryColor}</strong><small>رنگ دکمه‌ها و اجزای اصلی</small></div><div className="admin-overview-card"><b>کالاهای قابل مدیریت</b><strong>{catalog.length} کالا</strong><small>فهرست محلی فروشگاه</small></div><div className="admin-overview-card"><b>مقصدهای گردشگری</b><strong>{destinationCatalog.length} مقصد</strong><small>فهرست محلی گردشگری</small></div><div className="admin-overview-card"><b>محتوای خانه</b><strong>{settings.heroButton}</strong><small>عنوان و پیام صفحه نخست</small></div><div className="admin-overview-card"><b>تنظیمات</b><strong>پایگاه داده مرکزی</strong><small>تنظیمات قابل انتشار برای همه کاربران</small></div><button className="admin-action" onClick={() => navigateSection("visual")}>ویرایش بصری صفحات سایت</button><button className="admin-action" onClick={() => navigateSection("brand")}>ویرایش هویت برند</button><button className="admin-action" onClick={() => navigateSection("appearance")}>تغییر رنگ و ظاهر</button><button className="admin-action" onClick={() => navigateSection("home")}>ویرایش صفحه اصلی</button><button className="admin-action" onClick={() => navigateSection("ideas")}>مدیریت بانک ایده‌ها</button><button className="admin-action" onClick={() => navigateSection("sellers")}>مدیریت فروشندگان</button><button className="admin-action" onClick={() => navigateSection("server")}>مدیریت محصولات و مقصدها</button><button className="admin-action" onClick={() => navigateSection("map")}>مدیریت نقشه و گزارش‌ها</button><button className="admin-action" onClick={() => navigateSection("operations")}>عملیات و محتوا</button><button className="admin-action" onClick={() => navigateSection("seo")}>تنظیمات سئو</button><button className="admin-action" onClick={() => navigateSection("backup")}>پشتیبان‌گیری</button></div>}

    {section === "visual" && <div className="admin-visual-editor">
      <div className="admin-settings-intro"><h3>ویرایشگر زنده و بصری کجاچی</h3><p>صفحه را انتخاب کن، سپس روی متن، تصویر یا بخشی از پیش‌نمایش کلیک کن. تغییرات را همین‌جا ببین و در پایان از «ذخیره تنظیمات مرکزی» منتشر کن.</p></div>
      <div className="admin-visual-seo-panel"><b>سئوی اختصاصی این صفحه</b><label>عنوان صفحه<input value={getPageSeo().title} maxLength={70} onChange={e=>updatePageSeo({title:e.target.value})} placeholder="عنوان مناسب برای گوگل"/></label><label>توضیحات متا<textarea rows={2} maxLength={180} value={getPageSeo().description} onChange={e=>updatePageSeo({description:e.target.value})} placeholder="توضیح کوتاه و دقیق صفحه برای نتایج جست‌وجو"/></label><label>تصویر اشتراک‌گذاری (Open Graph)<input value={getPageSeo().imageUrl||""} onChange={e=>updatePageSeo({imageUrl:e.target.value})} placeholder="https://…"/></label><small>{getPageSeo().title.length}/۷۰ · {getPageSeo().description.length}/۱۸۰ نویسه</small></div>
      <div className="admin-visual-preflight"><div><b>کنترل کیفیت پیش از انتشار</b><span>{visualQualityIssues.filter(issue=>issue.level==="error").length} خطا · {visualQualityIssues.filter(issue=>issue.level==="warning").length} هشدار</span></div>{visualQualityIssues.length===0?<small>موردی برای اصلاح پیدا نشد؛ صفحه آماده انتشار است.</small>:<ul>{visualQualityIssues.map((issue,index)=><li key={index} className={issue.level}>{issue.message}</li>)}</ul>}</div>
      <div className="admin-visual-publish-toolbar"><span>آخرین انتشار: {settings.visualPagePublishedAt?.[visualPage]?new Date(settings.visualPagePublishedAt[visualPage]).toLocaleString("fa-IR"):"هنوز ثبت نشده"}</span><button type="button" className="admin-secondary" onClick={saveVisualPageDraft}>ذخیره پیش‌نویس</button><button type="button" className="admin-secondary" onClick={loadVisualPageDraft}>بازیابی پیش‌نویس</button><button type="button" className="admin-action" disabled={savingSettings||visualQualityIssues.some(issue=>issue.level==="error")} onClick={publishVisualPage}>{savingSettings?"در حال انتشار…":"انتشار همین صفحه"}</button></div>
      <div className="admin-visual-templates"><div><b>قالب‌های آماده صفحه ({settings.visualPageTemplates?.length||0})</b><button type="button" className="admin-secondary" onClick={saveVisualPageTemplate}>ذخیره صفحه به‌عنوان قالب</button></div>{!(settings.visualPageTemplates||[]).length?<small>از صفحه‌های تنظیم‌شده قالب بساز تا برای صفحه‌های دیگر هم استفاده کنی.</small>:(settings.visualPageTemplates||[]).map(template=><article key={template.id}><span>{template.name}</span><small>ساخته‌شده از: {visualPageOptions.find(([id])=>id===template.sourcePage)?.[1]||template.sourcePage}</small><div><button type="button" className="admin-secondary" onClick={()=>applyVisualPageTemplate(template)}>اعمال به این صفحه (پیش‌نویس)</button><button type="button" className="admin-secondary danger" onClick={()=>removeVisualPageTemplate(template.id)}>حذف قالب</button></div></article>)}</div>
      <div className="admin-visual-revisions"><b>تاریخچه نسخه‌های منتشرشده ({settings.visualPageRevisions?.[visualPage]?.length||0})</b>{!(settings.visualPageRevisions?.[visualPage]||[]).length?<small>پس از اولین انتشار، نسخه‌های قابل بازگردانی این صفحه در اینجا ثبت می‌شوند.</small>:(settings.visualPageRevisions?.[visualPage]||[]).slice().reverse().map(revision=><article key={revision.id}><span>{new Date(revision.publishedAt).toLocaleString("fa-IR")}</span><small>{revision.restoredFrom?"نسخه بازیابی‌شده":revision.id.slice(-6)}</small><div><button type="button" className="admin-secondary" onClick={()=>restoreVisualRevision(revision,false)}>بازیابی به پیش‌نویس</button><button type="button" className="admin-secondary danger" onClick={()=>restoreVisualRevision(revision,true)}>بازگردانی و انتشار</button></div></article>)}</div>
      <div className="admin-visual-page-tabs">{visualPageOptions.map(([id,label])=><button type="button" key={id} className={visualPage===id?"active":""} onClick={()=>{setVisualPage(id);setVisualSelection(null);setVisualFrameReady(false);}}>{label}</button>)}</div>
      {visualPage==="content"&&<label className="admin-field admin-visual-content-picker"><span>صفحه محتوایی برای ویرایش</span><select value={visualContentSlug} onChange={e=>{setVisualContentSlug(e.target.value);setVisualSelection(null);setVisualFrameReady(false);}}>{contentPages.map(page=><option key={page.slug} value={page.slug}>{page.title}</option>)}</select></label>}
      <section className="admin-visual-brand-kit"><div className="admin-visual-brand-kit-head"><div><b>کتابخانه هویت بصری</b><small>پالت‌های اختصاصی و فونت‌های بارگذاری‌شده در تنظیمات مرکزی نگهداری می‌شوند.</small></div><button type="button" className="admin-action" onClick={()=>void saveCurrentSection()} disabled={savingSettings}>{savingSettings?"در حال ذخیره…":"ذخیره کتابخانه"}</button></div><div className="admin-visual-brand-kit-columns"><div className="admin-visual-palette-manager"><b>پالت‌های رنگ برند</b><div className="admin-visual-palette-create"><input value={paletteName} onChange={e=>setPaletteName(e.target.value)} placeholder="نام پالت؛ مثلاً جنگل و کویر" maxLength={50}/><button type="button" className="admin-secondary" onClick={saveBrandPalette}>ساخت پالت از رنگ‌های برند</button></div>{!(settings.visualBrandPalettes||[]).length?<small>هنوز پالتی ذخیره نشده است. رنگ‌های اصلی برند را در بخش هویت برند تنظیم و سپس اینجا ثبت کن.</small>:(settings.visualBrandPalettes||[]).map(palette=><article key={palette.id}><div><strong>{palette.name}</strong><button type="button" className="admin-secondary danger" onClick={()=>onChange({...settings,visualBrandPalettes:(settings.visualBrandPalettes||[]).filter(item=>item.id!==palette.id)})}>حذف</button></div><div className="admin-visual-palette-swatches">{palette.colors.map((color,index)=><span key={index}><i style={{background:color}} title={color}/><code>{color}</code><button type="button" onClick={()=>visualSelection&&updateVisualElement({color})} disabled={!visualSelection}>متن</button><button type="button" onClick={()=>visualSelection&&updateVisualElement({backgroundColor:color})} disabled={!visualSelection}>زمینه</button></span>)}</div></article>)}</div><div className="admin-visual-font-manager"><b>فونت‌های اختصاصی</b><label>نام فونت<input value={fontFamilyName} onChange={e=>setFontFamilyName(e.target.value)} placeholder="مثلاً Kojachee Sans" maxLength={48}/></label><label>بارگذاری فایل فونت (حداکثر ۹۰۰ کیلوبایت)<input type="file" accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf" disabled={fontUploadBusy} onChange={e=>{const file=e.target.files?.[0];void uploadVisualFont(file);e.currentTarget.value="";}}/></label><small>فرمت WOFF2 پیشنهاد می‌شود. فایل‌ها در تنظیمات مرکزی ذخیره می‌شوند و برای نمایش عمومی همراه CSS بارگذاری خواهند شد.</small>{(settings.visualCustomFonts||[]).map(font=><article key={font.id}><span>{font.family} · {font.format.toUpperCase()}</span><button type="button" className="admin-secondary danger" onClick={()=>onChange({...settings,visualCustomFonts:(settings.visualCustomFonts||[]).filter(item=>item.id!==font.id)})}>حذف فونت</button></article>)}</div></div></section>
      <div className="admin-visual-editor-grid">
        <div className={"admin-visual-preview device-"+previewDevice}><div className="admin-visual-preview-head"><b>پیش‌نمایش واقعی صفحه</b><div className="admin-visual-device-controls"><button type="button" className={previewDevice==="desktop"?"active":""} onClick={()=>setPreviewDevice("desktop")}>رایانه</button><button type="button" className={previewDevice==="tablet"?"active":""} onClick={()=>setPreviewDevice("tablet")}>تبلت</button><button type="button" className={previewDevice==="mobile"?"active":""} onClick={()=>setPreviewDevice("mobile")}>موبایل</button></div><button type="button" className={visualInteractionMode?"admin-action":"admin-secondary"} aria-pressed={visualInteractionMode} onClick={toggleVisualInteractionMode}>{visualInteractionMode?"پایان تعامل · انتخاب جزء":"حالت تعامل با سایت"}</button><span>{visualInteractionMode?"روی سایت کلیک کن تا مودال‌ها و منوها باز شوند.":visualFrameReady?"روی هر جزء کلیک کن تا همان جزء انتخاب شود.":"در حال بارگذاری صفحه…"}</span></div><div className="admin-visual-preview-stage"><iframe key={visualPage+"-"+visualContentSlug+"-"+previewReloadKey} ref={visualFrame} title={"پیش‌نمایش صفحه "+visualPage} src={visualPreviewUrl} onLoad={onVisualFrameLoad}/></div></div>
        <aside className="admin-visual-properties">
          <h4>تنظیمات بخش انتخاب‌شده</h4><small>محدوده ویرایش: {previewDevice==="desktop"?"دسکتاپ":previewDevice==="tablet"?"تبلت":"موبایل"} · تغییرات این دستگاه مستقل ذخیره می‌شوند.</small>
          {!visualSelection ? <p>برای شروع، روی هر متن، تصویر، کارت یا بخش داخل پیش‌نمایش کلیک کن.</p> : <>
            <small>عنصر انتخاب‌شده: {visualSelection.tag}</small>
            <label className="admin-field"><span>متن مستقیم عنصر</span><textarea rows={3} value={visualSelection.text} onChange={e=>updateVisualElement({text:e.target.value})}/>{visualFieldActions("text",visualSelection.text,value=>updateVisualElement({text:value}))}</label>
            <label className="admin-field"><span>رنگ نوشته</span><div className="admin-color-input-row"><input type="color" value={/^#[0-9a-f]{6}$/i.test(visualSelection.color)?visualSelection.color:"#293b31"} onChange={e=>updateVisualElement({color:e.target.value})}/><input value={visualSelection.color} onChange={e=>updateVisualElement({color:e.target.value})}/></div>{visualFieldActions("color",visualSelection.color,value=>updateVisualElement({color:value}))}</label>
            <label className="admin-field"><span>رنگ پس‌زمینه</span><div className="admin-color-input-row"><input type="color" value={/^#[0-9a-f]{6}$/i.test(visualSelection.backgroundColor)?visualSelection.backgroundColor:"#fffaf1"} onChange={e=>updateVisualElement({backgroundColor:e.target.value})}/><input value={visualSelection.backgroundColor} onChange={e=>updateVisualElement({backgroundColor:e.target.value})}/></div>{visualFieldActions("backgroundColor",visualSelection.backgroundColor,value=>updateVisualElement({backgroundColor:value}))}</label>
            <details className="admin-color-library"><summary>طیف کامل رنگ نوشته · ۱۱۶۴ انتخاب</summary><div>{colorSwatches.map((color,index)=><button type="button" key={index} title={color} style={{background:color}} onClick={()=>updateVisualElement({color})}/>)}</div></details>
            <details className="admin-color-library"><summary>طیف کامل پس‌زمینه و سطح</summary><div>{colorSwatches.map((color,index)=><button type="button" key={index} title={color} style={{background:color}} onClick={()=>updateVisualElement({backgroundColor:color})}/>)}</div></details>
            <details className="admin-visual-style-group" open><summary>فونت و تایپوگرافی</summary>
              <label className="admin-field"><span>نوع فونت</span><select value={visualSelection.fontFamily} onChange={e=>updateVisualElement({fontFamily:e.target.value})}><option value="Vazirmatn">Vazirmatn · فارسی مدرن</option><option value="Estedad">Estedad · فارسی خوانا</option><option value="Noto Sans Arabic">Noto Sans Arabic · عربی/فارسی</option><option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic · رسمی</option><option value="Lalezar">Lalezar · نمایشی</option><option value="Markazi Text">Markazi Text · ادبی</option><option value="Tahoma">Tahoma · سیستمی</option><option value="Arial">Arial · ساده</option><option value="Georgia">Georgia · کلاسیک</option>{(settings.visualCustomFonts||[]).map(font=><option key={font.id} value={font.family}>{font.family} · فونت اختصاصی</option>)}</select>{visualFieldActions("fontFamily",visualSelection.fontFamily,value=>updateVisualElement({fontFamily:value}))}</label>
              <div className="admin-visual-control-grid"><label className="admin-field"><span>اندازه نوشته (px)</span><input type="number" min="8" max="120" value={Number.parseFloat(visualSelection.fontSize)||16} onChange={e=>updateVisualElement({fontSize:Math.min(120,Math.max(8,Number(e.target.value)||16))+"px"})}/>{visualFieldActions("fontSize",visualSelection.fontSize,value=>updateVisualElement({fontSize:value}))}</label><label className="admin-field"><span>ضخامت فونت</span><select value={visualSelection.fontWeight} onChange={e=>updateVisualElement({fontWeight:e.target.value})}>{[300,400,500,600,700,800,900].map(weight=><option key={weight} value={String(weight)}>{weight}</option>)}</select>{visualFieldActions("fontWeight",visualSelection.fontWeight,value=>updateVisualElement({fontWeight:value}))}</label><label className="admin-field"><span>فاصله خطوط</span><select value={visualSelection.lineHeight} onChange={e=>updateVisualElement({lineHeight:e.target.value})}>{["1","1.2","1.4","1.6","1.8","2","2.2","2.4","normal"].map(value=><option key={value} value={value}>{value}</option>)}</select>{visualFieldActions("lineHeight",visualSelection.lineHeight,value=>updateVisualElement({lineHeight:value}))}</label><label className="admin-field"><span>فاصله حروف (px)</span><input type="number" min="-2" max="10" step="0.25" value={Number.parseFloat(visualSelection.letterSpacing)||0} onChange={e=>updateVisualElement({letterSpacing:Number(e.target.value)+"px"})}/>{visualFieldActions("letterSpacing",visualSelection.letterSpacing,value=>updateVisualElement({letterSpacing:value}))}</label></div>
              <label className="admin-field"><span>تراز نوشته</span><select value={visualSelection.textAlign} onChange={e=>updateVisualElement({textAlign:e.target.value})}><option value="right">راست</option><option value="center">وسط</option><option value="left">چپ</option><option value="justify">دوطرفه</option></select>{visualFieldActions("textAlign",visualSelection.textAlign,value=>updateVisualElement({textAlign:value}))}</label>
              <label className="admin-field"><span>حالت نوشته</span><select value={visualSelection.textDecoration} onChange={e=>updateVisualElement({textDecoration:e.target.value})}><option value="none">عادی</option><option value="underline">زیرخط‌دار</option><option value="line-through">خط‌خورده</option><option value="overline">خط بالای نوشته</option></select>{visualFieldActions("textDecoration",visualSelection.textDecoration,value=>updateVisualElement({textDecoration:value}))}</label>
            </details>
            <details className="admin-visual-style-group"><summary>اندازه، فاصله و کادر</summary><div className="admin-visual-control-grid">
              <label className="admin-field"><span>عرض</span><input value={visualSelection.width} onChange={e=>updateVisualElement({width:e.target.value})} placeholder="auto یا 100%"/>{visualFieldActions("width",visualSelection.width,value=>updateVisualElement({width:value}))}</label><label className="admin-field"><span>ارتفاع</span><input value={visualSelection.height} onChange={e=>updateVisualElement({height:e.target.value})} placeholder="auto یا 240px"/>{visualFieldActions("height",visualSelection.height,value=>updateVisualElement({height:value}))}</label>
              <label className="admin-field"><span>حداقل عرض</span><input value={visualSelection.minWidth} onChange={e=>updateVisualElement({minWidth:e.target.value})} placeholder="مثلاً 120px"/>{visualFieldActions("minWidth",visualSelection.minWidth,value=>updateVisualElement({minWidth:value}))}</label><label className="admin-field"><span>حداکثر عرض</span><input value={visualSelection.maxWidth} onChange={e=>updateVisualElement({maxWidth:e.target.value})} placeholder="مثلاً 480px"/>{visualFieldActions("maxWidth",visualSelection.maxWidth,value=>updateVisualElement({maxWidth:value}))}</label>
              <label className="admin-field"><span>حداقل ارتفاع</span><input value={visualSelection.minHeight} onChange={e=>updateVisualElement({minHeight:e.target.value})} placeholder="مثلاً 120px"/>{visualFieldActions("minHeight",visualSelection.minHeight,value=>updateVisualElement({minHeight:value}))}</label><label className="admin-field"><span>حداکثر ارتفاع</span><input value={visualSelection.maxHeight} onChange={e=>updateVisualElement({maxHeight:e.target.value})} placeholder="مثلاً 360px"/>{visualFieldActions("maxHeight",visualSelection.maxHeight,value=>updateVisualElement({maxHeight:value}))}</label>
              {visualSelection.tag==="img"&&<label className="admin-field"><span>حالت برش تصویر</span><select value={visualSelection.objectFit} onChange={e=>updateVisualElement({objectFit:e.target.value})}><option value="cover">پرکردن کادر (Cover)</option><option value="contain">نمایش کامل تصویر (Contain)</option><option value="fill">کشیده‌شدن تصویر (Fill)</option><option value="none">بدون تغییر اندازه</option></select>{visualFieldActions("objectFit",visualSelection.objectFit,value=>updateVisualElement({objectFit:value}))}</label>}
              <label className="admin-field"><span>گوشه‌های گرد (px)</span><input type="number" min="0" max="100" value={Number.parseFloat(visualSelection.borderRadius)||0} onChange={e=>updateVisualElement({borderRadius:Math.min(100,Math.max(0,Number(e.target.value)||0))+"px"})}/>{visualFieldActions("borderRadius",visualSelection.borderRadius,value=>updateVisualElement({borderRadius:value}))}</label>
              <label className="admin-field"><span>فاصله داخلی (Padding)</span><input value={visualSelection.padding} onChange={e=>updateVisualElement({padding:e.target.value})} placeholder="12px 16px"/>{visualFieldActions("padding",visualSelection.padding,value=>updateVisualElement({padding:value}))}</label><label className="admin-field"><span>فاصله خارجی (Margin)</span><input value={visualSelection.margin} onChange={e=>updateVisualElement({margin:e.target.value})} placeholder="8px 0"/>{visualFieldActions("margin",visualSelection.margin,value=>updateVisualElement({margin:value}))}</label>
              <label className="admin-field"><span>ضخامت کادر (px)</span><input type="number" min="0" max="12" value={Number.parseFloat(visualSelection.borderWidth)||0} onChange={e=>updateVisualElement({borderWidth:Math.min(12,Math.max(0,Number(e.target.value)||0))+"px",borderStyle:Number(e.target.value)>0?"solid":"none"} as VisualElementOverride)}/>{visualFieldActions("borderWidth",visualSelection.borderWidth,value=>updateVisualElement({borderWidth:value,borderStyle:Number.parseFloat(value)>0?"solid":"none"}))}</label><label className="admin-field"><span>رنگ کادر</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(visualSelection.borderColor)?visualSelection.borderColor:"#d8dfd3"} onChange={e=>updateVisualElement({borderColor:e.target.value})}/>{visualFieldActions("borderColor",visualSelection.borderColor,value=>updateVisualElement({borderColor:value}))}</label>
            </div><details className="admin-color-library"><summary>طیف رنگ کادر و حاشیه</summary><div>{colorSwatches.map((color,index)=><button type="button" key={index} title={color} style={{background:color}} onClick={()=>updateVisualElement({borderColor:color,borderStyle:"solid",borderWidth:visualSelection.borderWidth==="0px"?"1px":visualSelection.borderWidth})}/>)}</div></details><label className="admin-field"><span>میزان شفافیت</span><input type="range" min="0.1" max="1" step="0.05" value={Number(visualSelection.opacity)||1} onChange={e=>updateVisualElement({opacity:e.target.value})}/>{visualFieldActions("opacity",visualSelection.opacity,value=>updateVisualElement({opacity:value}))}</label><label className="admin-field"><span>سایه</span><select value={visualSelection.boxShadow} onChange={e=>updateVisualElement({boxShadow:e.target.value})}><option value="none">بدون سایه</option><option value="0 4px 14px rgba(30,55,40,.10)">سایه ظریف</option><option value="0 12px 30px rgba(30,55,40,.14)">سایه کارت</option><option value="0 20px 50px rgba(30,55,40,.20)">سایه عمیق</option><option value="0 0 24px rgba(199,168,108,.30)">درخشش طلایی</option></select>{visualFieldActions("boxShadow",visualSelection.boxShadow,value=>updateVisualElement({boxShadow:value}))}</label></details>
            <label className="admin-field"><span>تصویر یا نشانی تصویر جایگزین</span><input value={visualSelection.imageUrl} onChange={e=>updateVisualElement({imageUrl:e.target.value})} placeholder="https://..."/>{visualFieldActions("imageUrl",visualSelection.imageUrl,value=>updateVisualElement({imageUrl:value}))}</label>
            {visualSelection.tag==="a"&&<label className="admin-field"><span>نشانی مقصد پیوند</span><input value={visualSelection.linkUrl||""} onChange={e=>updateVisualElement({linkUrl:e.target.value})} placeholder="https://… یا /store یا #section"/>{visualFieldActions("linkUrl",visualSelection.linkUrl||"",value=>updateVisualElement({linkUrl:value}))}</label>}
            <button type="button" className="admin-secondary" onClick={uploadVisualImage}>بارگذاری تصویر از دستگاه</button>
            <label className="admin-field"><span>جایگاه کانونی تصویر</span><select value={visualSelection.imagePosition||"center"} onChange={e=>updateVisualElement({imagePosition:e.target.value})}><option value="center">مرکز</option><option value="top">بالا</option><option value="bottom">پایین</option><option value="left">چپ</option><option value="right">راست</option><option value="top left">بالا-چپ</option><option value="top right">بالا-راست</option><option value="bottom left">پایین-چپ</option><option value="bottom right">پایین-راست</option></select>{visualFieldActions("imagePosition",visualSelection.imagePosition||"center",value=>updateVisualElement({imagePosition:value}))}</label>
            <div className="admin-visual-selection-actions"><button type="button" className="admin-secondary" disabled={!visualSelection.text} onClick={()=>updateVisualElement({text:""})}>پاک‌کردن فقط همین متن</button><button type="button" className="admin-secondary danger" onClick={()=>updateVisualElement({hidden:true})}>پنهان‌کردن این جزء</button></div>
          </>}
          {visualSelection && getPageOverrides().elements[visualSelection.selector]?.hidden && <button type="button" className="admin-secondary" onClick={()=>updateVisualElement({hidden:false})}>نمایش مجدد این بخش</button>}
          <div className="admin-visual-add-block"><b>افزودن جزء جدید به صفحه</b><small>متن، دکمه، کارت، کاور، نشان، خط جداکننده یا تصویر را در محل انتخاب‌شده بساز.</small>
            <label>نوع جزء<select value={newBlockType} onChange={e=>setNewBlockType(e.target.value as VisualContentBlock["type"])}><option value="text">متن ساده</option><option value="image">تصویر</option><option value="button">دکمه پیونددار</option><option value="card">کارت معرفی</option><option value="cover">کاور تصویری</option><option value="badge">برچسب / نشان</option><option value="divider">خط جداکننده</option></select></label>
            <input value={newBlockTitle} onChange={e=>setNewBlockTitle(e.target.value)} placeholder="عنوان جزء (اختیاری)"/><textarea rows={2} value={newBlockText} onChange={e=>setNewBlockText(e.target.value)} placeholder="متن یا توضیح جزء…"/>
            {(newBlockType==="image"||newBlockType==="card"||newBlockType==="cover")&&<input value={newBlockImageUrl} onChange={e=>setNewBlockImageUrl(e.target.value)} placeholder="نشانی تصویر یا کاور (https://…)"/>}
            {newBlockType==="button"&&<input value={newBlockHref} onChange={e=>setNewBlockHref(e.target.value)} placeholder="پیوند دکمه: /tourism یا https://…"/>}
            <button type="button" className="admin-action" disabled={!visualSelection||(newBlockType!=="divider"&&!newBlockText.trim()&&!newBlockTitle.trim())||((newBlockType==="image"||newBlockType==="cover")&&!newBlockImageUrl.trim())} onClick={addVisualBlock}>افزودن جزء به محل انتخاب‌شده</button></div>
          <div className="admin-visual-presets"><b>کتابخانه الگوهای محتوایی ({settings.visualBlockPresets?.length||0})</b>{!(settings.visualBlockPresets||[]).length?<small>با ذخیره الگو از روی بلوک‌ها، این کتابخانه ساخته می‌شود.</small>:(settings.visualBlockPresets||[]).map(preset=><div key={preset.id}><span>{preset.name}</span><div className="admin-visual-preset-actions"><button type="button" className="admin-secondary" disabled={!visualSelection} onClick={()=>insertVisualBlockPreset(preset)}>افزودن به محل انتخاب‌شده</button><button type="button" className="admin-secondary danger" onClick={()=>removeVisualBlockPreset(preset.id)}>حذف الگو</button></div></div>)}</div>
          <div className="admin-visual-media-library"><div><b>کتابخانه رسانه ({visualMediaItems.length})</b><button type="button" className="admin-secondary" disabled={!visualSelection} onClick={uploadVisualImage}>بارگذاری تصویر و استفاده در بخش انتخاب‌شده</button><input value={mediaSearch} onChange={e=>setMediaSearch(e.target.value)} placeholder="جست‌وجوی تصویر و منبع…"/></div>{visualMediaItems.length===0?<small>تصویری برای نمایش پیدا نشد. تصاویر صفحات و الگوهای ذخیره‌شده به‌صورت خودکار اینجا فهرست می‌شوند.</small>:<div className="admin-visual-media-grid">{visualMediaItems.map(item=><article key={item.url}><img src={isSafeVisualImage(item.url)?item.url:""} alt={item.label}/><small>{item.label}</small><button type="button" className="admin-secondary" disabled={!visualSelection} onClick={()=>updateVisualElement({imageUrl:item.url})}>استفاده در بخش انتخاب‌شده</button></article>)}</div>}</div>
          <div className="admin-visual-block-list"><b>محتوای اضافه‌شده در این صفحه ({getPageOverrides().blocks.length})</b>
            {getPageOverrides().blocks.length===0 ? <small>هنوز محتوای سفارشی اضافه نشده است.</small> : getPageOverrides().blocks.map(block=><article key={block.id}>
              <label>نوع محتوا<select value={block.type||"text"} onChange={e=>updateVisualBlock(block.id,{type:e.target.value as VisualContentBlock["type"]})}><option value="text">متن ساده</option><option value="image">تصویر</option><option value="button">دکمه پیونددار</option><option value="card">کارت معرفی</option><option value="cover">کاور تصویری</option><option value="badge">برچسب / نشان</option><option value="divider">خط جداکننده</option></select></label>
              <input aria-label="عنوان بلوک" value={block.title||""} placeholder="عنوان" onChange={e=>updateVisualBlock(block.id,{title:e.target.value})}/>
              <textarea rows={3} aria-label="ویرایش متن بلوک" value={block.text} onChange={e=>updateVisualBlock(block.id,{text:e.target.value})}/>
              {(block.type==="card"||block.type==="text")&&<textarea rows={2} aria-label="توضیحات بلوک" value={block.description||""} placeholder="توضیحات تکمیلی" onChange={e=>updateVisualBlock(block.id,{description:e.target.value})}/>}
              {(block.type==="image"||block.type==="card"||block.type==="cover")&&<><input aria-label="متن جایگزین تصویر" value={block.imageAlt||""} placeholder="متن جایگزین برای دسترس‌پذیری تصویر" onChange={e=>updateVisualBlock(block.id,{imageAlt:e.target.value})}/><input aria-label="نشانی تصویر بلوک" value={block.imageUrl||""} placeholder="نشانی تصویر (https://…)" onChange={e=>updateVisualBlock(block.id,{imageUrl:e.target.value})}/><button type="button" className="admin-secondary" onClick={()=>uploadVisualBlockImage(block.id)}>بارگذاری تصویر از دستگاه</button><label>جایگاه کانونی تصویر<select value={block.imagePosition||"center"} onChange={e=>updateVisualBlock(block.id,{imagePosition:e.target.value})}><option value="center">مرکز</option><option value="top">بالا</option><option value="bottom">پایین</option><option value="left">چپ</option><option value="right">راست</option><option value="top left">بالا-چپ</option><option value="top right">بالا-راست</option><option value="bottom left">پایین-چپ</option><option value="bottom right">پایین-راست</option></select></label></>}
              {block.type==="button"&&<><input aria-label="متن دکمه" value={block.buttonLabel||""} placeholder="متن دکمه" onChange={e=>updateVisualBlock(block.id,{buttonLabel:e.target.value})}/><input aria-label="پیوند دکمه" value={block.href||""} aria-invalid={Boolean(block.href)&&!isSafeVisualLink(block.href||"")} placeholder="/tourism یا https://…" onChange={e=>updateVisualBlock(block.id,{href:e.target.value})}/>{Boolean(block.href)&&!isSafeVisualLink(block.href||"")&&<small className="admin-field-error">پیوند باید با http://، https:// یا یک مسیر معتبر آغاز شود.</small>}</>}
              <div className="admin-visual-block-colors"><label>رنگ متن <input type="color" aria-label="رنگ متن بلوک" value={block.color||"#293b31"} onChange={e=>updateVisualBlock(block.id,{color:e.target.value})}/></label><label>رنگ پس‌زمینه <input type="color" aria-label="رنگ پس‌زمینه بلوک" value={block.backgroundColor||"#fffaf1"} onChange={e=>updateVisualBlock(block.id,{backgroundColor:e.target.value})}/></label></div>
              <div className="admin-visual-block-actions"><button type="button" className="admin-secondary" disabled={!visualSelection||visualSelection.selector===block.after||visualSelection.selector.includes(block.id)} onClick={()=>moveVisualBlockToSelection(block.id)}>انتقال به بخش انتخاب‌شده</button><button type="button" className="admin-secondary" onClick={()=>updateVisualBlock(block.id,{hidden:!block.hidden})}>{block.hidden?"نمایش محتوا":"پنهان‌کردن محتوا"}</button><button type="button" className="admin-secondary" aria-label="انتقال محتوا به بالا" disabled={getPageOverrides().blocks.findIndex(item=>item.id===block.id)===0||getPageOverrides().blocks[getPageOverrides().blocks.findIndex(item=>item.id===block.id)-1]?.after!==block.after} onClick={()=>moveVisualBlock(block.id,-1)}>↑ بالا</button><button type="button" className="admin-secondary" aria-label="انتقال محتوا به پایین" disabled={getPageOverrides().blocks.findIndex(item=>item.id===block.id)===getPageOverrides().blocks.length-1||getPageOverrides().blocks[getPageOverrides().blocks.findIndex(item=>item.id===block.id)+1]?.after!==block.after} onClick={()=>moveVisualBlock(block.id,1)}>↓ پایین</button><button type="button" className="admin-secondary" onClick={()=>saveVisualBlockPreset(block.id)}>ذخیره الگو</button><button type="button" className="admin-secondary" onClick={()=>duplicateVisualBlock(block.id)}>کپی محتوا</button><button type="button" className="admin-secondary danger" onClick={()=>removeVisualBlock(block.id)}>حذف این محتوا</button></div>
            </article>)}
          </div>
        </aside>
      </div>
      <p className="admin-save-note">این ویرایشگر تغییرات متن، رنگ، تصویر، پنهان‌سازی و افزودن بلوک متنی را در تنظیمات مرکزی نگهداری می‌کند. برای انتشار روی همه دستگاه‌ها، ذخیره تنظیمات مرکزی را بزن.</p>
    </div>}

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
    {section === "ideas" && <><Suspense fallback={<p className="admin-save-note">در حال بارگذاری بانک ایده‌ها…</p>}><AdminResearchBank initialTab="ideas"/></Suspense><Suspense fallback={<p className="admin-save-note">در حال بارگذاری یادداشت‌های ایده…</p>}><AdminDataBank mode="ideas" categories={[{id:"ideas",name:"یادداشت‌های ایده",createdAt:""}]} entries={settings.dataBankEntries || []} onChange={(dataBankCategories,dataBankEntries)=>onChange({...settings,dataBankCategories,dataBankEntries})}/></Suspense></>}
    {section === "sellers" && <><Suspense fallback={<p className="admin-save-note">در حال بارگذاری مدیریت فروشندگان…</p>}><AdminResearchBank initialTab="suppliers"/></Suspense><Suspense fallback={<p className="admin-save-note">در حال بارگذاری فروشگاه‌های عضو…</p>}><AdminDataBank mode="sellers" categories={[{id:"sellers",name:"فروشگاه‌های بازارگاه",createdAt:""}]} entries={settings.dataBankEntries || []} onChange={(dataBankCategories,dataBankEntries)=>onChange({...settings,dataBankCategories,dataBankEntries})}/></Suspense></>}
    {section === "data" && <Suspense fallback={<p className="admin-save-note">در حال بارگذاری سایر بانک‌های اطلاعات…</p>}><AdminDataBank mode="custom" categories={(settings.dataBankCategories || []).filter(category=>category.id!=="sellers"&&category.id!=="ideas")} entries={(settings.dataBankEntries || []).filter(entry=>entry.categoryId!=="sellers"&&entry.categoryId!=="ideas")} onChange={(dataBankCategories,dataBankEntries)=>onChange({...settings,dataBankCategories:[...(settings.dataBankCategories||[]).filter(category=>category.id==="sellers"||category.id==="ideas"),...dataBankCategories],dataBankEntries:[...(settings.dataBankEntries||[]).filter(entry=>entry.categoryId==="sellers"||entry.categoryId==="ideas"),...dataBankEntries]})}/></Suspense> }
    {section === "map" && <Suspense fallback={<p className="admin-save-note">در حال بارگذاری ابزار نقشه…</p>}><MapExplorer adminMode/></Suspense>}
    {section === "operations" && <Suspense fallback={<p className="admin-save-note">در حال بارگذاری عملیات و محتوا…</p>}><AdminOperations settings={settings} onSettingsChange={onChange}/></Suspense>}
    {section === "brand" && <div className="admin-form-grid">{field("نام برند", "brandName")}{field("شعار کوتاه زیر نام", "tagline")}{field("آدرس لوگو (URL)", "logoUrl", false, "می‌توانی لینک مستقیم تصویر را وارد کنی یا فایل لوگو را بارگذاری کنی.")}<div className="admin-field"><span>بارگذاری فایل لوگو</span><button className="admin-secondary" onClick={uploadLogo}>انتخاب تصویر لوگو</button><small>PNG، JPG، WebP یا SVG؛ حداکثر ۹۰۰ کیلوبایت. فایل در مرورگر ذخیره می‌شود.</small></div>{settings.logoUrl && <div className="admin-logo-preview"><img src={settings.logoUrl} alt="پیش‌نمایش لوگو"/><button className="admin-secondary" onClick={() => update("logoUrl", "")}>حذف لوگو و بازگشت به نشان متنی</button></div>}</div>}
    {section === "appearance" && <div className="admin-form-grid">{(["primaryColor","accentColor","pageBackground"] as const).map((key) => { const value = key === "pageBackground" ? (settings.luxuryBackground || settings.pageBackground) : settings[key]; const change = (next: string) => { if (key === "primaryColor") onChange({ ...settings, primaryColor: next, heroTone: next, buttonTone: next }); else if (key === "accentColor") onChange({ ...settings, accentColor: next, goldTone: next, borderTone: next }); else onChange({ ...settings, pageBackground: next, luxuryBackground: next }); }; return <label className="admin-field color-field" key={key}><span>{key === "primaryColor" ? "رنگ اصلی برند و دکمه‌ها" : key === "accentColor" ? "رنگ تأکیدی و طلایی" : "پس‌زمینه اصلی سایت"}</span><div><input type="color" value={value} onChange={e => change(e.target.value)}/><input value={value} onChange={e => change(e.target.value)} aria-label="کد رنگ HEX"/></div></label>; })}<div className="admin-admin-text-color-controls">{(["adminTextColor","adminMutedTextColor"] as const).map((key)=><label className="admin-field color-field" key={key}><span>{key==="adminTextColor"?"رنگ متن اصلی پنل مدیریت":"رنگ متن فرعی و توضیحات پنل"}</span><div><input type="color" value={settings[key] || (key==="adminTextColor"?"#202b23":"#526055")} onChange={e=>onChange({...settings,[key]:e.target.value})}/><input value={settings[key] || (key==="adminTextColor"?"#202b23":"#526055")} aria-label={key==="adminTextColor"?"کد رنگ متن اصلی پنل":"کد رنگ متن فرعی پنل"} onChange={e=>onChange({...settings,[key]:e.target.value})}/></div></label>)}</div><div className="admin-color-preview" style={{ background: settings.luxuryBackground || settings.pageBackground, borderColor: settings.primaryColor }}><b style={{ color: settings.primaryColor }}>پیش‌نمایش رنگ‌های انتخابی</b><span className="admin-color-preview-button" style={{ background: settings.primaryColor }}>دکمه اصلی</span><span style={{ color: settings.accentColor }}>رنگ تأکیدی</span></div></div>}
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
    {section === "design" && <div className="admin-visual-settings">
      <div className="admin-settings-intro"><h3>کنترل جزئیات طراحی و اجزای سایت</h3><p>رنگ‌های کلیدی پوسته، پنل‌ها، جست‌وجو، کادرها و تب‌های رنگی را تغییر بده. تغییرات پس از ذخیره مرکزی روی تمام صفحات اعمال می‌شود.</p></div>
      <div className="admin-visual-grid">
        {([
          ["luxuryBackground","پس‌زمینه اصلی و زمینه جنگلی"],["headerTone","رنگ سربرگ و نوار ناوبری"],["heroTone","رنگ بخش قهرمان صفحه"],["luxuryPanel","رنگ پنل‌های لوکس"],["cardTone","رنگ کارت‌ها"],["luxuryText","رنگ نوشته‌های روشن سایت"],["searchSurface","سطح کرمی جست‌وجو و ورودی‌ها"],["buttonTone","رنگ دکمه‌های اصلی"],["goldTone","طلایی نور و تأکید"],["borderTone","رنگ کادرها و خطوط"],
          ["forestTabTone","سبز جنگلی تب"],["turquoiseTabTone","فیروزه‌ای تب"],["cherryTabTone","گیلاسی تب"],["carbonTabTone","کربنی تب"],["jadeTabTone","یشمی تب"],["roseTabTone","رزگلد تب"],["goldTabTone","طلایی تب"]
        ] as const).map(([key,label]) => <label className="admin-field color-field admin-theme-color" key={key}><span>{label}</span><div><input type="color" value={settings[key] || "#123a2c"} onChange={e => onChange({ ...settings, [key]: e.target.value })}/><input value={settings[key] || ""} aria-label={"کد رنگ " + label} onChange={e => onChange({ ...settings, [key]: e.target.value })}/></div></label>)}
      </div>
      <div className="admin-design-tuners"><label><span>گردی گوشه‌ها</span><input type="range" min="0.7" max="1.4" step="0.05" value={settings.radiusScale ?? 1} onChange={e=>onChange({...settings,radiusScale:Number(e.target.value)})}/><b>{(settings.radiusScale ?? 1).toFixed(2)}×</b></label><label><span>شدت نور و درخشش</span><input type="range" min="0" max="1" step="0.05" value={settings.glowIntensity ?? 0.6} onChange={e=>onChange({...settings,glowIntensity:Number(e.target.value)})}/><b>{Math.round((settings.glowIntensity ?? 0.6)*100)}٪</b></label><label><input type="checkbox" checked={settings.backgroundTexture !== false} onChange={e=>onChange({...settings,backgroundTexture:e.target.checked})}/> بافت و نقش پس‌زمینه فعال باشد</label></div>
      <div className="admin-theme-preview" style={{background:settings.luxuryBackground || "#f4efe3",color:settings.luxuryText || "#293b31",borderColor:settings.borderTone || "#d8b56e"}}>
        <b>پیش‌نمایش زنده پوسته</b><div className="admin-theme-preview-panel" style={{background:settings.luxuryPanel || "#123a2c",borderColor:settings.borderTone || "#d8b56e"}}>پنل و کارت لوکس <span style={{color:settings.goldTone || "#d8b56e"}}>نور طلایی</span></div>
        <div className="admin-theme-preview-search" style={{background:settings.searchSurface || "#f4ead5",borderColor:settings.goldTone || "#d8b56e",color:"#17231c"}}>نمونه کادر جست‌وجو · نوشته تیره</div>
        <div className="admin-admin-text-preview" style={{background:settings.luxuryPanel || "#fffaf1",color:settings.adminTextColor || "#202b23",borderColor:settings.borderTone || "#b9a17c"}}><b>پیش‌نمایش متن پنل مدیریت</b><p style={{color:settings.adminMutedTextColor || "#526055"}}>این متن نمونه برای توضیحات، راهنماها و اطلاعات فرعی است.</p><span>عنوان، برچسب و نوشته‌های اصلی</span></div>
      <div className="admin-theme-preview-tabs">{[settings.forestTabTone,settings.turquoiseTabTone,settings.cherryTabTone,settings.carbonTabTone,settings.jadeTabTone,settings.roseTabTone,settings.goldTabTone].map((color,index)=><i key={index} style={{background:color || "#176747"}}/>)}</div>
      </div>
      <p className="admin-save-note">انتشار عمومی با دکمه «ذخیره تنظیمات مرکزی» بالای پنل انجام می‌شود.</p>
    </div>}
    {section === "motion" && <div className="admin-motion-settings">
      <div className="admin-settings-intro"><h3>مرکز کنترل موشن‌گرافی</h3><p>حرکت‌ها را برای جابه‌جایی صفحه‌ها، اسکرول، کارت‌ها، دکمه‌ها و پنجره‌ها جداگانه روشن یا خاموش کن.</p></div>
      <label className="admin-motion-master"><input type="checkbox" checked={settings.motionEnabled !== false} onChange={e => onChange({...settings,motionEnabled:e.target.checked})}/><span><b>فعال‌سازی کلی موشن‌گرافی</b><small>خاموش‌کردن این گزینه تمام انیمیشن‌های تعاملی را متوقف می‌کند.</small></span></label>
      <div className="admin-motion-grid">
        {([
          ["motionPage","انتقال بین صفحات","ورود نرم و محو شدن محتوای صفحه هنگام جابه‌جایی"],
          ["motionScroll","موشن هنگام اسکرول","نمایش تدریجی کارت‌ها و بخش‌ها هنگام رسیدن به محدوده دید"],
          ["motionHover","حرکت هاور و تعامل کارت‌ها","حرکت ظریف کارت‌ها، تصاویر و عناصر قابل اشاره"],
          ["motionButtons","بازخورد دکمه و تب","فشردگی لمسی، درخشش و تأکید تب انتخاب‌شده"],
          ["motionModals","باز و بسته‌شدن پنجره‌ها","ورود و خروج نرم مودال‌ها، منوها و پیام‌ها"]
        ] as const).map(([key,label,description])=><label className="admin-motion-option" key={key}><input type="checkbox" checked={settings[key] !== false} disabled={settings.motionEnabled === false} onChange={e => onChange({...settings,[key]:e.target.checked} as SiteSettings)}/><span><b>{label}</b><small>{description}</small></span></label>)}
      </div>
      <label className="admin-motion-speed"><span>سرعت کلی موشن</span><input type="range" min="0.5" max="1.6" step="0.1" value={settings.motionSpeed ?? 1} disabled={settings.motionEnabled === false} onChange={e => onChange({...settings,motionSpeed:Number(e.target.value)})}/><b>{(settings.motionSpeed ?? 1).toFixed(1)}×</b><small>۰٫۵× آرام‌تر · ۱× استاندارد · ۱٫۶× سریع‌تر</small></label>
      <label className="admin-field"><span>نشانی فایل تعاملی Rive برای نشان سربرگ (اختیاری)</span><input type="url" dir="ltr" inputMode="url" placeholder="https://…/kojachee-brand.riv" value={settings.riveHeroAnimationUrl || ""} onChange={e=>onChange({...settings,riveHeroAnimationUrl:e.target.value.trim()})}/><small>فایل باید از نشانی HTTPS/HTTP قابل‌دسترسی و با فرمت .riv باشد. در صورت خالی بودن، نشان ثابت فعلی حفظ می‌شود.</small></label>
      <div className="admin-motion-demo"><span>پیش‌نمایش حرکت</span><i/><b>KOJACHEE MOTION</b></div>
      <p className="admin-save-note">تنظیمات موشن با ذخیره مرکزی برای همه کاربران منتشر می‌شود. تنظیم «کاهش حرکت» در سیستم‌عامل کاربران همچنان اولویت دارد.</p>
    </div>}

    {section === "home" && <div className="admin-form-grid">{field("متن بالای عنوان", "heroEyebrow")}{field("عنوان اصلی صفحه نخست", "heroTitle", true, "برای رفتن به خط بعدی از Enter استفاده کن.")}{field("توضیح زیر عنوان", "heroDescription", true)}{field("متن دکمه اصلی", "heroButton")}{field("نوار اطلاع‌رسانی بالای صفحه نخست", "announcement", false, "خالی بگذاری نمایش داده نمی‌شود.")}{field("متن پایین سایت", "footerText", true)}</div>}
    {section === "seo" && <div className="admin-form-grid">{field("عنوان صفحه و تب مرورگر", "seoTitle")}{field("توضیحات متا", "seoDescription", true, "این مقدار فعلاً عنوان مرورگر را به‌روزرسانی می‌کند؛ متای ایندکس‌شده باید در نسخه سروری/استاتیک هم تنظیم شود.")}</div>}
    {section === "backup" && <div className="admin-backup"><h3>پشتیبان محلی تنظیمات و کاتالوگ اولیه</h3><p>این فایل فقط تنظیمات قابل‌نمایش و کاتالوگ اولیه داخل مرورگر را ذخیره می‌کند؛ شامل سفارش‌ها، مشتریان، انبار، دفتر مالی، بانک خصوصی تأمین‌کنندگان و ایده‌ها، رسانه‌ها، حساب‌ها یا داده‌های عملیاتی Supabase نیست.</p><p className="admin-save-note">این ابزار جایگزین پشتیبان کامل پایگاه داده و آزمون بازیابی عملیاتی نیست. تا زمان آماده‌شدن نسخه سروری، برای داده‌های اصلی به پشتیبان‌گیری مدیریت‌شده Supabase اتکا کن.</p><div><button className="admin-action" onClick={exportSettings}>خروجی گرفتن از تنظیمات</button><button className="admin-secondary" onClick={importSettings}>بازیابی تنظیمات از فایل</button><button className="admin-secondary danger" onClick={() => { onChange(defaultSettings); setNotice("تنظیمات به حالت اولیه برگشت."); }}>بازنشانی همه تنظیمات</button></div></div>}
    {notice && <p className="admin-inline-notice" role="status">{notice}</p>}
    <div className="admin-save-note">تغییرات فرم‌ها ابتدا پیش‌نمایش می‌شوند؛ برای انتشار تنظیمات ظاهری و محتوایی برای همه کاربران، «ذخیره تنظیمات مرکزی» را بزن.</div>
  </section>;
}
