import { supabase } from "./supabase";

export type SalesProfitRow = {
  order_id: string;
  order_number: number;
  order_date: string;
  customer_name: string | null;
  order_status: string;
  payment_status: string;
  item_count: number;
  gross_revenue_toman: number;
  cost_of_goods_toman: number | null;
  gross_profit_toman: number | null;
  cost_coverage_percent: number;
  uncosted_line_count: number;
};

export async function listSalesProfitReport(): Promise<SalesProfitRow[]> {
  if (!supabase) throw new Error("اتصال Supabase پیکربندی نشده است.");
  const { data, error } = await supabase.rpc("get_sales_profit_report");
  if (error) throw error;
  return (data ?? []) as SalesProfitRow[];
}
