import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("password recovery and sign-out always release the busy state after network failures", async () => {
  const account = await read("../src/components/CustomerAccountModal.tsx");
  const reset = account.slice(account.indexOf("const resetPassword="), account.indexOf("const logout="));
  const logout = account.slice(account.indexOf("const logout="), account.indexOf("const cancelOrder="));
  assert.match(reset, /try\s*\{/);
  assert.match(reset, /catch\s*\(error\)/);
  assert.match(reset, /finally\s*\{setBusy\(false\);\}/);
  assert.match(logout, /try\s*\{/);
  assert.match(logout, /catch\s*\(error\)/);
  assert.match(logout, /finally\s*\{setBusy\(false\);\}/);
});

test("customer account dialog supports Escape, focus containment and focus restoration", async () => {
  const account = await read("../src/components/CustomerAccountModal.tsx");
  assert.match(account, /event\.key==="Escape"/);
  assert.match(account, /event\.shiftKey&&document\.activeElement===first/);
  assert.match(account, /document\.addEventListener\("keydown",onKeyDown\)/);
  assert.match(account, /previous\?\.focus\(\)/);
  assert.match(account, /aria-labelledby="kojachee-account-title"/);
});

test("map SDK fallbacks race in parallel instead of serially blocking users", async () => {
  const map = await read("../src/components/MapExplorer.tsx");
  assert.match(map, /const attempts=urls\.map\(async url=>/);
  assert.match(map, /Promise\.any\(attempts\)/);
  assert.match(map, /در ۹ ثانیه پاسخ معتبر ندادند/);
});

test("map stylesheet fallback clears each timeout before trying the next CDN", async () => {
  const map = await read("../src/components/MapExplorer.tsx");
  assert.match(map, /window\.clearTimeout\(timer\);link\.remove\(\);existing=null;index\+\+;tryNext\(\)/);
  assert.match(map, /timer=window\.setTimeout\(\(\)=>\{link\.remove\(\);existing=null;index\+\+;tryNext\(\);\},5000\)/);
});

test("map runtime fallback CDNs are included in the offline runtime cache allowlist", async () => {
  const sw = await read("../public/sw.js");
  assert.match(sw, /url\.hostname === "cdn\.jsdelivr\.net"/);
  assert.match(sw, /url\.hostname === "esm\.sh"/);
  assert.match(sw, /url\.pathname\.includes\("\/maplibre-gl@6\.21\.0\/"\)/);
});

test("legacy saved palettes are migrated to the requested luxury palette on startup", async () => {
  const app = await read("../src/App.tsx");
  assert.match(app, /luxuryBackground: "#080d0c"/);
  assert.match(app, /luxuryPanel: "#142820"/);
  assert.match(app, /goldTone: "#e0bd72"/);
  assert.match(app, /forestTabTone: "#237b54"/);
  assert.match(app, /function normalizeSiteSettings\(input: Partial<SiteSettings> = \{\}\)/);
  assert.match(app, /setSiteSettings\(normalizeSiteSettings\(remote\)\)/);
  assert.match(app, /normalizeSiteSettings\(readStore<Partial<SiteSettings>>\("siteSettings", \{\}\)\)/);
});

test("cream nature theme is consistent across browser chrome and installed PWA metadata", async () => {
  const html = await read("../index.html");
  const manifest = await read("../public/manifest.webmanifest");
  assert.match(html, /name="color-scheme" content="light"/);
  assert.match(html, /name="theme-color" content="#f4efe3"/);
  assert.match(manifest, /"background_color": "#f4efe3"/);
  assert.match(manifest, /"theme_color": "#f4efe3"/);
});

test("external Persian font stylesheet cannot block initial page rendering", async () => {
  const html = await read("../index.html");
  assert.match(html, /rel="stylesheet" media="print" onload="this\.media='all'"/);
  assert.match(html, /<noscript>/);
});


test("admin authentication and role checks handle rejected network requests without leaving loading or busy states", async () => {
  const gate = await read("../src/components/AdminAuthGate.tsx");
  const sessionLoad = gate.slice(gate.indexOf("withTimeout("), gate.indexOf("const signIn ="));
  const roleCheck = gate.slice(gate.indexOf("void (async () =>"), gate.indexOf("const signIn ="));
  assert.match(sessionLoad, /\.catch\(error\s*=>/);
  assert.match(sessionLoad, /10000/);
  assert.match(roleCheck, /try\s*\{/);
  assert.match(roleCheck, /catch\s*\(error\)/);
  assert.match(roleCheck, /withTimeout\(/);
  assert.match(roleCheck, /8000/);
  for (const [start, end] of [
    ["const signIn =", "const recover ="],
    ["const recover =", "const signOut ="],
    ["const signOut =", "const updatePassword ="],
    ["const updatePassword =", "if (!isSupabaseConfigured"]
  ]) {
    const action = gate.slice(gate.indexOf(start), gate.indexOf(end));
    assert.match(action, /try\s*\{/);
    assert.ok(action.includes("catch (error)"));
    assert.match(action, /finally\s*\{/);
    assert.match(action, /setBusy\(false\)/);
  }
});


test("cream and forest visual system replaces black surfaces and keeps navigation families consistent", async () => {
  const app = await read("../src/App.tsx");
  const styles = await read("../src/styles.css");
  assert.match(app, /pageBackground: "#f4efe3"/);
  assert.match(app, /luxuryBackground: "#f4efe3"/);
  assert.match(app, /luxuryPanel: "#fffaf1"/);
  assert.match(app, /luxuryText: "#293b31"/);
  assert.match(styles, /\.desktop-nav button:nth-child\(n\),\.bottomnav button:nth-child\(n\)\{background:linear-gradient\(145deg,#2c6549,#1c4935\)!important\}/);
  assert.match(styles, /\.categorychips button:nth-child\(n\).*background:#e9e2d4!important/s);
});

test("public map defaults to cream cartography while night mode uses a distinct dark base style", async () => {
  const map = await read("../src/components/MapExplorer.tsx");
  const styles = await read("../src/styles.css");
  assert.match(map, /defaultMapPalette=\{background:"#fffdf8"/);
  assert.match(map, /useState\("positron"\)/);
  assert.match(map, /neshanStyle:"light"/);
  assert.match(map, /const resolvedNeshanStyle="light"/);
  assert.match(map, /const resolvedBaseStyle=baseStyle/);
  assert.match(map, /const darkMapPalette=\{background:"#111b18"/);
  assert.match(map, /const mapPalette=mapVisualLayer==="dark"\\?darkMapPalette:\\{\\.\\.\\.defaultMapPalette,\\.\\.\\.\\(mapSettings\\.palette\\|\\|\\{\\}\\)\\}/);
  assert.match(styles, /\.kojachee-map-app \.kojachee-map-canvas-wrap\{\s*background:#fffdf8!important/);
});


test("the map's cream-and-forest control language is applied consistently across the app", async () => {
  const styles = await read("../src/styles.css");
  assert.match(styles, /--control-surface:#e9e2d4/);
  assert.match(styles, /--control-border:#c9b99d/);
  assert.match(styles, /--control-active:#285b43/);
  assert.match(styles, /\.app button:not\(\.productvisual\).*background:var\(--control-surface\)!important/s);
  assert.match(styles, /\.app button\.selected.*linear-gradient\(145deg,var\(--control-active\),var\(--control-active-deep\)\)/s);
  assert.match(styles, /\.app \.desktop-nav button.*linear-gradient\(145deg,#2c6549,#1c4935\)/s);
  assert.match(styles, /\.app button\.primary.*linear-gradient\(145deg,#2e674b,#1d4935\)/s);
});

test("visual page editor can edit and delete custom content blocks and restore hidden elements", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  assert.match(admin, /const updateVisualBlock =/);
  assert.match(admin, /const removeVisualBlock =/);
  assert.match(admin, /ویرایش متن بلوک/);
  assert.match(admin, /حذف این محتوا/);
  assert.match(admin, /نمایش مجدد این بخش/);
  assert.match(admin, /blocks:current\.blocks\.filter\(block=>block\.id!==blockId\)/);
});

test("visual editor uploads media to the protected Kojachee Storage bucket", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  assert.match(admin, /from "\.\.\/lib\/supabase"/);
  assert.match(admin, /uploadImageToStorage/);
  assert.match(admin, /from\("kojachee-media"\)\.upload/);
  assert.match(admin, /getPublicUrl\(data\.path\)/);
  assert.match(admin, /supabase\.auth\.getSession\(\)/);
  assert.match(admin, /8\*1024\*1024/);
});

test("visual media uploads optimize large images before storage", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  assert.match(admin, /const optimizeVisualImage = async/);
  assert.match(admin, /1920\/bitmap\.width/);
  assert.match(admin, /toBlob\(resolve,"image\/webp",0\.82\)/);
  assert.match(admin, /const optimizedFile=await optimizeVisualImage\(file\)/);
  assert.match(admin, /optimizedFile\.size>8\*1024\*1024/);
  assert.match(admin, /upload\(path,optimizedFile/);
});

test("content page builder previews every block type and duplicates blocks", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const styles = await read("../src/styles.css");
  assert.match(admin, /پیش‌نمایش بلوک/);
  assert.match(admin, /تکثیر بلوک/);
  assert.match(admin, /page-block-live-preview/);
  assert.match(admin, /block\.type==="quote"/);
  assert.match(admin, /block\.type==="list"/);
  assert.match(styles, /page-block-live-preview/);
});

test("admin can drag and drop homepage sections while retaining button controls", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const styles = await read("../src/styles.css");
  assert.match(admin, /const reorderHomeSection=/);
  assert.match(admin, /draggable onDragStart/);
  assert.match(admin, /onDrop=\{event=>\{event\.preventDefault\(\)/);
  assert.match(admin, /انتقال بخش به بالا/);
  assert.match(styles, /admin-home-section-sortable/);
});

test("admin can manage multiple social profile links", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const addSocialLink=/);
  assert.match(admin, /مدیریت شبکه‌های اجتماعی/);
  assert.match(admin, /value="telegram">تلگرام/);
  assert.match(admin, /invalidSocial/);
  assert.match(app, /siteSettings\.customSocialLinks/);
  assert.match(data, /customSocialLinks\?:/);
});

test("site announcements support scheduled activation and expiration", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /announcementStartAt/);
  assert.match(admin, /announcementEndAt/);
  assert.match(admin, /زمان پایان باید بعد از زمان شروع باشد/);
  assert.match(app, /announcementActive/);
  assert.match(app, /announcementNow>=announcementStart/);
  assert.match(data, /announcementEnabled\?: boolean/);
});

test("scheduled announcement supports a validated optional call-to-action", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /عنوان دکمه اختیاری/);
  assert.match(admin, /announcementLinkLabel/);
  assert.match(admin, /safeContentUrl\(settingsDraft\.announcementLink\)/);
  assert.match(app, /siteSettings\.announcementLink&&siteSettings\.announcementLinkLabel/);
  assert.match(app, /safePageUrl\(siteSettings\.announcementLink\)/);
  assert.match(data, /announcementLink\?: string/);
  assert.match(data, /announcementLinkLabel\.length > 40/);
});

test("custom navigation links can be grouped into accessible nested menus", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /گروه منو \(اختیاری\)/);
  assert.match(app, /customNavGroups/);
  assert.match(app, /<details className="custom-nav-group"/);
  assert.match(data, /group\?: string/);
});

test("custom navigation and footer links support internal paths and open modes", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /new URL\(value,window\.location\.origin\)/);
  assert.match(admin, /نحوه بازشدن/);
  assert.match(app, /link\.target==="same"\?"_self":"_blank"/);
  assert.match(data, /target\?: "same" \| "new"/);
});

test("admin can manage custom header navigation links", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const addNavLink=/);
  assert.match(admin, /const moveNavLink=/);
  assert.match(admin, /پیوندهای سفارشی سربرگ/);
  assert.match(app, /siteSettings\.customNavLinks/);
  assert.match(app, /aria-label="ناوبری اصلی دسکتاپ"/);
  assert.match(data, /customNavLinks\?:/);
});

test("admin can manage ordered custom footer links", async () => {
  const admin = await read("../src/components/AdminOperations.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const addFooterLink=/);
  assert.match(admin, /const moveFooterLink=/);
  assert.match(admin, /مدیریت پیوندهای پابرگ/);
  assert.match(admin, /نشانی کامل/);
  assert.match(admin, /safeContentUrl\(link\.url\)/);
  assert.match(app, /siteSettings\.customFooterLinks/);
  assert.match(data, /customFooterLinks\?:/);
});

test("visual editor runs a pre-publication quality gate", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const styles = await read("../src/styles.css");
  assert.match(admin, /const visualQualityIssues =/);
  assert.match(admin, /کنترل کیفیت پیش از انتشار/);
  assert.match(admin, /visualQualityIssues\.some\(issue=>issue\.level==="error"\)/);
  assert.match(admin, /متن جایگزین دسترس‌پذیری/);
  assert.match(styles, /admin-visual-preflight/);
});

test("visual editor supports image focal-position controls", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /جایگاه کانونی تصویر/);
  assert.match(admin, /imagePosition:e\.target\.value/);
  assert.match(app, /patch\.imagePosition/);
  assert.match(app, /block\.imagePosition\|\|"center"/);
  assert.match(data, /imagePosition\?: string/);
});

test("visual editor supports page-specific SEO and social metadata", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /سئوی اختصاصی این صفحه/);
  assert.match(admin, /updatePageSeo/);
  assert.match(admin, /visual-seo-draft:/);
  assert.match(app, /og:title/);
  assert.match(app, /og:description/);
  assert.match(app, /og:image/);
  assert.match(data, /visualPageSeo\?: Record<string/);
});

test("visual editor can select shared header navigation and footer elements", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  assert.match(admin, /target\.closest\("#root \*, #root > header\.top \*, #root > footer \*"\)/);
  assert.match(admin, /caretRangeFromPoint/);
  assert.match(admin, /caretPositionFromPoint/);
  assert.match(admin, /insidePage\?"\.page-stage > ":"#root > "/);
  assert.match(app, /querySelector<HTMLElement>\("#root"\)/);
  assert.match(app, /applyVisualOverrides\(root,tab,overrides\)/);
});

test("visual editor supports reusable page templates", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const saveVisualPageTemplate =/);
  assert.match(admin, /const applyVisualPageTemplate =/);
  assert.match(admin, /قالب‌های آماده صفحه/);
  assert.match(admin, /پیش‌نویس/);
  assert.match(data, /visualPageTemplates\?: VisualPageTemplate\[\]/);
});

test("visual page publishing stores rollback revisions and supports restore", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const restoreVisualRevision = async/);
  assert.match(admin, /بازیابی به پیش‌نویس/);
  assert.match(admin, /بازگردانی و انتشار/);
  assert.match(admin, /\.slice\(-10\)/);
  assert.match(data, /visualPageRevisions\?: Record<string, VisualPageRevision\[\]>/);
});

