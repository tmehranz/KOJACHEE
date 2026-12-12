import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const seller = await readFile(new URL("../src/components/VendorPortal.tsx", import.meta.url), "utf8");
const owner = await readFile(new URL("../src/components/AdminMarketplace.tsx", import.meta.url), "utf8");
const modal = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
const catalog = await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/20261212033250_marketplace_multivendor_product_media_reviews.sql", import.meta.url), "utf8");
const categoryMigration = await readFile(new URL("../supabase/migrations/20261212034628_add_vendor_product_category_label.sql", import.meta.url), "utf8");

test("hamburger menu opens an independent seller registration and workspace", () => {
  assert.match(app, /فروشگاه من/);
  assert.match(app, /setSellerPortalOpen\(true\)/);
  assert.match(seller, /signUp\(/);
  assert.match(seller, /seller_stores/);
});

test("seller data and product writes are restricted to an approved store owner", () => {
  assert.match(migration, /private\.is_store_owner/);
  assert.match(migration, /products seller own insert/);
  assert.match(migration, /products seller own update/);
  assert.match(migration, /new\.status := 'draft'/);
  assert.match(migration, /new\.review_status := 'pending'/);
  assert.match(migration, /seller stores owner request/);
});

test("seller product editor supports descriptions, technical specs and multi-file media with a primary selection", () => {
  assert.match(seller, /description:product\.description\.trim\(\)/);
  assert.match(seller, /product_specifications/);
  assert.match(seller, /multiple/);
  assert.match(seller, /kojachee-product-media/);
  assert.match(seller, /is_primary:true/);
  assert.match(seller, /primaryIndex/);
  assert.match(categoryMigration, /category_label/);
});

test("public product details display a gallery, video, specifications and moderated reviews", () => {
  assert.match(catalog, /product_media\(/);
  assert.match(catalog, /product_specifications\(/);
  assert.match(modal, /product-gallery-thumbs/);
  assert.match(modal, /<video/);
  assert.match(modal, /product-specifications/);
  assert.match(modal, /product_reviews/);
  assert.match(modal, /status:"pending"/);
});

test("owner can approve sellers and products and moderate customer reviews", () => {
  assert.match(owner, /updateSeller/);
  assert.match(owner, /moderateProduct/);
  assert.match(owner, /moderateReview/);
  assert.match(owner, /status==="approved"/);
  assert.match(owner, /review_status:"approved"/);
});

test("public catalog exposes approved seller directory and individual storefront filtering", async () => {
  const publicPages = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");
  assert.match(publicPages, /seller-directory/);
  assert.match(publicPages, /seller-storefront/);
  assert.match(publicPages, /selectedStoreSlug/);
  assert.match(publicPages, /product-seller-link/);
  assert.match(publicPages, /visibleProducts\.map\(product/);
  assert.match(publicPages, /فروشگاه تأییدشده توسط کجاچی/);
  assert.match(publicPages, /seller-storefront-description/);
  assert.match(await readFile(new URL("../src/App.tsx", import.meta.url), "utf8"), /description:row\.seller_stores\.description/);
  assert.match(await readFile(new URL("../src/lib/adminData.ts", import.meta.url), "utf8"), /seller_stores\(store_name,brand_name,logo_url,slug,description\)/);
});

test("product favorites persist locally and synchronize to the authenticated account", async () => {
  const publicPages = await readFile(new URL("../src/components/PublicCatalogPages.tsx", import.meta.url), "utf8");
  const favoritesMigration = await readFile(new URL("../supabase/migrations/20261212163000_user_product_favorites_cloud_sync.sql", import.meta.url), "utf8");
  assert.match(app, /favoriteProductIds/);
  assert.match(app, /toggleFavoriteProduct/);
  assert.match(app, /from\("user_product_favorites"\)/);
  assert.match(app, /product_id: product\.dbId/);
  assert.match(publicPages, /product-favorite-btn/);
  assert.match(publicPages, /علاقه‌مندی‌ها/);
  assert.match(favoritesMigration, /references auth\.users\(id\) on delete cascade/);
  assert.match(favoritesMigration, /references public\.products\(id\) on delete cascade/);
  assert.match(favoritesMigration, /enable row level security/);
  assert.match(favoritesMigration, /\(select auth\.uid\(\)\) = user_id/);
  assert.match(favoritesMigration, /revoke all on public\.user_product_favorites from anon, public/);
});

test("product Q&A is moderated, publicly readable only after approval, and seller answers are ownership-checked", async () => {
  const questionsMigration = await readFile(new URL("../supabase/migrations/20261212170000_product_questions_and_seller_answers.sql", import.meta.url), "utf8");
  const modalSource = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
  const sellerSource = await readFile(new URL("../src/components/VendorPortal.tsx", import.meta.url), "utf8");
  const adminSource = await readFile(new URL("../src/components/AdminMarketplace.tsx", import.meta.url), "utf8");
  assert.match(questionsMigration, /product questions public approved read/);
  assert.match(questionsMigration, /status\s*=\s*'approved'/);
  assert.match(questionsMigration, /status\s*=\s*'pending'/);
  assert.match(questionsMigration, /private\.is_store_owner\(v_store_id\)/);
  assert.match(questionsMigration, /revoke all on function public\.answer_product_question/);
  assert.match(modalSource, /from\("product_questions"\)/);
  assert.match(modalSource, /submitQuestion/);
  assert.match(modalSource, /product-question-list/);
  assert.match(sellerSource, /rpc\("answer_product_question"/);
  assert.match(sellerSource, /vendor-question-card/);
  assert.match(adminSource, /moderateQuestion/);
  assert.match(adminSource, /admin-marketplace-questions/);
});

test("customer target-price alerts are owner-scoped and triggered by real product price drops", async () => {
  const priceMigration = await readFile(new URL("../supabase/migrations/20261212173000_user_product_price_alerts.sql", import.meta.url), "utf8");
  const modalSource = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
  assert.match(priceMigration, /user_product_price_alerts/);
  assert.match(priceMigration, /enable row level security/);
  assert.match(priceMigration, /\(select auth\.uid\(\)\)=user_id/);
  assert.match(priceMigration, /new\.price_toman<old\.price_toman/);
  assert.match(priceMigration, /target_price_toman>=new\.price_toman/);
  assert.match(modalSource, /from\("user_product_price_alerts"\)/);
  assert.match(modalSource, /savePriceAlert/);
  assert.match(modalSource, /price-alert-triggered/);
});

test("seller commissions are immutable per-order-item, eligibility-gated, and visible to owners and admins", async () => {
  const settlementMigration = await readFile(new URL("../supabase/migrations/20261212190000_seller_commission_and_settlement_ledger.sql", import.meta.url), "utf8");
  assert.match(settlementMigration, /order_item_id uuid not null unique/);
  assert.match(settlementMigration, /oi\.seller_status='delivered'/);
  assert.match(settlementMigration, /o\.status='delivered'/);
  assert.match(settlementMigration, /o\.payment_status='paid'/);
  assert.match(settlementMigration, /snapshot_order_item_seller/);
  assert.match(settlementMigration, /public\.can_manage_orders\(\)/);
  assert.match(settlementMigration, /revoke all on function public\.admin_create_seller_settlement/);
  assert.match(owner, /admin_create_seller_settlement/);
  assert.match(owner, /admin_mark_seller_settlement_paid/);
  assert.match(owner, /admin_set_marketplace_commission/);
  assert.match(owner, /settlements\.map/);
  assert.match(seller, /seller_settlement_batches/);
  assert.match(seller, /تسویه‌حساب‌های من/);
});

test("customer returns are authenticated, order-owner scoped, and progress through seller and admin states", async () => {
  const returnsMigration = await readFile(new URL("../supabase/migrations/20261212193000_customer_returns_and_seller_complaints.sql", import.meta.url), "utf8");
  const returnsPatch = await readFile(new URL("../supabase/migrations/20261212194000_allow_returns_for_platform_owned_products.sql", import.meta.url), "utf8");
  const customer = await readFile(new URL("../src/components/CustomerAccountModal.tsx", import.meta.url), "utf8");
  assert.match(returnsMigration, /order_item_id uuid not null unique/);
  assert.match(returnsMigration, /v_order\.user_id is distinct from auth\.uid\(\)/);
  assert.match(returnsMigration, /v_order\.status<>'delivered'/);
  assert.match(returnsMigration, /p_status not in \('approved','rejected','received'\)/);
  assert.match(returnsMigration, /v_request\.status<>'received'/);
  assert.match(returnsMigration, /revoke all on function public\.request_order_item_return/);
  assert.match(returnsPatch, /v_item\.seller_store_id is not null/);
  assert.match(customer, /request_order_item_return/);
  assert.match(customer, /درخواست مرجوعی/);
  assert.match(customer, /کد رهگیری مرسوله/);
  assert.match(customer, /paymentLabels/);
  assert.match(owner, /admin_update_return_request/);
  assert.match(owner, /admin-return-panel/);
  assert.match(owner, /updateReturn\(item,"approved"\)/);
  assert.match(owner, /updateReturn\(item,"received"\)/);
  const adminTransitions = await readFile(new URL("../supabase/migrations/20261212195000_admin_return_case_transitions.sql", import.meta.url), "utf8");
  assert.match(adminTransitions, /v_request\.status/);
  assert.match(seller, /seller_update_return_request/);
  assert.match(seller, /vendor-returns/);
});

test("discount coupons are server-validated, usage-limited and reflected in checkout and order records", async () => {
  const couponMigration = await readFile(new URL("../supabase/migrations/20261212200000_server_validated_discount_coupons.sql", import.meta.url), "utf8");
  const checkout = await readFile(new URL("../src/components/PublicModals.tsx", import.meta.url), "utf8");
  const admin = await readFile(new URL("../src/components/AdminMarketplace.tsx", import.meta.url), "utf8");
  const operations = await readFile(new URL("../src/components/AdminOperations.tsx", import.meta.url), "utf8");
  const customer = await readFile(new URL("../src/components/CustomerAccountModal.tsx", import.meta.url), "utf8");
  assert.match(couponMigration, /create_cod_order_with_coupon/);
  assert.match(couponMigration, /usage_limit/);
  assert.match(couponMigration, /per_customer_limit/);
  assert.match(couponMigration, /for update/);
  assert.match(couponMigration, /discount_toman/);
  const couponValuePatch = await readFile(new URL("../supabase/migrations/20261212203000_widen_coupon_discount_value.sql", import.meta.url), "utf8");
  assert.match(couponValuePatch, /discount_value type bigint/);
  const allocationMigration = await readFile(new URL("../supabase/migrations/20261212202000_allocate_coupon_discount_to_seller_lines.sql", import.meta.url), "utf8");
  const shippingMigration = await readFile(new URL("../supabase/migrations/20261212201000_preserve_coupon_discount_when_shipping_changes.sql", import.meta.url), "utf8");
  assert.match(allocationMigration, /discount_allocated_toman/);
  assert.match(allocationMigration, /eligible\.line_total_toman-coalesce\(eligible\.discount_allocated_toman,0\)/);
  assert.match(shippingMigration, /v_subtotal\+p_shipping_toman-v_discount/);
  assert.match(couponMigration, /revoke all on function public\.create_cod_order_with_coupon/);
  assert.match(checkout, /p_coupon_code:couponCode\.trim\(\)/);
  assert.match(checkout, /create_cod_order_with_coupon/);
  assert.match(admin, /createCoupon/);
  assert.match(admin, /discount_coupons/);
  assert.match(operations, /order\.discount_toman/);
  assert.match(customer, /order\.coupon_code/);
});
