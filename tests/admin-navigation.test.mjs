// Visual editor navigation is part of the primary admin workspace and is checked in CI.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const admin = await readFile(new URL("../src/components/AdminConsole.tsx", import.meta.url), "utf8");
const server = await readFile(new URL("../src/components/AdminServerCatalog.tsx", import.meta.url), "utf8");
const operations = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");
const map = await readFile(new URL("../src/components/MapExplorer.tsx", import.meta.url), "utf8");

test("every primary admin tab has a matching rendered section", () => {
  const tabsBlock = admin.match(/const tabs = \[([\s\S]*?)\];/)?.[1] || "";
  const ids = [...tabsBlock.matchAll(/\["([A-Za-z]+)",\s*"[^"]+"\]/g)].map(match => match[1]);
  assert.deepEqual(ids, ["overview","visual","brand","appearance","design","motion","home","server","ideas","sellers","data","map","operations","seo","backup"]);
  for (const id of ids) assert.ok(admin.includes('section === "' + id + '"'), "missing admin section: " + id);
  const navigated = [...admin.matchAll(/setSection\("([a-z]+)"\)/g)].map(match => match[1]);
  for (const id of navigated) assert.ok(ids.includes(id), "admin shortcut points to an unregistered tab: " + id);
});

test("server catalog has working product and destination sub-tabs", () => {
  for (const id of ["products","destinations"]) {
    assert.ok(server.includes('setSection("' + id + '")'));
    assert.ok(server.includes('section === "' + id + '"'));
  }
});

test("operations workspace exposes all eleven declared business sub-tabs", () => {
  const ids = ["overview","reports","suppliers","customers","pages","media","orders","inventory","purchasing","finance","settings"];
  for (const id of ids) {
    assert.ok(operations.includes('setTab("' + id + '")'), "missing operations navigation: " + id);
    assert.ok(operations.includes('tab==="' + id + '"'), "missing operations content: " + id);
  }
});

test("all primary app, map and admin buttons have an action, submit behavior or disabled state", () => {
  const sources = { app, map, server, operations };
  for (const [name, source] of Object.entries(sources)) {
    const buttons = [...source.matchAll(/<button\b[\s\S]*?>/g)].map(match => match[0]);
    const inert = buttons.filter(button =>
      !/\bonClick\s*=/.test(button) &&
      !/\bonPointerDown\s*=/.test(button) &&
      !/\bonPointerUp\s*=/.test(button) &&
      !/\bonSubmit\s*=/.test(button) &&
      !/\btype="submit"/.test(button) &&
      !/\bdisabled(?:\s|=|>)/.test(button)
    );
    assert.deepEqual(inert, [], name + " contains buttons without an action or disabled state");
  }
});

test("admin color preview is decorative rather than an inert clickable button", async () => {
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  assert.ok(admin.includes('className="admin-color-preview-button"'));
  assert.ok(styles.includes(".admin-color-preview-button{"));
  assert.ok(!admin.includes('<button style={{ background: settings.primaryColor }}>دکمه اصلی</button>'));
});

test("design and motion controls are exposed as dedicated editable admin tabs", async () => {
  const settings = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  for (const key of ["luxuryBackground","luxuryPanel","searchSurface","goldTone","forestTabTone","turquoiseTabTone","cherryTabTone","carbonTabTone","jadeTabTone","roseTabTone","motionEnabled","motionPage","motionScroll","motionHover","motionButtons","motionModals","motionSpeed"]) {
    assert.ok(settings.includes(key), "missing persisted setting: " + key);
  }
  assert.ok(admin.includes('section === "design"'));
  assert.ok(admin.includes('section === "motion"'));
  assert.ok(admin.includes("ذخیره تنظیمات مرکزی"));
  assert.ok(styles.includes("--kojachee-tab-forest"));
});

test("each editable settings section has isolated five-step undo/redo history and its own save action", () => {
  for (const id of ["visual","brand","appearance","design","motion","home","seo","operations"]) {
    assert.ok(admin.includes(id + ": ["), "missing history scope for " + id);
  }
  assert.ok(admin.includes('past: next.past.slice(-5), future: next.future.slice(-5)'), "history must retain at most five snapshots");
  assert.ok(admin.includes('restoreSectionSnapshot(section,"undo")'));
  assert.ok(admin.includes('restoreSectionSnapshot(section,"redo")'));
  assert.ok(admin.includes('onClick={() => void saveCurrentSection()}'));
  assert.ok(admin.includes("adminSettingsHistory"), "history must persist across reloads");
  assert.ok(admin.includes("ذخیره همین بخش"));
});

test("app back navigation returns to the previous tab and map exit uses app history", () => {
  assert.ok(app.includes("const navigationHistory = useRef<Tab[]>((() =>"));
  assert.ok(app.includes("const goBack = () =>"));
  assert.ok(app.includes("window.history.back();"));
  assert.ok(app.includes("<MapExplorer onExit={goBack}/>"));
  assert.ok(!app.includes('<MapExplorer onExit={() => go("home")}/>'));
});
test("map launches with a light cream palette and exposes the KOJACHEE cartography layer", () => {
  assert.ok(map.includes('useState("positron")'));
  assert.ok(map.includes('useState("kojachee")'));
  assert.ok(map.includes('mapVisualLayer==="luxury"'));
  assert.ok(map.includes("نمای روشن و مینیمال نقشه کجاچی فعال شد."));
});
test("real page transitions and glossy jewel tabs are styled", async () => {
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  const motionShell = await readFile(new URL("../src/components/motion/MotionShell.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("<MotionShell pageKey={tab}"));
  assert.ok(motionShell.includes("AnimatePresence"));
  assert.ok(styles.includes("@keyframes kojachee-page-enter"));
  assert.ok(styles.includes("desktop-nav button:nth-child(5n+1)"));
  assert.ok(styles.includes(".kojachee-map-app{--map-gold"));
  assert.ok(styles.includes(".kojachee-map-layer-grid button.kojachee-map-luxury-layer"));
});

test("admin menu changes create browser history entries so back returns to the previous admin section", () => {
  assert.ok(admin.includes("const navigateSection = (next: string) =>"));
  assert.ok(admin.includes('window.history.pushState({ ...(window.history.state || {}), tab:"management", adminSection:next, kojacheeInternal:true }'));
  assert.ok(admin.includes("onClick={() => navigateSection(id)}"));
});

test("saving an admin section merges only that section into the latest central settings", () => {
  assert.ok(admin.includes("const latestRemote = await getPublicSiteSettings();"));
  assert.ok(admin.includes("...pickSettings(settings, keys)"));
  assert.ok(admin.includes("onChange({ ...settings, ...pickSettings(savedSettings, keys) } as SiteSettings)"));
  assert.ok(admin.includes("فقط تنظیمات بخش"));
});

test("admin data bank includes seller directory, ideas workspace and extensible groups", async () => {
  const dataBank = await readFile(new URL("../src/components/AdminDataBank.tsx", import.meta.url), "utf8");
  const settings = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
  assert.ok(admin.includes('["data", "سایر بانک‌های اطلاعات"]'));
  assert.ok(admin.includes('section === "ideas"'));
  assert.ok(admin.includes('section === "sellers"'));
  assert.ok(admin.includes('section === "data"'));
  assert.ok(admin.includes('data: ["dataBankCategories","dataBankEntries"]'));
  assert.ok(dataBank.includes('supabase.from("seller_stores")'));
  assert.ok(dataBank.includes("اطلاعات فروشندگان"));
  assert.ok(dataBank.includes("ثبت ایده جدید"));
  assert.ok(dataBank.includes("توضیحات و جزئیات ایده"));
  assert.ok(dataBank.includes("افزودن گروه"));
  assert.ok(settings.includes("dataBankCategories?: DataBankCategory[]"));
  assert.ok(settings.includes("dataBankEntries?: DataBankEntry[]"));
});

test("data bank CSV export neutralizes spreadsheet formulas and safely releases download URLs", async () => {
  const dataBank = await readFile(new URL("../src/components/AdminDataBank.tsx", import.meta.url), "utf8");
  assert.ok(dataBank.includes('const safe=/^\\s*[=+@-]/.test(value)'));
  assert.ok(dataBank.includes("window.setTimeout(()=>URL.revokeObjectURL(url),1000)"));
});

test("back navigation falls back to the stored previous app tab when browser history state is unavailable", () => {
  assert.ok(app.includes("window.history.state?.kojacheeInternal === true"));
  assert.ok(app.includes("const previous = stack[stack.length - 2]"));
  assert.ok(app.includes("const nextStack = stack.slice(0, -1)"));
  assert.ok(app.includes("kojacheeInternal: true"));
  assert.ok(admin.includes("kojacheeInternal:true"));
});

test("all nested operations, catalog, task and checklist filters receive the jewel tab theme", async () => {
  const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  for (const selector of [".admin-operations-tabs button",".admin-catalog-filters button",".planner-task-filters button",".trip-checklist-filters button"]) assert.ok(styles.includes(selector), "missing jewel tab style: " + selector);
});
