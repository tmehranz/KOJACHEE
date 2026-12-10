import { supabase } from "./supabase";

export type ProductReplenishmentRow = {
  product_id: string;
  sku: string | null;
  product_name: string;
  category_name: string | null;
  stock_quantity: number;
  reorder_threshold: number;
  sold_quantity: number;
  previous_sold_quantity: number;
  average_daily_demand: number;
  demand_trend_percent: number | null;
  open_purchase_quantity: number;
  stock_cover_days: number | null;
  lead_time_days: number | null;
  safety_stock_days: number;
  target_cover_days: number;
  minimum_order_quantity: number;
  order_multiple: number;
  reorder_point: number | null;
  suggested_reorder_quantity: number;
  preferred_supplier_id: string | null;
  preferred_supplier_name: string | null;
  last_purchase_unit_cost_toman: number | null;
  priority: "OUT_OF_STOCK" | "LEAD_TIME_MISSING" | "REORDER_NOW" | "LOW_STOCK" | "DEMAND_GROWING" | "DEMAND_DECLINING" | "NO_DEMAND" | "HEALTHY";
  data_quality: string;
};

export type ReplenishmentSupplier = { id: string; name: string };
export type ReplenishmentSettings = {
  preferred_supplier_id: string;
  lead_time_days: string;
  safety_stock_days: string;
  target_cover_days: string;
  minimum_order_quantity: string;
  order_multiple: string;
};

export async function listProductReplenishment(days = 90): Promise<ProductReplenishmentRow[]> {
  if (!supabase) throw new Error("اتصال Supabase پیکربندی نشده است.");
  const { data, error } = await supabase.rpc("get_product_replenishment_report", { p_days: days });
  if (error) throw error;
  return (data ?? []) as ProductReplenishmentRow[];
}

export async function listReplenishmentSuppliers(): Promise<ReplenishmentSupplier[]> {
  if (!supabase) throw new Error("اتصال Supabase پیکربندی نشده است.");
  const { data, error } = await supabase.from("suppliers").select("id,name").order("name");
  if (error) throw error;
  return (data ?? []) as ReplenishmentSupplier[];
}

export async function saveProductReplenishment(productId: string, settings: ReplenishmentSettings) {
  if (!supabase) throw new Error("اتصال Supabase پیکربندی نشده است.");
  const integer = (value: string, label: string, min: number, max: number) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(label + " خارج از محدوده مجاز است.");
    return parsed;
  };
  const leadTime = settings.lead_time_days.trim() === "" ? null : integer(settings.lead_time_days, "زمان تأمین", 0, 180);
  const { error } = await supabase.rpc("save_product_replenishment_settings", {
    p_product_id: productId,
    p_preferred_supplier_id: settings.preferred_supplier_id || null,
    p_lead_time_days: leadTime,
    p_safety_stock_days: integer(settings.safety_stock_days, "ذخیره اطمینان", 0, 180),
    p_target_cover_days: integer(settings.target_cover_days, "پوشش هدف", 1, 365),
    p_minimum_order_quantity: integer(settings.minimum_order_quantity, "حداقل سفارش", 1, 100000),
    p_order_multiple: integer(settings.order_multiple, "مضرب سفارش", 1, 100000)
  });
  if (error) throw error;
}