test("visual editor supports page-specific draft saving and publishing", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const saveVisualPageDraft =/);
  assert.match(admin, /const loadVisualPageDraft =/);
  assert.match(admin, /const publishVisualPage =/);
  assert.match(admin, /انتشار همین صفحه/);
  assert.match(app, /kojachee:visual-draft:/);
  assert.match(data, /visualPagePublishedAt\?: Record<string, string>/);
});

test("visual editor indexes reusable media from pages and presets", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const styles = await read("../src/styles.css");
  assert.match(admin, /const visualMediaItems =/);
  assert.match(admin, /کتابخانه رسانه/);
  assert.match(admin, /جست‌وجوی تصویر و منبع/);
  assert.match(admin, /استفاده در بخش انتخاب‌شده/);
  assert.match(admin, /visualBlockPresets/);
  assert.match(styles, /admin-visual-media-grid/);
});

test("visual editor supports reusable custom content presets", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /const saveVisualBlockPreset =/);
  assert.match(admin, /const insertVisualBlockPreset =/);
  assert.match(admin, /ذخیره الگو/);
  assert.match(admin, /کتابخانه الگوهای محتوایی/);
  assert.match(data, /visualBlockPresets\?: VisualBlockPreset\[\]/);
});

test("custom content blocks can move to another visually selected page element", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  assert.match(admin, /const moveVisualBlockToSelection =/);
  assert.match(admin, /انتقال به بخش انتخاب‌شده/);
  assert.match(admin, /after:visualSelection\.selector/);
  assert.match(admin, /node\.remove\(\)/);
});

