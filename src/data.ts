export type Destination={id:number;name:string;province:string;tag:string;description:string;image:string};
export const destinations:Destination[]=[
{id:1,name:"روستای وفس",province:"مرکزی",tag:"روستای پلکانی",description:"کوچه‌باغ‌ها و معماری پلکانی در دل کوهستان.",image:"https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900"},
{id:2,name:"ابیانه",province:"اصفهان",tag:"میراث فرهنگی",description:"خانه‌های سرخ‌رنگ و بافت تاریخی چشم‌نواز.",image:"https://images.unsplash.com/photo-1518005020951-eccb494ad742?w=900"},
{id:3,name:"دریاچه گهر",province:"لرستان",tag:"طبیعت بکر",description:"دریاچه‌ای کوهستانی در منطقه حفاظت‌شده اشترانکوه.",image:"https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=900"},
{id:4,name:"ماسوله",province:"گیلان",tag:"معماری بومی",description:"بام هر خانه، حیاط خانه بالادستی است.",image:"https://images.unsplash.com/photo-1448375240586-882707db888b?w=900"},
{id:5,name:"جزیره هرمز",province:"هرمزگان",tag:"جزیره رنگ‌ها",description:"ساحل‌های رنگارنگ و چشم‌اندازهای زمین‌شناختی.",image:"https://images.unsplash.com/photo-1500375592092-40eb2168fd21?w=900"},
{id:6,name:"جنگل‌های دوهزار",province:"مازندران",tag:"جنگل و کوهستان",description:"مسیرهای جنگلی و چشم‌اندازهای مه‌آلود.",image:"https://images.unsplash.com/photo-1448375240586-882707db888b?w=900"}];
export const products=[{id:1,name:"چراغ کمپینگ شارژی",category:"روشنایی",price:890000,tag:"پرفروش"},{id:2,name:"زیرانداز عایق طبیعت‌گردی",category:"خواب و استراحت",price:640000,tag:"سبک و کاربردی"},{id:3,name:"اجاق سفری تاشو",category:"آشپزی",price:1250000,tag:"انتخاب سفر"},{id:4,name:"کیسه خواب چهارفصل",category:"خواب و استراحت",price:2890000,tag:"کمپینگ"}];
export const toman=(n:number)=>new Intl.NumberFormat("fa-IR").format(n)+" تومان";