-- Research operations bank for KOJACHEE Shop.
-- Product records are intentionally demo-only and excluded from public reads.
alter table public.suppliers
  add column if not exists city text,
  add column if not exists supplier_type text not null default 'unknown',
  add column if not exists priority_rank smallint,
  add column if not exists source_url text,
  add column if not exists instagram_url text,
  add column if not exists telegram_url text,
  add column if not exists whatsapp text,
  add column if not exists products_summary text,
  add column if not exists contact_verification_status text not null default 'unverified',
  add column if not exists last_verified_at timestamptz;

do $$
begin
  if not exists(select 1 from pg_constraint where conname='suppliers_type_check') then
    alter table public.suppliers add constraint suppliers_type_check
      check (supplier_type in ('manufacturer','importer','distributor','wholesaler','retailer','unknown')) not valid;
  end if;
  if not exists(select 1 from pg_constraint where conname='suppliers_contact_verification_check') then
    alter table public.suppliers add constraint suppliers_contact_verification_check
      check (contact_verification_status in ('verified','unverified','needs_review')) not valid;
  end if;
  if not exists(select 1 from pg_constraint where conname='suppliers_priority_rank_check') then
    alter table public.suppliers add constraint suppliers_priority_rank_check
      check (priority_rank is null or priority_rank between 1 and 7) not valid;
  end if;
end $$;

alter table public.products
  add column if not exists research_metadata jsonb not null default '{}'::jsonb,
  add column if not exists source_urls text[] not null default '{}'::text[],
  add column if not exists research_report_date date,
  add column if not exists price_status text not null default 'not_checked',
  add column if not exists recommendation text,
  add column if not exists market_scores jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists(select 1 from pg_constraint where conname='products_price_status_check') then
    alter table public.products add constraint products_price_status_check
      check (price_status in ('not_checked','listed','quoted','estimated','verified')) not valid;
  end if;
  if not exists(select 1 from pg_constraint where conname='products_recommendation_check') then
    alter table public.products add constraint products_recommendation_check
      check (recommendation is null or recommendation in ('trial_purchase','needs_supplier_quote','not_recommended','research_only')) not valid;
  end if;
end $$;

create table if not exists public.product_ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  summary text not null default '',
  problem text not null default '',
  operation text not null default '',
  differentiation text not null default '',
  materials jsonb not null default '[]'::jsonb,
  manufacturing_process text not null default '',
  equipment text not null default '',
  skills text not null default '',
  outsourcing text not null default '',
  complexity text not null default 'medium' check (complexity in ('low','medium','high')),
  prototype_time_days integer check (prototype_time_days is null or prototype_time_days > 0),
  prototype_cost_min_toman bigint check (prototype_cost_min_toman is null or prototype_cost_min_toman >= 0),
  prototype_cost_max_toman bigint check (prototype_cost_max_toman is null or prototype_cost_max_toman >= 0),
  pilot_plan text not null default '',
  qc_tests jsonb not null default '[]'::jsonb,
  target_customers text not null default '',
  use_cases text not null default '',
  competitive_advantage text not null default '',
  risks jsonb not null default '[]'::jsonb,
  mitigations text not null default '',
  scores jsonb not null default '{}'::jsonb,
  next_step text not null default '',
  required_workshop text not null default '',
  source_urls text[] not null default '{}'::text[],
  report_date date,
  record_origin text not null default 'new_concept' check (record_origin in ('imported','new_concept','reconstructed')),
  status text not null default 'draft' check (status in ('draft','under_review','prototype','paused','approved','rejected')),
  is_demo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_ideas_status_created_idx on public.product_ideas(status,created_at desc);
create index if not exists suppliers_city_priority_idx on public.suppliers(city,priority_rank);
create index if not exists products_research_report_date_idx on public.products(research_report_date desc);
alter table public.product_ideas enable row level security;
revoke all on public.product_ideas from anon;
grant select,insert,update,delete on public.product_ideas to authenticated;
drop policy if exists product_ideas_admin_manage on public.product_ideas;
create policy product_ideas_admin_manage on public.product_ideas for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