test("visual editor provides desktop, tablet and mobile viewport previews", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const styles = await read("../src/styles.css");
  assert.match(admin, /previewDevice, setPreviewDevice/);
  assert.match(admin, /رایانه/);
  assert.match(admin, /تبلت/);
  assert.match(admin, /موبایل/);
  assert.match(styles, /device-tablet/);
  assert.match(styles, /device-mobile/);
});

test("custom image blocks support accessible alternative text", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /متن جایگزین تصویر/);
  assert.match(admin, /imageAlt:e\.target\.value/);
  assert.match(app, /img\.alt=block\.imageAlt\|\|block\.title\|\|block\.text/);
  assert.match(data, /imageAlt\?: string/);
});

test("custom visual blocks can be duplicated as independent content", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  assert.match(admin, /const duplicateVisualBlock =/);
  assert.match(admin, /کپی محتوا/);
  assert.match(admin, /blocks\.splice\(index\+1,0,copy\)/);
  assert.match(admin, /cloneNode\(true\)/);
});

test("custom visual blocks can be hidden and restored without deletion", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /hidden:!block\.hidden/);
  assert.match(admin, /نمایش محتوا/);
  assert.match(admin, /پنهان‌کردن محتوا/);
  assert.match(app, /if\(block\.hidden\)continue/);
  assert.match(data, /hidden\?: boolean/);
});

