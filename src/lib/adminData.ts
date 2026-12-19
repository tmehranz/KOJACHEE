import { supabase } from "./supabase";
import { mergeUserTripPlannerState, normalizeUserTripPlannerState, type UserTripPlannerState } from "./planner-sync";

export type HomeSectionKey = "hero" | "search" | "destinations" | "features" | "store" | "planner";
export type NavItemKey = "home" | "tourism" | "map" | "store" | "trips";

export type VisualDevice = "desktop" | "tablet" | "mobile";
export type VisualStylePatch = { color?: string; backgroundColor?: string; imagePosition?: string; objectFit?: string; fontFamily?: string; fontSize?: string; fontWeight?: string; lineHeight?: string; letterSpacing?: string; textAlign?: string; width?: string; height?: string; minWidth?: string; maxWidth?: string; minHeight?: string; maxHeight?: string; padding?: string; margin?: string; borderRadius?: string; borderWidth?: string; borderStyle?: string; borderColor?: string; opacity?: string; boxShadow?: string; textDecoration?: string; hidden?: boolean };
export type VisualElementOverride = VisualStylePatch & { text?: string; textNodeIndex?: number; imageUrl?: string; linkUrl?: string; responsive?: Partial<Record<VisualDevice, VisualStylePatch>> };
export type VisualBrandPalette = { id: string; name: string; colors: string[]; createdAt: string };
export type VisualCustomFont = { id: string; family: string; format: "woff2" | "woff" | "ttf" | "otf"; dataUrl: string; createdAt: string };
export type VisualContentBlock = { id: string; after: string; type?: "text" | "image" | "button" | "card" | "cover" | "badge" | "divider"; text: string; title?: string; description?: string; imageAlt?: string; buttonLabel?: string; href?: string; color?: string; backgroundColor?: string; imageUrl?: string; imagePosition?: string; hidden?: boolean; fontFamily?: string; fontSize?: string; fontWeight?: string; padding?: string; borderRadius?: string };
export type VisualBlockPreset = { id: string; name: string; block: Omit<VisualContentBlock, "id" | "after"> };
export type VisualPageOverrides = Record<string, { elements: Record<string, VisualElementOverride>; blocks: VisualContentBlock[] }>;
export type VisualPageRevision = { id: string; publishedAt: string; overrides: VisualPageOverrides[string]; restoredFrom?: string };
export type VisualPageTemplate = { id: string; name: string; sourcePage: string; createdAt: string; overrides: VisualPageOverrides[string] };
export type DataBankCategory = { id: string; name: string; createdAt: string };
export type DataBankEntry = { id: string; categoryId: string; title: string; organization?: string; phone?: string; email?: string; website?: string; city?: string; address?: string; notes?: string; tags?: string[]; status?: string; createdAt: string; updatedAt: string };

export type SiteSettings = {
  dataBankCategories?: DataBankCategory[];
  dataBankEntries?: DataBankEntry[];
  visualPageOverrides?: VisualPageOverrides;
  visualBrandPalettes?: VisualBrandPalette[];
  visualCustomFonts?: VisualCustomFont[];
  visualBlockPresets?: VisualBlockPreset[];
  visualPagePublishedAt?: Record<string, string>;
  visualPageRevisions?: Record<string, VisualPageRevision[]>;
  visualPageSeo?: Record<string, { title: string; description: string; imageUrl?: string }>;
  visualPageTemplates?: VisualPageTemplate[];
  customFooterLinks?: { id: string; label: string; url: string; enabled: boolean; target?: "same" | "new" }[];
  customNavLinks?: { id: string; label: string; url: string; enabled: boolean; target?: "same" | "new"; group?: string; parentId?: string }[];
  announcementEnabled?: boolean;
  announcementLink?: string;
  announcementLinkLabel?: string;
  announcementStartAt?: string;
  announcementEndAt?: string;
  customSocialLinks?: { id: string; platform: string; label: string; url: string; enabled: boolean }[];
  brandName: string; tagline: string; logoUrl: string; primaryColor: string; accentColor: string; pageBackground: string;
  heroEyebrow: string; heroTitle: string; heroDescription: string; heroButton: string;
  heroButtonTarget: "tourism" | "map" | "store" | "trips";
  navHomeLabel: string; navTourismLabel: string; navMapLabel: string; navStoreLabel: string; navTripsLabel: string;
  navOrder: NavItemKey[]; homeSectionOrder: HomeSectionKey[];
  footerText: string; announcement: string;
  seoTitle: string; seoDescription: string;
  enableTourism: boolean; enableMap: boolean; enableStore: boolean; enableTrips: boolean;
  showHomeHero: boolean; showHomeSearch: boolean; showHomeDestinations: boolean;
  showHomeFeatures: boolean; showHomeStore: boolean; showHomePlanner: boolean;
  maintenanceMode: boolean; maintenanceMessage: string;
  contactPhone: string; whatsapp: string; instagramUrl: string; supportEmail: string;
  shippingFeeToman: number | null;
  homeSearchPlaceholder: string; homeSearchButton: string;
  homeDestinationsEyebrow: string; homeDestinationsTitle: string; homeDestinationsButton: string; homeDestinationsButtonTarget: "tourism" | "map" | "store" | "trips";
  homeFeature1Title: string; homeFeature1Description: string; homeFeature2Title: string; homeFeature2Description: string; homeFeature3Title: string; homeFeature3Description: string;
  homeShopEyebrow: string; homeShopTitle: string; homeShopDescription: string; homeShopButton: string; homeShopButtonTarget: "tourism" | "map" | "store" | "trips";
  homePlannerEyebrow: string; homePlannerTitle: string; homePlannerDescription: string; homePlannerButton: string; homePlannerButtonTarget: "tourism" | "map" | "store" | "trips";
  tourismIntro: string; mapIntro: string; storeIntro: string; heroImageUrl: string; homeShopImageUrl: string;
  luxuryBackground?: string; luxuryPanel?: string; luxuryText?: string; searchSurface?: string; goldTone?: string; borderTone?: string;
  headerTone?: string; heroTone?: string; heroTextColor?: string; heroBackgroundImageUrl?: string; buttonTone?: string; cardTone?: string; radiusScale?: number; glowIntensity?: number; backgroundTexture?: boolean;
  forestTabTone?: string; turquoiseTabTone?: string; cherryTabTone?: string; carbonTabTone?: string; jadeTabTone?: string; roseTabTone?: string; goldTabTone?: string;
  motionEnabled?: boolean; motionPage?: boolean; motionScroll?: boolean; motionHover?: boolean; motionButtons?: boolean; motionModals?: boolean; motionSpeed?: number;
  riveHeroAnimationUrl?: string;
};