insert into public.categories(name,slug,description,sort_order) values
 ('آشپزی و پخت‌وپز در سفر','camp-cooking','اجاق، ظروف و تجهیزات آماده‌سازی غذا در سفر',10),
 ('روشنایی و انرژی','camp-lighting-energy','چراغ، پاور و تجهیزات انرژی کمپ',20),
 ('چادر و سرپناه','camp-shelter','چادر و تجهیزات سرپناه',30),
 ('خواب و استراحت','camp-sleeping','تخت، زیرانداز و تجهیزات خواب کمپ',40),
 ('مبلمان کمپ','camp-furniture','صندلی و میز و مبلمان تاشو',50),
 ('آب و بهداشت سفر','camp-water-hygiene','ذخیره آب، دوش و بهداشت سفر',60),
 ('خودرو و ایمنی سفر','travel-car-safety','تجهیزات خودرو و ایمنی سفر',70),
 ('کیف و حمل تجهیزات','travel-bags-gear','کوله، کیف و نظم‌دهنده تجهیزات',80)
on conflict(slug) do nothing;

with seed(name,slug,category_slug,brand,sku,description,meta) as (values
 ('اجاق گاز سفری BRS-99','brs-99-camping-stove','camp-cooking','BRS','HIST-BRS-99','مدل و عنوان از فهرست قبلی بازیابی شده؛ مشخصات، قیمت و تأمین‌کننده نیازمند بررسی مجدد است.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('کپسول گاز SIERRA 230g','sierra-gas-canister-230g','camp-cooking','SIERRA','HIST-SIERRA-230','عنوان از فهرست قبلی بازیابی شده؛ سازگاری اتصال و استاندارد ایمنی باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","safety_check_required":true}'::jsonb),
 ('ست ظروف کمپینگ ALOCS CW-C19T','alocs-cw-c19t-cookware-set','camp-cooking','ALOCS','HIST-ALOCS-CW-C19T','مدل از فهرست قبلی بازیابی شده؛ محتویات ست و جنس پوشش باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('چراغ فانوسی شارژی Ronix RH-4227','ronix-rh-4227-rechargeable-lantern','camp-lighting-energy','Ronix','HIST-RONIX-RH-4227','مدل از فهرست قبلی بازیابی شده؛ مشخصات باتری و شار نوری باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('چراغ پیشانی Small Sun ZY-H181','small-sun-zy-h181-headlamp','camp-lighting-energy','Small Sun','HIST-SS-ZY-H181','مدل از فهرست قبلی بازیابی شده؛ شدت نور و نوع باتری باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('چادر مسافرتی ۶ نفره کد 001','six-person-tent-code-001','camp-shelter',null,'HIST-TENT-001','عنوان عمومی از فهرست قبلی بازیابی شده؛ برند، ابعاد و مشخصات پارچه نامشخص است.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('تخت تاشو Magicamp','magicamp-folding-cot','camp-sleeping','Magicamp','HIST-MAGICAMP-COT','عنوان از فهرست قبلی بازیابی شده؛ مدل دقیق و ظرفیت بار باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","load_test_required":true}'::jsonb),
 ('صندلی سفری آریامن','ariaman-camping-chair','camp-furniture','آریامن','HIST-ARIAMAN-CHAIR','عنوان از فهرست قبلی بازیابی شده؛ مدل و ظرفیت بار نامشخص است.','{"recovery_status":"title_only","supplier_data":"not_recovered","load_test_required":true}'::jsonb),
 ('میز تاشو ساحلی Extra 1','extra-1-folding-beach-table','camp-furniture','Extra','HIST-EXTRA-1','مدل از فهرست قبلی بازیابی شده؛ جنس، ابعاد و ظرفیت بار باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","load_test_required":true}'::jsonb),
 ('زیرانداز آکاردئونی Happy Camp 46814','happy-camp-46814-accordion-mat','camp-sleeping','Happy Camp','HIST-HC-46814','مدل از فهرست قبلی بازیابی شده؛ ابعاد و جنس فوم باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('کول‌باکس پارچه‌ای Coyote 40L','coyote-40l-soft-cooler','camp-water-hygiene','Coyote','HIST-COYOTE-40L','عنوان و ظرفیت از فهرست قبلی بازیابی شده؛ عملکرد عایق باید بررسی شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('گالن آب تاشو کوهپوش 10L','koohpoosh-collapsible-water-container-10l','camp-water-hygiene','کوهپوش','HIST-KOOHPOOSH-10L','عنوان و ظرفیت از فهرست قبلی بازیابی شده؛ ایمنی تماس با آب آشامیدنی باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","food_contact_check_required":true}'::jsonb),
 ('پاوربانک خورشیدی Green Lion Solar Flex 20000mAh','green-lion-solar-flex-20000mah','camp-lighting-energy','Green Lion','HIST-GL-SOLAR-FLEX-20K','عنوان و ظرفیت اسمی از فهرست قبلی بازیابی شده؛ ظرفیت واقعی و ایمنی باتری باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","battery_safety_check_required":true}'::jsonb),
 ('دوش سفری شارژی P37','p37-rechargeable-camping-shower','camp-water-hygiene',null,'HIST-P37-SHOWER','عنوان مدل از فهرست قبلی بازیابی شده؛ مشخصات پمپ و باتری نامشخص است.','{"recovery_status":"title_only","supplier_data":"not_recovered","battery_safety_check_required":true}'::jsonb),
 ('پمپ باد شارژی خودرو Porodo Flator 4000mAh','porodo-flator-4000mah-inflator','travel-car-safety','Porodo','HIST-PORODO-FLATOR-4K','عنوان و ظرفیت اسمی از فهرست قبلی بازیابی شده؛ فشار و دقت گیج باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","pressure_and_battery_test_required":true}'::jsonb),
 ('کیف نظم‌دهنده صندوق عقب Horse','horse-car-trunk-organizer','travel-car-safety','Horse','HIST-HORSE-TRUNK','عنوان از فهرست قبلی بازیابی شده؛ ابعاد و جنس باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('پتوی نجات اضطراری 160×210','emergency-blanket-160x210','travel-car-safety',null,'HIST-EMERGENCY-BLANKET','ابعاد عنوانی از فهرست قبلی بازیابی شده؛ جنس و استاندارد باید مشخص شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb),
 ('کیف کمک‌های اولیه کسرا','kasra-first-aid-kit','travel-car-safety','کسرا','HIST-KASRA-FIRST-AID','عنوان از فهرست قبلی بازیابی شده؛ محتویات و تاریخ انقضای اقلام باید بررسی شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","medical_content_check_required":true}'::jsonb),
 ('توالت سفری تاشو 340101','folding-portable-toilet-340101','camp-water-hygiene',null,'HIST-TOILET-340101','عنوان و کد از فهرست قبلی بازیابی شده؛ ابعاد و ظرفیت بار باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered","load_test_required":true}'::jsonb),
 ('کوله‌پشتی ۴۰ لیتری کد 4296','40l-backpack-code-4296','travel-bags-gear',null,'HIST-BACKPACK-4296','عنوان و حجم از فهرست قبلی بازیابی شده؛ برند و جنس پارچه باید تأیید شود.','{"recovery_status":"title_only","supplier_data":"not_recovered"}'::jsonb)
)
insert into public.products(category_id,sku,name,slug,description,price_toman,stock_quantity,status,is_demo,brand,review_status,unit,research_metadata,research_report_date,price_status,recommendation)
select c.id,s.sku,s.name,s.slug,s.description,0,0,'published',true,s.brand,'pending','عدد',
 s.meta || jsonb_build_object('imported_from_report','گزارش نمونه ۱۰ آذر ۱۴۰۵','price_is_placeholder',true,'public_visibility',false,'needs_reverification',true),
 date '2026-12-01','not_checked','research_only'
from seed s join public.categories c on c.slug=s.category_slug
where not exists(select 1 from public.products p where p.slug=s.slug);

insert into public.product_ideas
(title,slug,summary,problem,operation,differentiation,materials,manufacturing_process,equipment,skills,outsourcing,complexity,prototype_time_days,prototype_cost_min_toman,prototype_cost_max_toman,pilot_plan,qc_tests,target_customers,use_cases,competitive_advantage,risks,mitigations,scores,next_step,required_workshop,report_date,record_origin,status,is_demo)
values
('خشک‌کن غیرفعال خورشیدی کفش و دستکش کمپ «خشک‌باد»','khoshk-baad-passive-solar-camp-dryer',
'محفظه تاشو و بدون برق برای خشک‌کردن تدریجی کفش، دستکش و لباس سبک با گردش هوای همرفتی.',
'در سفر چندروزه، کفش و دستکش خیس دیر خشک می‌شوند؛ خشک‌کن برقی به برق نیاز دارد و آویزان‌کردن ساده در هوای سرد یا مرطوب ناکارآمد است.',
'بدنه تاشو با سطح جاذب تیره، ورودی هوای پایین، مسیر همرفتی عمودی، خروجی باران‌گیر و سینی قابل شست‌وشو؛ کاربر کفش را داخل محفظه می‌گذارد و رو به آفتاب قرار می‌دهد.',
'برخلاف بند رخت یا خشک‌کن برقی، محفظه جمع‌شونده با مسیر هوای طراحی‌شده، محافظ باران و فیلتر گردوغبار قابل تعویض؛ سقف دما باید کنترل شود.',
'["پارچه پلی‌استر روکش‌دار UV","سطح جاذب تیره","پروفیل آلومینیومی سبک یا فایبرگلاس","توری فیلتر","سینی پلی‌پروپیلن","زیپ و بست"]'::jsonb,
'برش و دوخت پنل‌ها، ساخت قاب سبک، اتصال کانال‌های ورودی/خروجی و مونتاژ سینی.',
'چرخ خیاطی صنعتی، دستگاه برش پارچه، ابزار پرچ و اتصال قاب؛ چاپ سه‌بعدی برای قطعات اولیه.',
'طراحی محصول، الگوسازی و دوخت صنعتی، شناخت پارچه outdoor و آزمون حرارتی.',
'دوخت و برش قاب در کارگاه‌های تخصصی؛ قالب سینی در تیراژ با تزریق پلاستیک برون‌سپاری شود.',
'medium',21,18000000,45000000,
'سه نمونه با دو سطح جاذب ساخته شود؛ آزمون میدانی در شرایط آفتابی و مرطوب؛ سپس ۳۰ تا ۵۰ عدد تولید آزمایشی.',
'["اندازه‌گیری دما و کنترل سقف دما","آزمون پایداری قاب در باد","آزمون پاشش باران","آزمون ۵۰۰ چرخه تا و بازکردن","آزمون UV","مقایسه زمان خشک‌شدن با آویزان‌کردن ساده"]'::jsonb,
'طبیعت‌گردان چندروزه، کوهنوردان، کمپینگ خانوادگی و آفرودرها.',
'خشک‌کردن کفش، دستکش، جوراب و لباس سبک در کمپ یا کنار خودرو.',
'کم‌قطعه، بدون باتری و برق؛ قابل تولید با زنجیره دوخت و قاب‌سازی داخلی.',
'["عملکرد ضعیف در هوای ابری یا مرطوب","افزایش بیش از حد دما","واژگونی در باد","کپک در صورت تهویه ناکافی"]'::jsonb,
'با خروجی و ورودی قابل تنظیم، تست دما، مهار به خودرو/زمین و دستورالعمل تهویه در رطوبت بالا، ریسک کاهش یابد.',
'{"innovation":7,"domestic_manufacturing":9,"manufacturing_ease":8,"market_appeal":7,"profit_potential":7}'::jsonb,
'الگوی مقوایی حدود ۴۵×۳۵×۷۰ سانتی‌متر بسازید و با پارچه روکش‌دار و قاب موقت، همرفت و دما را آزمایش کنید.',
'کارگاه دوخت صنعتی محصولات سفری به‌همراه طراح صنعتی و کارگاه پروفیل آلومینیوم سبک.',
date '2026-12-13','new_concept','draft',true),
('ایستگاه تفکیک و مهار پسماند کمپ «کمپ‌سورت»','camp-sort-modular-waste-dock',
'سامانه جمع‌شونده و قابل اتصال به خودرو برای جداسازی زباله خشک، تر و بازیافتی و جلوگیری از پخش‌شدن زباله در کمپ.',
'کیسه زباله معمولی در باد واژگون می‌شود، پسماند تر با خشک مخلوط می‌شود و حمل زباله تا محل دفع دشوار می‌ماند.',
'پایه تاشو با سه محفظه جداشونده، درپوش قفل‌شونده، حلقه نگهدارنده کیسه و تسمه مهار؛ محفظه تر دارای سینی آب‌بند مجزا است.',
'تفاوت با سطل تاشو معمولی، تفکیک سه‌گانه، مهار ضدواژگونی، سینی آب‌بند و تعویض کیسه بدون تماس با بدنه آلوده است.',
'["برزنت روکش‌دار یا TPU","ورق پلی‌پروپیلن","زیپ و قفل پلاستیکی","تسمه پلی‌استر و سگک","سینی آب‌بند قابل شست‌وشو"]'::jsonb,
'دوخت بدنه پارچه‌ای، ساخت سینی از ورق ترموفرم یا تزریق، نصب حلقه‌های نگهدارنده و تسمه مهار.',
'چرخ خیاطی صنعتی، دستگاه برش، ترموفرمینگ یا قالب تزریق برای سینی در تیراژ.',
'طراحی صنعتی، دوخت کیف و محصولات outdoor، طراحی اتصالات و انتخاب مواد قابل شست‌وشو.',
'بدنه پارچه‌ای در کارگاه کیف/برزنت؛ سینی آب‌بند و قفل‌ها از تولیدکننده پلاستیک برون‌سپاری شود.',
'low',14,12000000,32000000,
'دو نمونه با دو نوع سینی ساخته شود؛ تست نصب روی خودرو و استفاده زمینی؛ سپس ۲۰ نمونه آزمایشی.',
'["آزمون واژگونی در باد","آزمون نشتی سینی تر","آزمون کشش تسمه و سگک","آزمون شست‌وشوی تکراری","آزمون ۳۰۰ چرخه باز و بسته شدن","آزمون مقاومت زیپ"]'::jsonb,
'خانواده‌های کمپینگ، گروه‌های آفرود، برگزارکنندگان تور، پارک‌ها و کمپ‌سایت‌ها.',
'تفکیک زباله خشک، تر و بازیافتی در کمپ، پیک‌نیک، صندوق عقب و تورهای گروهی.',
'قابل ساخت با کارگاه‌های موجود ایران؛ نمونه‌سازی ارزان‌تر از محصولات الکترونیکی و فروش جانبی خودرو/کمپ.',
'["افزایش قیمت تمام‌شده","باقی‌ماندن بو","اشغال حجم در خودرو","مقاومت ناکافی در باد"]'::jsonb,
'طراحی ماژولار، آستر جداشونده و قابل شست‌وشو، قطعات استاندارد و آزمون مهار پیش از تولید.',
'{"innovation":6,"domestic_manufacturing":10,"manufacturing_ease":9,"market_appeal":8,"profit_potential":8}'::jsonb,
'یک نمونه دو محفظه‌ای از برزنت و سینی پلاستیکی بسازید و نشتی، نظافت و مهار در صندوق عقب را آزمایش کنید.',
'کارگاه تولید کیف و برزنت/چادر مسافرتی به‌همراه کارگاه ترموفرمینگ یا تزریق پلاستیک.',
date '2026-12-13','new_concept','draft',true)
on conflict(slug) do nothing;
