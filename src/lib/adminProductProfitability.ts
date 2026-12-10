import { supabase } from "./supabase";

export type ProductProfitabilityRow = {
  product_id: string;
  sku: string | null;
  product_name: string;
  category_name: string | null;
  current_price_toman: number;
  stock_quantity: number;
  reorder_threshold: number;
  sold_quantity: number;
  order_count: number;
  sales_revenue_toman: number;
  cost_of_goods_toman: number | null;
  gross_profit_toman: number | null;
  gross_margin_percent: number | null;
  cost_coverage_percent: number | null;
  uncosted_line_count: number;
  sales_to_current_stock_ratio: number | null;
  abc_class: "A" | "B" | "C" | "LOSS" | "UNCOSTED" | "NO_SALES";
  profit_contribution_percent: number;
};

export async function listProductProfitability(days = 90): Promise<ProductProfitabilityRow[]> {
  if (!supabase) throw new Error("اتصال Supabase پیکربندی نشده است.");
  const { data, error } = await supabase.rpc("get_product_profitability_report", { p_days: days });
  if (error) throw error;
  return (data ?? []) as ProductProfitabilityRow[];
}
