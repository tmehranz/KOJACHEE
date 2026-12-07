export type Destination = {
  id: number; name: string; province: string; region: string; tag: string;
  description: string; image: string; bestSeason?: string; duration?: string;
  difficulty?: string; featured?: boolean;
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
export const products = [
  { id: 1, name: "چراغ کمپینگ شارژی", category: "روشنایی", price: 890000, tag: "پرفروش" },
  { id: 2, name: "زیرانداز عایق طبیعت‌گردی", category: "خواب و استراحت", price: 640000, tag: "سبک و کاربردی" },
  { id: 3, name: "اجاق سفری تاشو", category: "آشپزی", price: 1250000, tag: "انتخاب سفر" },
  { id: 4, name: "کیسه خواب چهارفصل", category: "خواب و استراحت", price: 2890000, tag: "کمپینگ" }
];
export const toman = (amount: number) => new Intl.NumberFormat("fa-IR").format(amount) + " تومان";