test("uploaded custom block images remain visible on published pages", async () => {
  const app = await read("../src/App.tsx");
  const admin = await read("../src/components/AdminConsole.tsx");
  assert.match(app, /function safeVisualImageSource/);
  assert.match(app, /data:image\\\/\(png\|jpeg\|webp\);base64/);
  assert.match(app, /safeVisualImageSource\(block\.imageUrl\)/);
  assert.match(admin, /const isSafeVisualImage =/);
  assert.match(admin, /img\.src=isSafeVisualImage/);
});

test("visual editor exposes independent text and background colors for custom blocks", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  assert.match(admin, /رنگ متن بلوک/);
  assert.match(admin, /رنگ پس‌زمینه بلوک/);
  assert.match(admin, /updateVisualBlock\(block\.id,\{color:e\.target\.value\}\)/);
  assert.match(admin, /updateVisualBlock\(block\.id,\{backgroundColor:e\.target\.value\}\)/);
  assert.match(app, /block\.color\|\|"#293b31"/);
  assert.match(app, /block\.backgroundColor\|\|"#fffaf1"/);
});

test("visual editor validates links and supports local image upload for custom blocks", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  assert.match(admin, /const uploadVisualBlockImage =/);
  assert.match(admin, /file\.size>25\*1024\*1024/);
  assert.match(admin, /optimizedFile\.size>8\*1024\*1024/);
  assert.match(admin, /const isSafeVisualLink =/);
  assert.match(admin, /aria-invalid=\{Boolean\(block\.href\)/);
  assert.match(app, /link\.href=safePageUrl\(block\.href\)\|\|"#"/);
});

