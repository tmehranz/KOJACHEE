import { supabase } from "./supabase";
export type RuntimeIssue = { id: string; kind: string; message: string; source: string; line: number; column: number; at: string; route: string; userAgent: string };
const STORAGE_KEY = "kojachee:runtimeIssues";
const MAX_ISSUES = 100;
let started = false;
let centralCount = 0;
async function persistCentral(issue: RuntimeIssue): Promise<void> {
  if (!supabase || centralCount >= 20) return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    centralCount++;
    await supabase.from("client_error_reports").insert({ user_id: userId, kind: issue.kind, message: issue.message, source: issue.source, line: issue.line, column_number: issue.column, route: issue.route, user_agent: issue.userAgent });
  } catch { /* Local diagnostics remain available when central reporting is offline. */ }
}
function safeStorageRead(): RuntimeIssue[] {
  try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(value) ? value.slice(0, MAX_ISSUES) : []; } catch { return []; }
}
function persist(issue: RuntimeIssue) {
  try {
    const current = safeStorageRead();
    const duplicate = current.find(item => item.kind === issue.kind && item.message === issue.message && item.source === issue.source && Date.now() - Date.parse(item.at) < 5000);
    if (duplicate) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([issue, ...current].slice(0, MAX_ISSUES)));
  } catch { /* Diagnostics must never interrupt the application. */ }
}
function clean(value: unknown): string {
  return String(value ?? "خطای نامشخص").replace(/(?:Bearer\\s+)[^\\s]+/gi, "Bearer [redacted]").replace(/(access_token|refresh_token|apikey|password)=([^&\\s]+)/gi, "$1=[redacted]").slice(0, 1200);
}
function record(kind: string, message: unknown, source = "", line = 0, column = 0) {
  const issue: RuntimeIssue = { id: (typeof crypto !== "undefined" && "randomUUID" in crypto) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2), kind, message: clean(message), source: clean(source).slice(0, 400), line, column, at: new Date().toISOString(), route: location.pathname, userAgent: navigator.userAgent.slice(0, 240) };
  persist(issue);
  void persistCentral(issue);
}
export function readRuntimeIssues(): RuntimeIssue[] { return safeStorageRead(); }
export function clearRuntimeIssues(): void { try { localStorage.removeItem(STORAGE_KEY); } catch { /* Ignore storage restrictions. */ } }
export function startRuntimeMonitor(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("error", event => record("error", event.message || event.error?.message, event.filename, event.lineno, event.colno));
  window.addEventListener("unhandledrejection", event => record("unhandledrejection", event.reason?.message || event.reason));
  window.addEventListener("online", () => record("network", "اتصال اینترنت برقرار شد."));
  window.addEventListener("offline", () => record("network", "اتصال اینترنت قطع شد."));
  try {
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry.entryType === "largest-contentful-paint") record("performance", "LCP: " + Math.round(entry.startTime) + "ms");
        if (entry.entryType === "layout-shift" && !(entry as PerformanceEntry & { hadRecentInput?: boolean }).hadRecentInput) record("performance", "CLS shift: " + (entry as PerformanceEntry & { value?: number }).value);
      }
    });
    observer.observe({ type: "largest-contentful-paint", buffered: true });
    observer.observe({ type: "layout-shift", buffered: true });
  } catch { /* PerformanceObserver support varies by browser. */ }
}
