export type Destination = {
  id: number; name: string; province: string; region: string; tag: string;
  description: string; image: string; bestSeason?: string; duration?: string;
  difficulty?: string; featured?: boolean;
  imageStatus?: "sample" | "provided" | "missing";
  verificationStatus?: string;
  officialSourceUrl?: string;
  sourceVerifiedAt?: string;
  accessNotes?: string;
  safetyNotes?: string;
  latitude?: number | null;
  longitude?: number | null;
};

export const destinations: Destination[] = [
  { id: 1, name: "روستای وفس", province: "مرکزی", region: "مرکز", tag: "روستای پلکانی", description: "کوچه‌باغ‌ها و معماری پلکانی در دل کوهستان؛ مقصدی برای گشت آرام و عکاسی.", image: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900", bestSeason: "بهار و پاییز", duration: "نیم‌روز تا یک روز", difficulty: "سبک", featured: true },
  { id: 2, name: "ابیانه", province: "اصفهان", region: "مرکز", tag: "میراث فرهنگی", description: "خانه‌های سرخ‌رنگ، کوچه‌های تاریخی و بافت ارزشمند روستایی.", image: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?w=900", bestSeason: "بهار و پاییز", duration: "نیم‌روز", difficulty: "سبک", featured: true },
  { id: 3, name: "دریاچه گهر", province: "لرستان", region: "غرب", tag: "دریاچه کوهستانی", description: "دریاچه‌ای کوهستانی در منطقه اشترانکوه؛ مناسب طبیعت‌گردی برنامه‌ریزی‌شده.", image: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=900", bestSeason: "تابستان", duration: "یک تا دو روز", difficulty: "متوسط تا دشوار", featured: true },
  { id: 4, name: "ماسوله", province: "گیلان", region: "شمال", tag: "معماری بومی", description: "بافت پلکانی مشهور در دامنه‌های سرسبز؛ پیاده‌روی در کوچه‌های تاریخی.", image: "https://images.unsplash.com/photo-1448375240586-882707db888b?w=900", bestSeason: "بهار و تابستان", duration: "نیم‌روز تا یک روز", difficulty: "سبک تا متوسط" },
  { id: 5, name: "جزیره هرمز", province: "هرمزگان", region: "جنوب", tag: "جزیره و ساحل", description: "چشم‌اندازهای رنگی زمین‌شناختی، ساحل و تجربه گردش در جزیره.", image: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?w=900", bestSeason: "پاییز و زمستان", duration: "یک تا دو روز", difficulty: "سبک" },
  { id: 6, name: "جنگل‌های دوهزار", province: "مازندران", region: "شمال", tag: "جنگل و کوهستان", description: "مسیرهای جنگلی و چشم‌اندازهای کوهستانی؛ وضعیت مسیر را پیش از حرکت بررسی کن.", image: "https://images.unsplash.com/photo-1448375240586-882707db888b?w=900", bestSeason: "بهار و تابستان", duration: "یک روز", difficulty: "وابسته به مسیر" },
  { id: 7, name: "کندوان", province: "آذربایجان شرقی", region: "شمال‌غرب", tag: "روستای تاریخی", description: "خانه‌های صخره‌ای و چشم‌اندازهای خاص روستایی در دامنه سهند.", image: "https://images.unsplash.com/photo-1472396961693-142e6e269027?w=900", bestSeason: "بهار تا پاییز", duration: "نیم‌روز", difficulty: "سبک" },
  { id: 8, name: "باداب سورت", province: "مازندران", region: "شمال", tag: "چشمه‌های پلکانی", description: "چشمه‌های پلکانی با رنگ و بافت طبیعی ویژه؛ بازدید مسئولانه برای حفاظت از محیط حساس ضروری است.", image: "https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=900", bestSeason: "بهار و پاییز", duration: "نیم‌روز", difficulty: "وابسته به دسترسی" },
  { id: 9, name: "کویر مرنجاب", province: "اصفهان", region: "مرکز", tag: "کویر و آسمان شب", description: "چشم‌اندازهای کویری و تجربه رصد آسمان شب؛ ورود به مسیرهای کویری نیازمند آمادگی و راهنمایی مناسب است.", image: "https://images.unsplash.com/photo-1509316785289-025f5b846b35?w=900", bestSeason: "پاییز تا اوایل بهار", duration: "یک تا دو روز", difficulty: "متوسط" },
  { id: 10, name: "جزیره قشم", province: "هرمزگان", region: "جنوب", tag: "جزیره و ساحل", description: "تنوع چشم‌اندازهای ساحلی و ژئوتوریسم؛ برای هر جاذبه زمان جداگانه در نظر بگیر.", image: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?w=900", bestSeason: "پاییز و زمستان", duration: "دو تا چهار روز", difficulty: "سبک تا متوسط" },
  { id: 11, name: "اورامان تخت", province: "کردستان", region: "غرب", tag: "روستای پلکانی", description: "بافت پلکانی کوهستانی و چشم‌انداز فرهنگی منطقه هورامان.", image: "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900", bestSeason: "بهار و تابستان", duration: "یک روز", difficulty: "متوسط" },
  { id: 12, name: "کلوت‌های شهداد", province: "کرمان", region: "شرق", tag: "کویر و بیابان", description: "سازه‌های طبیعی شگفت‌انگیز در حاشیه کویر لوت؛ بازدید فقط با بررسی شرایط و همراهی راهنمای آشنا با منطقه.", image: "https://images.unsplash.com/photo-1509316785289-025f5b846b35?w=900", bestSeason: "پاییز تا اوایل بهار", duration: "یک روز", difficulty: "نیازمند برنامه‌ریزی تخصصی" },
  { id: 13, name: "دره الموت", province: "قزوین", region: "شمال‌غرب", tag: "کوهستان و تاریخ", description: "دره‌ای کوهستانی با چشم‌اندازهای گسترده و آثار تاریخی شناخته‌شده.", image: "https://images.unsplash.com/photo-1472396961693-142e6e269027?w=900", bestSeason: "بهار و تابستان", duration: "یک تا دو روز", difficulty: "متوسط" },
  { id: 14, name: "چابهار", province: "سیستان و بلوچستان", region: "جنوب", tag: "ساحل و طبیعت", description: "سواحل اقیانوسی و پدیده‌های طبیعی جنوب شرق ایران؛ برنامه سفر را با توجه به فصل و وضعیت محلی تنظیم کن.", image: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?w=900", bestSeason: "پاییز و زمستان", duration: "دو تا سه روز", difficulty: "سبک تا متوسط" },
  { id: 15, name: "دشت لاله‌های واژگون", province: "چهارمحال و بختیاری", region: "غرب", tag: "دشت و گلستان", description: "چشم‌انداز فصلی گل‌های وحشی؛ زمان شکوفایی و محدودیت‌های حفاظت طبیعت را پیش از بازدید بررسی کن.", image: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=900", bestSeason: "بهار", duration: "نیم‌روز", difficulty: "سبک" }
];
export type ProductMedia = { id: string; mediaType: "image" | "video"; url: string; altText?: string; isPrimary: boolean; sortOrder: number };\nexport type ProductSpecification = { id?: string; label: string; value: string; sortOrder: number };\nexport type ProductSeller = { storeName: string; brandName: string; logoUrl?: string | null; slug: string };\nexport type Product = { id: number; name: string; category: string; price: number; tag: string; image: string; dbId?: string; stockQuantity?: number; shippingFeeToman?: number; shippingAdditionalUnitToman?: number; description?: string; brand?: string; sku?: string; barcode?: string; unit?: string; compareAtPrice?: number | null; lowStockThreshold?: number; media?: ProductMedia[]; specifications?: ProductSpecification[]; seller?: ProductSeller | null };
export const products: Product[] = [
  { id: 1, name: "چراغ کمپینگ شارژی", category: "روشنایی", price: 890000, tag: "پرفروش", image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85" },
  { id: 2, name: "زیرانداز عایق طبیعت‌گردی", category: "خواب و استراحت", price: 640000, tag: "سبک و کاربردی", image: "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=900&q=85" },
  { id: 3, name: "اجاق سفری تاشو", category: "آشپزی", price: 1250000, tag: "انتخاب سفر", image: "https://images.unsplash.com/photo-1504851149312-7a075b496cc7?auto=format&fit=crop&w=900&q=85" },
  { id: 4, name: "کیسه خواب چهارفصل", category: "خواب و استراحت", price: 2890000, tag: "کمپینگ", image: "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=900&q=85" },
  { id: 5, name: "چادر دو نفره کمپینگ", category: "سرپناه و چادر", price: 5900000, tag: "نمونه", image: "https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=900&q=85" },
  { id: 6, name: "سایه‌بان سفری", category: "سرپناه و چادر", price: 2450000, tag: "محافظت در برابر آفتاب", image: "https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=900&q=85" },
  { id: 7, name: "هدلامپ شارژی", category: "روشنایی", price: 540000, tag: "سبک", image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85" },
  { id: 8, name: "فانوس خورشیدی کمپ", category: "روشنایی", price: 1150000, tag: "دوستدار طبیعت", image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85" },
  { id: 9, name: "تشک بادی یک‌نفره", category: "خواب و استراحت", price: 1750000, tag: "راحتی سفر", image: "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=900&q=85" },
  { id: 10, name: "بالش بادی سفری", category: "خواب و استراحت", price: 390000, tag: "کم‌حجم", image: "https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=900&q=85" },
  { id: 11, name: "کوله‌پشتی طبیعت‌گردی ۴۵ لیتری", category: "حمل و جابجایی", price: 3800000, tag: "ماجراجویی", image: "https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=900&q=85" },
  { id: 12, name: "باتوم کوهنوردی جفتی", category: "حمل و جابجایی", price: 1600000, tag: "پیاده‌روی", image: "https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=900&q=85" },
  { id: 13, name: "صندلی تاشو کمپ", category: "مبلمان کمپ", price: 1400000, tag: "کاربردی", image: "https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=900&q=85" },
  { id: 14, name: "میز تاشو سفری", category: "مبلمان کمپ", price: 2200000, tag: "کمپینگ", image: "https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=900&q=85" },
  { id: 15, name: "ست ظروف آشپزی کمپینگ", category: "آشپزی", price: 1350000, tag: "چندکاره", image: "https://images.unsplash.com/photo-1504851149312-7a075b496cc7?auto=format&fit=crop&w=900&q=85" },
  { id: 16, name: "فلاسک عایق سفری", category: "آب و نوشیدنی", price: 850000, tag: "همراه سفر", image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=85" },
  { id: 17, name: "گالن آب تاشو", category: "آب و نوشیدنی", price: 650000, tag: "مدیریت آب", image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=85" },
  { id: 18, name: "جعبه کمک‌های اولیه سفر", category: "ایمنی و بقا", price: 480000, tag: "ضروری", image: "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=900&q=85" },
  { id: 19, name: "پتوی نجات اضطراری", category: "ایمنی و بقا", price: 190000, tag: "کم‌وزن", image: "https://images.unsplash.com/photo-1500534623283-312aade485b7?auto=format&fit=crop&w=900&q=85" },
  { id: 20, name: "کمپرسور باد خودرو ۱۲ ولت", category: "تجهیزات خودرو", price: 2700000, tag: "خودرویی", image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=85" },
  { id: 21, name: "یخچال سفری خودرو ۱۲ ولت", category: "تجهیزات خودرو", price: 12500000, tag: "سفر جاده‌ای", image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=85" },
  { id: 22, name: "پاوراستیشن قابل‌حمل", category: "برق و انرژی", price: 20000000, tag: "تأمین انرژی", image: "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=900&q=85" },
  { id: 23, name: "پنل خورشیدی قابل‌حمل ۲۰ وات", category: "برق و انرژی", price: 3500000, tag: "انرژی خورشیدی", image: "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=900&q=85" },
  { id: 24, name: "کیف ضدآب تجهیزات", category: "حمل و جابجایی", price: 790000, tag: "محافظت از وسایل", image: "https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=900&q=85" }
];
export const toman = (amount: number) => new Intl.NumberFormat("fa-IR").format(amount) + " تومان";