test("visual editor supports reordering custom content blocks", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  assert.match(admin, /const moveVisualBlock =/);
  assert.match(admin, /انتقال محتوا به بالا/);
  assert.match(admin, /انتقال محتوا به پایین/);
  assert.match(app, /insertionCursors/);
});

test("visual editor supports image, button and card content blocks", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /value="image">تصویر/);
  assert.match(admin, /value="button">دکمه پیونددار/);
  assert.match(admin, /value="card">کارت معرفی/);
  assert.match(admin, /نشانی تصویر بلوک/);
  assert.match(admin, /پیوند دکمه/);
  assert.match(app, /block\.type==="image"/);
  assert.match(app, /block\.type==="button"/);
  assert.match(app, /block\.type==="card"/);
  assert.match(data, /type\?: "text" \| "image" \| "button" \| "card" \| "cover" \| "badge" \| "divider"/);
});

test("visual page editor persists element-level content and styling overrides", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  assert.match(admin, /ویرایشگر زنده و بصری کجاچی/);
  assert.match(admin, /طیف کامل رنگ نوشته/);
  assert.match(admin, /بارگذاری تصویر از دستگاه/);
  assert.match(admin, /افزودن جزء به محل انتخاب‌شده/);
  assert.match(app, /applyVisualOverrides/);
  assert.match(data, /visualPageOverrides\?: VisualPageOverrides/);
});

test("visual editor exposes element-level typography, dimensions, spacing and interaction mode", async () => {
  const admin = await read("../src/components/AdminConsole.tsx");
  const app = await read("../src/App.tsx");
  const data = await read("../src/lib/adminData.ts");
  for (const token of ["textNodeIndex", "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textAlign", "width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight", "objectFit", "borderRadius", "boxShadow", "padding", "margin", "opacity"]) assert.ok(data.includes(token), `missing visual property ${token}`);
  for (const label of ["فونت و تایپوگرافی", "اندازه، فاصله و کادر", "حالت تعامل با سایت", "پاک‌کردن فقط همین متن", "کاور تصویری", "برچسب / نشان", "طیف کامل پس‌زمینه و سطح"]) assert.ok(admin.includes(label), `missing visual editor control ${label}`);
  assert.match(admin, /caretRangeFromPoint/);
  assert.match(admin, /visualInteractionModeRef\.current/);
  assert.match(admin, /eventNode\?\.nodeType===Node\.ELEMENT_NODE/);
  assert.match(admin, /contentPages\.length/);
  assert.match(admin, /src=\{visualPreviewUrl\}/);
  assert.match(admin, /frameElement\.tagName\.toLowerCase\(\)===\"img\"/);
  assert.match(admin, /frameElement\.removeAttribute\(\"src\"\)/);
  assert.match(app, /ensureVisualFont/);
  assert.match(app, /block\.type==="cover"/);
});
