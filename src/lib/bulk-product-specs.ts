export type BulkProductSpecification = {
  label: string;
  value: string;
  sort_order: number;
};

export function parseBulkProductSpecifications(source: string): {
  specs: BulkProductSpecification[];
  error: string | null;
} {
  if (source.length > 12_000) {
    return { specs: [], error: "حجم مشخصات فنی نباید بیشتر از ۱۲٬۰۰۰ نویسه باشد." };
  }

  const lines = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 30) {
    return { specs: [], error: "در هر عملیات حداکثر ۳۰ مشخصه فنی قابل ثبت است." };
  }

  const seen = new Set<string>();
  const specs: BulkProductSpecification[] = [];

  for (const [index, line] of lines.entries()) {
    const separator = line.search(/[:：]/);
    if (separator < 1) {
      return { specs: [], error: "قالب مشخصات فنی صحیح نیست. هر خط را به شکل «عنوان: مقدار» وارد کن." };
    }

    const label = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (!label || !value) {
      return { specs: [], error: "عنوان و مقدار هر مشخصه فنی الزامی است." };
    }
    if (label.length > 80 || value.length > 300) {
      return { specs: [], error: "عنوان مشخصه حداکثر ۸۰ و مقدار حداکثر ۳۰۰ نویسه است." };
    }

    const normalizedLabel = label.normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase("fa-IR");
    if (seen.has(normalizedLabel)) {
      return { specs: [], error: "عنوان تکراری مجاز نیست؛ هر مشخصه را فقط یک بار وارد کن." };
    }
    seen.add(normalizedLabel);
    specs.push({ label, value, sort_order: index });
  }

  return { specs, error: null };
}

export async function settleInBatches<T, R>(
  items: readonly T[],
  worker: (item: T, index: number) => Promise<R>,
  concurrency = 5
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  if (!items.length) return results;

  const limit = Math.max(1, Math.min(10, Math.floor(concurrency) || 1));
  let cursor = 0;

  const runWorker = async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      try {
        results[index] = { status: "fulfilled", value: await worker(items[index], index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runWorker()));
  return results;
}
