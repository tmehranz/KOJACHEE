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
  const delays = [250, 750];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await client.functions.invoke("kojachee-neshan-services", options);
      if (result.data?.code === "NESHAN_SERVICE_KEY_MISSING") {
        missingKeyUntil = Date.now() + MISSING_KEY_COOLDOWN_MS;
        return result;
      }
      const context = (result.error as any)?.context;
      const status = Number(context?.status ?? (result.error as any)?.status ?? 0);
      const retryableRuntimeCode = result.data?.code === "EDGE_FUNCTION_ERROR";
      const transientServerFailure = (!result.data?.code || retryableRuntimeCode) && [502, 503, 504].includes(status);
      if (transientServerFailure && attempt < delays.length) {
        await new Promise(resolve => setTimeout(resolve, delays[attempt]));
        continue;
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      const transientNetworkFailure = error instanceof TypeError || /network|fetch|connection|temporar/.test(message);
      if (transientNetworkFailure && attempt < delays.length) {
        await new Promise(resolve => setTimeout(resolve, delays[attempt]));
        continue;
      }
      return { data: null, error };
    }
  }
  return { data: null, error: new Error("Neshan service could not be reached after bounded retries.") };
}

export function resetNeshanServiceCooldown(): void {
  missingKeyUntil = 0;
}

export function isNeshanServiceCoolingDown(now = Date.now()): boolean {
  return now < missingKeyUntil;
}
