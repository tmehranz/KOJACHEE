export type StoreCartProduct = {
  id: number;
  price: number;
  stockQuantity?: number;
  shippingFeeToman?: number;
  shippingAdditionalUnitToman?: number;
};
export type StoreCart = Record<number, number>;
export const STORE_MAX_QUANTITY_PER_PRODUCT = 20;

function safeQuantity(value: unknown): number {
  const quantity = typeof value === "number" ? value : Number(value);
  return Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 0;
}

/** Keep only products in the latest published catalog and clamp to sellable stock. */
export function normalizeStoreCart(cart: unknown, products: readonly StoreCartProduct[]): StoreCart {
  const validCartObject = Boolean(cart && typeof cart === "object" && !Array.isArray(cart));
  const source = validCartObject ? cart as Record<string, unknown> : {};
  const next: StoreCart = {};
  for (const product of products) {
    if (!Number.isSafeInteger(product.id)) continue;
    const stock = safeQuantity(product.stockQuantity);
    const requested = safeQuantity(source[String(product.id)]);
    const quantity = Math.min(requested, stock, STORE_MAX_QUANTITY_PER_PRODUCT);
    if (quantity > 0) next[product.id] = quantity;
  }
  const oldKeys = Object.keys(source);
  const nextKeys = Object.keys(next);
  if (validCartObject && oldKeys.length === nextKeys.length && nextKeys.every(key => source[key] === next[Number(key)])) {
    return cart as StoreCart;
  }
  return next;
}

/** Apply a quantity delta without ever exceeding current stock or the per-line safety cap. */
export function updateStoreCartQuantity(
  cart: StoreCart,
  product: StoreCartProduct,
  delta: number,
): StoreCart {
  if (!Number.isSafeInteger(product.id) || !Number.isFinite(delta)) return cart;
  const stock = safeQuantity(product.stockQuantity);
  const maximum = Math.min(stock, STORE_MAX_QUANTITY_PER_PRODUCT);
  const current = safeQuantity(cart[product.id]);
  const nextQuantity = Math.min(maximum, Math.max(0, current + Math.trunc(delta)));
  if (nextQuantity === current) return cart;
  const next = { ...cart };
  if (nextQuantity === 0) delete next[product.id];
  else next[product.id] = nextQuantity;
  return next;
}

export function summarizeStoreCart(
  cart: StoreCart,
  products: readonly StoreCartProduct[],
): { count: number; subtotal: number; shipping: number; total: number } {
  let count = 0;
  let subtotal = 0;
  let shipping = 0;
  for (const product of products) {
    const quantity = safeQuantity(cart[product.id]);
    if (!quantity) continue;
    count += quantity;
    subtotal += Math.max(0, Number(product.price) || 0) * quantity;
    shipping += Math.max(0, Number(product.shippingFeeToman) || 0)
      + Math.max(0, quantity - 1) * Math.max(0, Number(product.shippingAdditionalUnitToman) || 0);
  }
  return { count, subtotal, shipping, total: subtotal + shipping };
}
