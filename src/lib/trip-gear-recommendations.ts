export type TripGearProduct = {
  id: number;
  name: string;
  category: string;
  image?: string;
  description?: string;
  stockQuantity?: number;
  isDemo?: boolean;
  specifications?: Array<{ label: string; value: string }>;
};
export type TripGearContext = {
  tripType: "nature" | "road" | "camping" | "cultural" | "urban";
  difficulty?: string | null;
  season?: string | null;
};
const categoryWeights: Record<TripGearContext["tripType"], Record<string, number>> = {
  nature: { "روشنایی": 3, "خواب و استراحت": 3, "سرپناه و چادر": 3, "ایمنی": 4, "آشپزی": 2, "پوشاک": 2, "کوله‌پشتی": 2 },
  road: { "خودرو و آفرود": 4, "روشنایی": 3, "ایمنی": 4, "نظم و نگهداری": 3, "آشپزی": 1 },
  camping: { "سرپناه و چادر": 5, "خواب و استراحت": 5, "آشپزی": 4, "روشنایی": 4, "ایمنی": 3, "کوله‌پشتی": 2 },
  cultural: { "کوله‌پشتی": 3, "پوشاک": 2, "روشنایی": 1, "ایمنی": 2 },
  urban: { "کوله‌پشتی": 3, "پوشاک": 2, "روشنایی": 1 }
};
export function recommendTripGear(products: readonly TripGearProduct[], context: TripGearContext, limit = 8) {
  const weights = categoryWeights[context.tripType];
  const difficulty = (context.difficulty || "").toLowerCase();
  const season = (context.season || "").toLowerCase();
  return products.map(product => {
    const categoryScore = weights[product.category] || 0;
    const text = [product.name, product.category, product.description || "",
      ...(product.specifications || []).flatMap(spec => [spec.label, spec.value])].join(" ").toLowerCase();
    const safetyScore = /ایمنی|کمک.?های.?اولیه|چراغ|هدلامپ|آب|فیلتر/.test(text) && /hard|technical|دشوار|سخت/.test(difficulty) ? 3 : 0;
    const coldScore = /کیسه خواب|عایق|گرمایی|بادگیر|چهارفصل/.test(text) && /زمستان|پاییز|سرد/.test(season) ? 2 : 0;
    const stock = Math.max(0, Math.floor(Number(product.stockQuantity) || 0));
    return { product, score: categoryScore + safetyScore + coldScore,
      reason: safetyScore ? "با توجه به دشواری مقصد، ایمنی در اولویت است."
        : coldScore ? "با توجه به فصل سفر، عایق و تجهیزات گرم‌کننده اهمیت دارند."
        : categoryScore ? "با نوع سفر انتخاب‌شده تناسب دارد."
        : "برای بررسی بیشتر در فهرست تجهیزات سفر قرار گرفته است.",
      purchasable: product.isDemo !== true && stock > 0 };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, "fa"))
    .slice(0, Math.max(0, Math.min(20, Math.floor(limit))));
}