export function validatePublicSiteSettings(settings: SiteSettings): void {
  const required = [["نام برند", settings.brandName, 60], ["شعار برند", settings.tagline, 120], ["عنوان صفحه اصلی", settings.heroTitle, 180], ["توضیح صفحه اصلی", settings.heroDescription, 600], ["عنوان سئو", settings.seoTitle, 180], ["توضیحات سئو", settings.seoDescription, 320], ["متن پایین سایت", settings.footerText, 240], ["پیام نگهداری", settings.maintenanceMessage, 500]] as const;
  for (const [label, value, max] of required) { if (!value?.trim()) throw new Error(label + " نمی‌تواند خالی باشد."); if (value.length > max) throw new Error(label + " بیش از حد مجاز طولانی است."); }
  for (const [label, value] of [["رنگ اصلی", settings.primaryColor], ["رنگ مکمل", settings.accentColor], ["پس‌زمینه", settings.pageBackground], ["پس‌زمینه لوکس", settings.luxuryBackground], ["پنل", settings.luxuryPanel], ["متن", settings.luxuryText], ["جست‌وجو", settings.searchSurface], ["طلایی", settings.goldTone], ["کادر", settings.borderTone], ["سربرگ", settings.headerTone], ["قهرمان", settings.heroTone], ["دکمه", settings.buttonTone], ["کارت", settings.cardTone], ["تب سبز", settings.forestTabTone], ["تب فیروزه‌ای", settings.turquoiseTabTone], ["تب گیلاسی", settings.cherryTabTone], ["تب کربنی", settings.carbonTabTone], ["تب یشمی", settings.jadeTabTone], ["تب رزگلد", settings.roseTabTone], ["تب طلایی", settings.goldTabTone]] as const) if (value && !/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error(label + " باید کد رنگ شش‌رقمی معتبر باشد.");
  if(settings.visualBrandPalettes!==undefined){if(!Array.isArray(settings.visualBrandPalettes)||settings.visualBrandPalettes.length>30)throw new Error("حداکثر ۳۰ پالت رنگ قابل ذخیره است.");const ids=new Set<string>();for(const palette of settings.visualBrandPalettes){if(!palette.id?.trim()||ids.has(palette.id)||!palette.name?.trim()||palette.name.length>50||!Array.isArray(palette.colors)||palette.colors.length<2||palette.colors.length>12||palette.colors.some(color=>!/^#[0-9a-fA-F]{6}$/.test(color)))throw new Error("ساختار یکی از پالت‌های رنگ معتبر نیست.");ids.add(palette.id);}}
  if(settings.visualCustomFonts!==undefined){if(!Array.isArray(settings.visualCustomFonts)||settings.visualCustomFonts.length>8)throw new Error("حداکثر هشت فونت اختصاصی قابل ذخیره است.");const ids=new Set<string>();const families=new Set<string>();for(const font of settings.visualCustomFonts){const family=font.family?.trim();if(!font.id?.trim()||ids.has(font.id)||!family||family.length>48||/[\"'{};]/.test(family)||families.has(family.toLowerCase())||!(["woff2","woff","ttf","otf"] as string[]).includes(font.format)||font.dataUrl?.length>1300000||!/^data:(?:font\/[a-z0-9.+-]+|application\/(?:(?:x-)?font-[a-z0-9.+-]+|octet-stream));base64,[A-Za-z0-9+/=]+$/i.test(font.dataUrl||""))throw new Error("یکی از فونت‌های اختصاصی معتبر نیست یا از سقف حجم مجاز عبور کرده است.");ids.add(font.id);families.add(family.toLowerCase());}}
  if (settings.motionSpeed !== undefined && (!Number.isFinite(settings.motionSpeed) || settings.motionSpeed < 0.5 || settings.motionSpeed > 1.6)) throw new Error("سرعت موشن باید بین ۰٫۵ تا ۱٫۶ باشد.");
  if (settings.radiusScale !== undefined && (!Number.isFinite(settings.radiusScale) || settings.radiusScale < 0.7 || settings.radiusScale > 1.4)) throw new Error("مقیاس گوشه‌ها باید بین ۰٫۷ تا ۱٫۴ باشد.");
  if (settings.glowIntensity !== undefined && (!Number.isFinite(settings.glowIntensity) || settings.glowIntensity < 0 || settings.glowIntensity > 1)) throw new Error("شدت نور باید بین صفر تا یک باشد.");
  for (const [label, value] of [["لوگو", settings.logoUrl], ["تصویر اصلی", settings.heroImageUrl], ["تصویر فروشگاه", settings.homeShopImageUrl], ["اینستاگرام", settings.instagramUrl], ["انیمیشن Rive", settings.riveHeroAnimationUrl]] as const) { if (!value) continue; if (label === "لوگو" && value.startsWith("data:")) { const safeImageData = ["data:image/png;base64,","data:image/jpeg;base64,","data:image/webp;base64,","data:image/svg+xml;base64,"].some(prefix => value.startsWith(prefix)); if (value.length > 1250000 || !safeImageData || value.length <= value.indexOf(",") + 1) throw new Error("لوگوی تعبیه‌شده باید تصویر معتبر و کمتر از ۹۰۰ کیلوبایت باشد."); continue; } let url: URL; try { url = new URL(value); } catch { throw new Error("نشانی " + label + " معتبر نیست."); } if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("نشانی " + label + " باید http یا https باشد."); if (label === "انیمیشن Rive" && !url.pathname.toLowerCase().endsWith(".riv")) throw new Error("فایل تعاملی Rive باید با پسوند .riv باشد."); }
  if (settings.announcementLink || settings.announcementLinkLabel) { if (!settings.announcementLink?.trim() || !settings.announcementLinkLabel?.trim() || settings.announcementLinkLabel.length > 40) throw new Error("برای دکمه اطلاعیه، عنوان حداکثر ۴۰ نویسه و نشانی معتبر لازم است."); let announcementUrl: URL; try { announcementUrl = new URL(settings.announcementLink); } catch { throw new Error("نشانی دکمه اطلاعیه معتبر نیست."); } if (announcementUrl.protocol !== "https:" && announcementUrl.protocol !== "http:") throw new Error("نشانی دکمه اطلاعیه باید HTTP یا HTTPS باشد."); }
  if (settings.supportEmail) { const email = settings.supportEmail.trim(); const at = email.indexOf("@"); if (email.includes(" ") || at < 1 || email.indexOf(".", at) < at + 2 || email.endsWith(".")) throw new Error("ایمیل پشتیبانی معتبر نیست."); }
  const nav = ["home", "tourism", "map", "store", "trips"]; const sections = ["hero", "search", "destinations", "features", "store", "planner"];
  if (!Array.isArray(settings.navOrder) || settings.navOrder.length !== nav.length || new Set(settings.navOrder).size !== nav.length || !nav.every(key => settings.navOrder.includes(key as NavItemKey))) throw new Error("ترتیب منوی اصلی ناقص یا تکراری است.");
  if (!Array.isArray(settings.homeSectionOrder) || settings.homeSectionOrder.length !== sections.length || new Set(settings.homeSectionOrder).size !== sections.length || !sections.every(key => settings.homeSectionOrder.includes(key as HomeSectionKey))) throw new Error("ترتیب بخش‌های صفحه اصلی ناقص یا تکراری است.");
  if (settings.customNavLinks !== undefined) {
    if (!Array.isArray(settings.customNavLinks) || settings.customNavLinks.length > 40) throw new Error("تعداد پیوندهای منو باید حداکثر ۴۰ مورد باشد.");
    const ids = new Set<string>();
    for (const link of settings.customNavLinks) {
      if (!link.id?.trim() || ids.has(link.id) || !link.label?.trim() || link.label.length > 48 || !link.url?.trim() || link.url.length > 500) throw new Error("یکی از پیوندهای منو شناسه، عنوان یا نشانی معتبر ندارد.");
      ids.add(link.id);
      let url: URL; try { url = new URL(link.url); } catch { throw new Error("نشانی یکی از پیوندهای منو معتبر نیست."); }
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("پیوندهای منو فقط می‌توانند از HTTP یا HTTPS استفاده کنند.");
      if (link.group && link.group.length > 32) throw new Error("نام گروه منو نباید بیشتر از ۳۲ نویسه باشد.");
    }
    for (const link of settings.customNavLinks) if (link.parentId) {
      const parent = settings.customNavLinks.find(candidate => candidate.id === link.parentId);
      if (!parent || parent.id === link.id || parent.parentId) throw new Error("زیرمنو باید به یک پیوند اصلی معتبر متصل باشد و فقط یک سطح تو‌در‌تو مجاز است.");
      if (link.group?.trim()) throw new Error("پیوند زیرمنو نمی‌تواند هم‌زمان عضو گروه مستقل باشد.");
    }
  }
}
const PRIVATE_SITE_SETTING_KEYS = ["dataBankCategories", "dataBankEntries"] as const;

function publicSettingsOnly(settings: Partial<SiteSettings> | null | undefined): Partial<SiteSettings> {
  const safe = { ...(settings || {}) } as Record<string, unknown>;
  for (const key of PRIVATE_SITE_SETTING_KEYS) delete safe[key];
  return safe as Partial<SiteSettings>;
}

export async function getPublicSiteSettings(): Promise<Partial<SiteSettings> | null> {
  const { data, error } = await client().from("site_settings").select("settings").eq("id", "global").abortSignal(AbortSignal.timeout(8000)).maybeSingle();
  if (error) throw error;
  return data?.settings ? publicSettingsOnly(data.settings as Partial<SiteSettings>) : null;
}

export async function savePublicSiteSettings(settings: SiteSettings) {
  validatePublicSiteSettings(settings);
  const safeSettings = publicSettingsOnly(settings);
  const { data, error } = await client().from("site_settings")
    .upsert({ id: "global", settings: safeSettings, updated_at: new Date().toISOString() }, { onConflict: "id" })
    .select("settings").abortSignal(AbortSignal.timeout(12000)).single();
  if (error) throw error;
  return publicSettingsOnly(data.settings as Partial<SiteSettings>) as SiteSettings;
}

export async function getAdminDataBank(): Promise<{ categories: DataBankCategory[]; entries: DataBankEntry[] }> {
  const { data, error } = await client().from("admin_data_bank")
    .select("categories,entries").eq("id", "global").abortSignal(AbortSignal.timeout(8000)).maybeSingle();
  if (error) throw error;
  return {
    categories: Array.isArray(data?.categories) ? data.categories as DataBankCategory[] : [],
    entries: Array.isArray(data?.entries) ? data.entries as DataBankEntry[] : []
  };
}

export async function saveAdminDataBank(categories: DataBankCategory[], entries: DataBankEntry[]) {
  if (!Array.isArray(categories) || !Array.isArray(entries)) throw new Error("ساختار بانک اطلاعات معتبر نیست.");
  if (categories.length > 200 || entries.length > 10000) throw new Error("تعداد رکوردهای بانک اطلاعات از حد مجاز بیشتر است.");
  const { data, error } = await client().from("admin_data_bank")
    .upsert({ id: "global", categories, entries, updated_at: new Date().toISOString() }, { onConflict: "id" })
    .select("categories,entries").abortSignal(AbortSignal.timeout(12000)).single();
  if (error) throw error;
  return {
    categories: Array.isArray(data.categories) ? data.categories as DataBankCategory[] : [],
    entries: Array.isArray(data.entries) ? data.entries as DataBankEntry[] : []
  };
}

function client() {
  if (!supabase) throw new Error("اتصال Supabase پیکربندی نشده است.");
  return supabase;
}

export type ContentPageInput = {
  id?: string;
  title: string;
  slug: string;
  summary?: string | null;
  content: unknown;
  seo_title?: string | null;
  seo_description?: string | null;
  status: "draft" | "published" | "archived";
};

export type SupplierInput = {
  id?: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  address?: string | null;
  supplier_type?: "manufacturer" | "importer" | "distributor" | "wholesaler" | "retailer" | "unknown";
  source_url?: string | null;
  contact_verification_status?: "verified" | "unverified" | "needs_review";
  verification_status?: "unverified" | "contacted" | "verified" | "rejected";
  notes?: string | null;
};

export type CodOrderInput = {
  items: Array<{ product_id: string; quantity: number }>;
  shippingAddress: { recipient_name: string; phone: string; address: string; [key: string]: unknown };
  customerNote?: string;
};

export async function listPublishedProducts() {
  const { data, error } = await client().from("products")
    .select("id,category_id,category_label,sku,name,slug,description,price_toman,stock_quantity,shipping_fee_toman,shipping_additional_unit_toman,compare_at_price_toman,status,is_demo,brand,barcode,unit,gallery_urls,published_at,review_status,product_media(id,media_type,media_url,alt_text,is_primary,sort_order),product_specifications(id,label,value,sort_order),seller_stores(store_name,brand_name,logo_url,slug,description),categories(name)")
    .eq("status", "published").order("name").abortSignal(AbortSignal.timeout(8000));
  if (error) throw error;
  return (data ?? []).filter(item => {
    const galleryUrls = Array.isArray(item.gallery_urls) ? item.gallery_urls : [];
    const linkedMedia = Array.isArray(item.product_media) ? item.product_media : [];
    const hasGalleryImage = galleryUrls.some(url => typeof url === "string" && (url.toLowerCase().startsWith("https://") || url.toLowerCase().startsWith("http://")));
    const hasLinkedImage = linkedMedia.some(media => media?.media_type === "image" && typeof media.media_url === "string" && (media.media_url.toLowerCase().startsWith("https://") || media.media_url.toLowerCase().startsWith("http://")));
    return Boolean(item.is_demo) || hasGalleryImage || hasLinkedImage;
  });
}

export async function listPublishedDestinations() {
  const { data, error } = await client().from("destinations")
    .select("id,name,slug,province,region,summary,description,latitude,longitude,best_seasons,cover_image_url,status,is_demo,difficulty,visit_duration_minutes,tags,verification_status,official_source_url,source_verified_at,access_notes,safety_notes")
    .eq("status", "published").eq("is_demo", false).eq("verification_status", "verified").order("name").abortSignal(AbortSignal.timeout(8000));
  if (error) throw error;
  return data ?? [];
}

export async function listContentPages(offset=0,pageSize=200) {
  const { data, error } = await client().from("content_pages")
    .select("id,title,slug,summary,content,seo_title,seo_description,status,updated_at").order("updated_at", { ascending: false }).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function listPublishedContentPages() {
  const { data, error } = await client().from("content_pages")
    .select("title,slug").eq("status", "published").order("updated_at", { ascending: false }).abortSignal(AbortSignal.timeout(8000));
  if (error) throw error;
  return data ?? [];
}

export async function getPublishedContentPage(slug: string) {
  const normalized = slug.trim().toLowerCase();
  if (!normalized || normalized.length > 180) return null;
  const { data, error } = await client().from("content_pages")
    .select("title,slug,summary,content,seo_title,seo_description")
    .eq("slug", normalized).eq("status", "published").abortSignal(AbortSignal.timeout(8000)).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveContentPage(input: ContentPageInput) {
  const db = client();
  const payload = {
    title: input.title.trim(),
    slug: input.slug.trim().toLowerCase(),
    summary: input.summary ?? null,
    content: input.content,
    seo_title: input.seo_title ?? null,
    seo_description: input.seo_description ?? null,
    status: input.status,
    published_at: input.status === "published" ? new Date().toISOString() : null,
    updated_by: (await db.auth.getUser()).data.user?.id ?? null
  };
  const query = input.id
    ? db.from("content_pages").update(payload).eq("id", input.id)
    : db.from("content_pages").insert({ ...payload, created_by: (await db.auth.getUser()).data.user?.id ?? null });
  const { data, error } = await query.select("*").single();
  if (error) throw error;
  return data;
}

export async function deleteContentPage(id: string) {
  const { error } = await client().from("content_pages").delete().eq("id", id);
  if (error) throw error;
}

export async function listMediaAssets(offset=0,pageSize=200) {
  const { data, error } = await client().from("media_assets")
    .select("id,file_name,public_url,alt_text,caption,size_bytes,created_at").order("created_at", { ascending: false }).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function uploadMediaAsset(file: File, altText = "", caption = "") {
  if (!file.type.startsWith("image/")) throw new Error("در حال حاضر فقط فایل تصویری پذیرفته می‌شود.");
  if (file.size > 8 * 1024 * 1024) throw new Error("حداکثر حجم مجاز تصویر ۸ مگابایت است.");
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
  if (!allowed.includes(file.type)) throw new Error("فرمت تصویر پشتیبانی نمی‌شود.");
  const db = client();
  const user = (await db.auth.getUser()).data.user;
  if (!user) throw new Error("برای بارگذاری تصویر باید وارد حساب شوید.");
  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100) || "image";
  const storagePath = user.id + "/" + crypto.randomUUID() + "-" + safeName;
  const { error: uploadError } = await db.storage.from("kojachee-media").upload(storagePath, file, {
    contentType: file.type, cacheControl: "3600", upsert: false
  });
  if (uploadError) throw uploadError;
  const { data: publicData } = db.storage.from("kojachee-media").getPublicUrl(storagePath);
  const { data, error } = await db.from("media_assets").insert({
    storage_path: storagePath,
    public_url: publicData.publicUrl,
    media_type: "image",
    file_name: file.name.slice(0, 255),
    mime_type: file.type,
    size_bytes: file.size,
    alt_text: altText.slice(0, 300),
    caption: caption.slice(0, 1000),
    uploaded_by: user.id,
    is_demo: false
  }).select("*").single();
  if (error) {
    await db.storage.from("kojachee-media").remove([storagePath]);
    throw error;
  }
  return data;
}

export async function updateMediaAsset(id: string, input: { alt_text: string; caption: string }) {
  const altText = input.alt_text.trim();
  const caption = input.caption.trim();
  if (!id.trim()) throw new Error("شناسه تصویر معتبر نیست.");
  if (altText.length > 300) throw new Error("متن جایگزین حداکثر ۳۰۰ نویسه است.");
  if (caption.length > 1000) throw new Error("شرح تصویر حداکثر ۱۰۰۰ نویسه است.");
  const { data, error } = await client().from("media_assets")
    .update({ alt_text: altText || null, caption: caption || null })
    .eq("id", id).select("id,alt_text,caption").abortSignal(AbortSignal.timeout(12000)).single();
  if (error) throw error;
  if (!data?.id) throw new Error("اطلاعات تصویر ذخیره نشد.");
  return data;
}

export async function listCustomers(offset=0,pageSize=500) {
  const { data, error } = await client().from("customers")
    .select("*").order("created_at", { ascending: false }).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function saveCustomer(input: {id?:string;full_name:string;phone?:string|null;email?:string|null;notes?:string|null}) {
  const db=client();
  const payload={full_name:input.full_name.trim(),phone:input.phone?.trim()||null,email:input.email?.trim()||null,notes:input.notes?.trim()||null,updated_at:new Date().toISOString()};
  const query=input.id
    ? db.from("customers").update(payload).eq("id",input.id)
    : db.from("customers").insert(payload);
  const {data,error}=await query.select("*").single();
  if(error)throw error;
  return data;
}

export async function listPurchaseOrders(offset=0,pageSize=200) {
  const {data,error}=await client().from("purchase_orders").select("*,suppliers(name),purchase_order_items(*,products(name,sku))").order("created_at",{ascending:false}).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;return data??[];
}

export type SupplierPurchaseBalance = {
  purchase_order_id: string;
  supplier_id: string;
  supplier_name: string;
  total_toman: number;
  paid_toman: number;
  outstanding_toman: number;
};

export async function listSupplierPurchaseBalances(): Promise<SupplierPurchaseBalance[]> {
  const {data,error}=await client().rpc("get_supplier_purchase_balances").abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;
  return (data??[]) as SupplierPurchaseBalance[];
}

export type InventoryCostReportRow = {
  product_id:string;
  sku:string|null;
  product_name:string;
  stock_quantity:number;
  purchased_quantity:number;
  weighted_average_cost_toman:number|null;
  last_purchase_cost_toman:number|null;
  last_purchase_at:string|null;
  estimated_stock_value_toman:number|null;
};

export async function listInventoryCostReport(): Promise<InventoryCostReportRow[]> {
  const {data,error}=await client().rpc("get_inventory_cost_report").abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;
  return (data??[]) as InventoryCostReportRow[];
}

export async function recordSupplierPayment(input:{purchase_order_id:string;account_id:string;amount_toman:number;description?:string}) {
  if(!Number.isSafeInteger(input.amount_toman)||input.amount_toman<=0||input.amount_toman>1000000000000) {
    throw new Error("مبلغ پرداخت باید عدد صحیح و مثبت باشد.");
  }
  const {data,error}=await client().rpc("record_supplier_payment",{
    p_purchase_order_id:input.purchase_order_id,
    p_account_id:input.account_id,
    p_amount_toman:input.amount_toman,
    p_description:input.description?.trim()||null
  });
  if(error)throw error;
  return Number(data);
}
export async function createPurchaseOrder(input:{supplier_id:string;expected_at:string|null;notes:string;items:Array<{product_id:string;quantity:number;unit_cost_toman:number}>}) {
  const {data,error}=await client().rpc("create_purchase_order",{p_supplier_id:input.supplier_id,p_expected_at:input.expected_at,p_notes:input.notes||null,p_items:input.items});
  if(error)throw error;return data;
}
export async function receivePurchaseOrder(orderId:string,items:Array<{purchase_order_item_id:string;quantity:number}>) {
  const {data,error}=await client().rpc("receive_purchase_order",{p_purchase_order_id:orderId,p_items:items});
  if(error)throw error;return data;
}

export async function listFinancialAccounts(offset=0,pageSize=100) {
  const {data,error}=await client().from("financial_accounts").select("*").order("created_at",{ascending:true}).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;return data??[];
}
export async function saveFinancialAccount(input:{name:string;account_type:"cash"|"bank"|"wallet"|"other";opening_balance:number;currency?:string;is_active?:boolean}) {
  const {data,error}=await client().from("financial_accounts").insert({name:input.name.trim(),account_type:input.account_type,opening_balance:input.opening_balance,currency:input.currency||"IRT",is_active:input.is_active??true}).select("*").single();
  if(error)throw error;return data;
}
export async function listFinancialTransactions(offset=0,pageSize=300) {
  const {data,error}=await client().from("financial_transactions").select("*,financial_accounts(name)").order("occurred_at",{ascending:false}).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;return data??[];
}
export async function createFinancialTransaction(input:{account_id:string;direction:"in"|"out";amount_toman:number;category:string;description?:string}) {
  const db=client();const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("ورود مدیر مالی الزامی است.");
  const {data,error}=await db.from("financial_transactions").insert({account_id:input.account_id,direction:input.direction,amount_toman:input.amount_toman,category:input.category.trim(),description:input.description?.trim()||null,created_by:user.id}).select("*").single();
  if(error)throw error;return data;
}
export async function listExpenses(offset=0,pageSize=300) {
  const {data,error}=await client().from("expenses").select("*").order("expense_date",{ascending:false}).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;return data??[];
}
export async function recordOrderPayment(orderId:string,accountId:string) {
  const {data,error}=await client().rpc("record_order_payment",{p_order_id:orderId,p_account_id:accountId});
  if(error)throw error;return data;
}
export async function recordExpense(input:{account_id:string;title:string;category:string;amount_toman:number;expense_date:string;notes?:string;receipt_url?:string}) {
  const {data,error}=await client().rpc("record_expense",{p_account_id:input.account_id,p_title:input.title.trim(),p_category:input.category.trim(),p_amount_toman:input.amount_toman,p_expense_date:input.expense_date,p_notes:input.notes?.trim()||null,p_receipt_url:input.receipt_url?.trim()||null});
  if(error)throw error;return data;
}

export async function listSuppliers(offset=0,pageSize=300) {
  const { data, error } = await client().from("suppliers")
    .select("id,name,phone,email,website,address,supplier_type,source_url,contact_verification_status,last_verified_at,verification_status,notes").order("name").range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function saveSupplier(input: SupplierInput) {
  const db = client();
  const name = input.name.trim();
  const sourceUrl = input.source_url?.trim() || null;
  const website = input.website?.trim() || null;
  const phone = input.phone?.trim() || null;
  const email = input.email?.trim() || null;
  const verificationStatus = input.verification_status ?? "unverified";
  const contactVerification = input.contact_verification_status ?? "unverified";
  const validHttpUrl = (value: string | null) => {
    if (!value) return false;
    try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:"; }
    catch { return false; }
  };
  if (!name) throw new Error("نام تأمین‌کننده الزامی است.");
  if (website && !validHttpUrl(website)) throw new Error("وب‌سایت باید نشانی HTTP یا HTTPS معتبر باشد.");
  if (sourceUrl && !validHttpUrl(sourceUrl)) throw new Error("منبع تأمین‌کننده باید نشانی HTTP یا HTTPS معتبر باشد.");
  if (contactVerification === "verified" && (!sourceUrl || !(phone || email || website))) {
    throw new Error("تأیید راه تماس به منبع قابل پیگیری و حداقل یک راه تماس نیاز دارد.");
  }
  if (verificationStatus === "verified" && (contactVerification !== "verified" || !sourceUrl || !(phone || email || website))) {
    throw new Error("تأمین‌کننده فقط پس از تأیید مستقل راه تماس و ثبت منبع قابل تأیید نهایی است.");
  }
  const payload = {
    name,
    phone,
    email,
    website,
    address: input.address?.trim() || null,
    supplier_type: input.supplier_type ?? "unknown",
    source_url: sourceUrl,
    contact_verification_status: contactVerification,
    last_verified_at: verificationStatus === "verified" ? new Date().toISOString() : null,
    verification_status: verificationStatus,
    notes: input.notes ?? null
  };
  const query = input.id
    ? db.from("suppliers").update(payload).eq("id", input.id)
    : db.from("suppliers").insert(payload);
  const { data, error } = await query.select("*").single();
  if (error) throw error;
  return data;
}

export async function listOrders(offset=0,pageSize=200) {
  const { data, error } = await client().from("orders")
    .select("*,order_items(*)").order("created_at", { ascending: false }).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function getMyOrders() {
  const { data, error } = await client().from("orders")
    .select("*,order_items(*)").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data ?? [];
}

export type OrderStatusHistoryRow = { id:string; from_status:string|null; to_status:string; changed_by:string|null; changed_at:string };
export async function listOrderStatusHistory(orderId:string):Promise<OrderStatusHistoryRow[]> {
  if(!orderId.trim())throw new Error("شناسه سفارش معتبر نیست.");
  const {data,error}=await client().from("order_status_history").select("id,from_status,to_status,changed_by,changed_at").eq("order_id",orderId).order("changed_at",{ascending:false}).limit(30).abortSignal(AbortSignal.timeout(8000));
  if(error)throw error;
  return (data??[]) as OrderStatusHistoryRow[];
}

export async function updateOrderStatus(id: string, status: "confirmed" | "processing" | "shipped" | "delivered") {
  const { data, error } = await client().from("orders")
    .update({ status, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
  if (error) throw error;
  return data;
}

export async function updateOrderShipping(id: string, shippingToman: number) {
  if (!Number.isSafeInteger(shippingToman) || shippingToman < 0 || shippingToman > 1000000000000) {
    throw new Error("هزینه ارسال سفارش باید عدد صحیح و غیرمنفی باشد.");
  }
  const { data, error } = await client().rpc("set_order_shipping", {
    p_order_id: id,
    p_shipping_toman: shippingToman
  });
  if (error) throw error;
  return data;
}

export async function createCodOrder(input: CodOrderInput) {
  const { data, error } = await client().rpc("create_cod_order", {
    p_items: input.items,
    p_shipping_address: input.shippingAddress,
    p_customer_note: input.customerNote ?? null
  });
  if (error) throw error;
  return data;
}

export async function cancelPendingOrder(orderId: string) {
  const { data, error } = await client().rpc("cancel_pending_order", { p_order_id: orderId });
  if (error) throw error;
  return data;
}

export async function createInventoryMovement(input: {
  product_id: string;
  movement_type: "opening" | "purchase_receipt" | "sale" | "return" | "adjustment" | "damage";
  quantity_delta: number;
  reference_type?: string;
  reference_id?: string;
  note?: string;
}) {
  const { data, error } = await client().from("inventory_movements")
    .insert({ ...input, note: input.note?.slice(0, 1000) ?? null })
    .select("*").single();
  if (error) throw error;
  return data;
}

export async function getInventoryReorderReport() {
  const { data, error } = await client().rpc("get_inventory_reorder_report").abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function getFinanceMonthlySummary() {
  const { data, error } = await client().from("finance_monthly_summary").select("*");
  if (error) throw error;
  return data ?? [];
}

export async function getExpenseMonthlySummary() {
  const { data, error } = await client().from("expense_monthly_summary").select("*");
  if (error) throw error;
  return data ?? [];
}


export async function listInventoryMovements(offset=0,pageSize=200) {
  const { data, error } = await client().from("inventory_movements")
    .select("id,product_id,movement_type,quantity_delta,reference_type,reference_id,note,created_at,products(name,sku)")
    .order("created_at", { ascending: false }).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

export async function listInventoryProducts(offset=0,pageSize=500) {
  const { data, error } = await client().from("products")
    .select("id,sku,name,stock_quantity,low_stock_threshold,status")
    .eq("is_demo", false).neq("status", "archived").order("name").range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if (error) throw error;
  return data ?? [];
}

/** Read the signed-in user's private trip planner snapshot. */
export async function getUserTripPlannerState(): Promise<UserTripPlannerState | null> {
  const db = client();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) return null;
  const { data, error } = await db.from("user_trip_planner_state")
    .select("state").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data?.state ? normalizeUserTripPlannerState(data.state) : normalizeUserTripPlannerState({});
}

/** Save a bounded, whitelisted snapshot; RLS restricts it to the current account. */
export async function saveUserTripPlannerState(value: unknown): Promise<void> {
  const db = client();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("برای همگام‌سازی برنامه سفر باید وارد حساب کاربری شوی.");

  let candidate = normalizeUserTripPlannerState(value);
  const { data: initial, error: readError } = await db.from("user_trip_planner_state")
    .select("state,version").eq("user_id", user.id).maybeSingle();
  if (readError) throw readError;

  let current = initial
    ? { state: normalizeUserTripPlannerState(initial.state), version: Number(initial.version) }
    : null;

  // Optimistic concurrency control: every write succeeds only against the exact
  // version read by this device. Conflicts are merged and retried atomically.
  for (let attempt = 0; attempt < 5; attempt++) {
    const state = current
      ? mergeUserTripPlannerState(candidate, current.state)
      : candidate;
    const serialized = JSON.stringify(state);
    if (new TextEncoder().encode(serialized).byteLength > 240 * 1024) {
      throw new Error("حجم اطلاعات برنامه سفر بیش از حد مجاز است؛ موارد قدیمی یا اضافی را حذف کن.");
    }

    const { data, error } = await db.rpc("save_user_trip_planner_state", {
      p_state: state,
      p_expected_version: current?.version ?? 0
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (result?.saved === true) return;
    if (!result || result.current_version == null || !result.current_state) {
      throw new Error("پاسخ همگام‌سازی معتبر نیست؛ دوباره تلاش کن.");
    }
    current = {
      state: normalizeUserTripPlannerState(result.current_state),
      version: Number(result.current_version)
    };
    candidate = state;
  }

  throw new Error("اطلاعات سفر هم‌زمان در دستگاه دیگری تغییر کرده است؛ اتصال را بررسی کن و دوباره ذخیره کن.");
}


export type UserTripPlannerHistoryEntry = {
  version: number;
  createdAt: string;
  state: UserTripPlannerState;
};

export async function listUserTripPlannerHistory(): Promise<UserTripPlannerHistoryEntry[]> {
  const db = client();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) return [];
  const { data, error } = await db.from("user_trip_planner_history")
    .select("version,state,created_at")
    .eq("user_id", user.id)
    .order("version", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []).map(row => ({
    version: Number(row.version),
    createdAt: row.created_at,
    state: normalizeUserTripPlannerState(row.state)
  }));
}

export async function restoreUserTripPlannerHistory(version: number): Promise<UserTripPlannerState> {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error("نسخه پشتیبان معتبر نیست.");
  const db = client();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("برای بازیابی نسخه قبلی باید وارد حساب کاربری شوی.");

  const [{ data: snapshot, error: snapshotError }, { data: current, error: currentError }] = await Promise.all([
    db.from("user_trip_planner_history").select("state").eq("user_id", user.id).eq("version", version).maybeSingle(),
    db.from("user_trip_planner_state").select("version").eq("user_id", user.id).maybeSingle()
  ]);
  if (snapshotError) throw snapshotError;
  if (currentError) throw currentError;
  if (!snapshot?.state || !current) throw new Error("نسخه انتخاب‌شده یا پرونده فعلی پیدا نشد.");

  const restored = normalizeUserTripPlannerState(snapshot.state);
  const serialized = JSON.stringify(restored);
  if (new TextEncoder().encode(serialized).byteLength > 240 * 1024) throw new Error("حجم نسخه انتخاب‌شده بیش از حد مجاز است.");
  const { data, error } = await db.rpc("save_user_trip_planner_state", {
    p_state: restored,
    p_expected_version: Number(current.version)
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (result?.saved !== true) throw new Error("اطلاعات در دستگاه دیگری تغییر کرده است؛ فهرست نسخه‌ها را تازه کن و دوباره تلاش کن.");
  return normalizeUserTripPlannerState(result.current_state);
}

export type AdminAuditLog = { id:number; actor_id:string|null; action:string; entity_type:string; entity_id:string|null; metadata:Record<string,unknown>; created_at:string };
export async function listAdminAuditLogs(offset=0,pageSize=200):Promise<AdminAuditLog[]> {
  const {data,error}=await client().from("audit_logs").select("id,actor_id,action,entity_type,entity_id,metadata,created_at").order("created_at",{ascending:false}).range(offset,offset+pageSize-1).abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;
  return (data??[]) as AdminAuditLog[];
}
