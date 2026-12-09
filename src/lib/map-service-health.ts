export type NeshanFunctionClient = {
  functions: {
    invoke: (name: string, options: { body: Record<string, unknown> }) => Promise<{ data: any; error: any }>;
  };
};

const MISSING_KEY_COOLDOWN_MS = 15 * 60 * 1000;
let missingKeyUntil = 0;

/** Prevent repeated 503 requests when the server explicitly reports a missing Neshan key. */
export async function invokeNeshanService(
  client: NeshanFunctionClient | null | undefined,
  options: { body: Record<string, unknown> },
): Promise<{ data: any; error: any }> {
  if (!client) return { data: { ok: false, code: "SUPABASE_UNAVAILABLE", error: "اتصال Supabase در دسترس نیست." }, error: null };
  if (Date.now() < missingKeyUntil) {
    return {
      data: {
        ok: false,
        code: "NESHAN_SERVICE_KEY_MISSING",
        error: "کلید سرویس نشان روی سرور تنظیم نشده است؛ برای جلوگیری از درخواست‌های تکراری، تلاش مجدد موقتاً متوقف شده است.",
      },
      error: null,
    };
  }
  const result = await client.functions.invoke("kojachee-neshan-services", options);
  if (result.data?.code === "NESHAN_SERVICE_KEY_MISSING") {
    missingKeyUntil = Date.now() + MISSING_KEY_COOLDOWN_MS;
  } else if (result.data?.ok === true) {
    missingKeyUntil = 0;
  }
  return result;
}

export function resetNeshanServiceCooldown(): void {
  missingKeyUntil = 0;
}

export function isNeshanServiceCoolingDown(now = Date.now()): boolean {
  return now < missingKeyUntil;
}
