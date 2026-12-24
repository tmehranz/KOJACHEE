import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import TravelGuideContent from "./TravelGuideContent";
import { BookOpen, CalendarDays, ClipboardList, Compass, Download, Plus, Printer, Receipt, Save, Trash2 } from "lucide-react";

type DayPlan = { id: string; date: string; title: string; notes: string };
type Expense = { id: string; title: string; amount: number; payer: string; category: string };
type JournalState = {
  title: string; destination: string; province: string; startDate: string; endDate: string;
  companions: string; transport: string; emergencyContact: string; route: string;
  days: DayPlan[]; expenses: Expense[]; packing: { id: string; title: string; checked: boolean; category: string }[];
  memories: { id: string; date: string; title: string; body: string }[];
};
const KEY = "kojachee:travel-journal:v1";
const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const blank: JournalState = {
  title: "سفر تازه من", destination: "", province: "", startDate: "", endDate: "",
  companions: "", transport: "خودرو شخصی", emergencyContact: "", route: "",
  days: [], expenses: [], packing: [], memories: []
};
const normalizeDigits = (value: string) => value.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
const money = (value: number) => new Intl.NumberFormat("fa-IR").format(value) + " تومان";
const dateLabel = (value: string) => value ? new Date(value + "T12:00:00").toLocaleDateString("fa-IR") : "ثبت نشده";

export default function TravelJournalBook() {
  const [book, setBook] = useState<JournalState>(() => {
    try { const saved = localStorage.getItem(KEY); return saved ? { ...blank, ...JSON.parse(saved) } : blank; }
    catch { return blank; }
  });
  const [section, setSection] = useState<"guide" | "overview" | "plan" | "budget" | "packing" | "memories">("guide");
  const [paper, setPaper] = useState<"A4" | "A5">("A4");
  const [dayForm, setDayForm] = useState({ date: "", title: "", notes: "" });
  const [expenseForm, setExpenseForm] = useState({ title: "", amount: "", payer: "", category: "خوراک" });
  const [packingTitle, setPackingTitle] = useState("");
  const [memoryForm, setMemoryForm] = useState({ date: new Date().toISOString().slice(0, 10), title: "", body: "" });

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(book)); } catch { /* storage may be full */ } }, [book]);
  const total = useMemo(() => book.expenses.reduce((sum, item) => sum + item.amount, 0), [book.expenses]);
  const tabs = [
    { id: "guide" as const, label: "راهنمای کتاب", icon: Compass },
    { id: "overview" as const, label: "شناسنامه سفر", icon: BookOpen },
    { id: "plan" as const, label: "برنامه روزانه", icon: CalendarDays },
    { id: "budget" as const, label: "هزینه‌ها", icon: Receipt },
    { id: "packing" as const, label: "چک‌لیست کوله", icon: ClipboardList },
    { id: "memories" as const, label: "خاطرات", icon: Save }
  ];
  const patch = (values: Partial<JournalState>) => setBook(current => ({ ...current, ...values }));
  const addDay = (event: FormEvent) => { event.preventDefault(); if (!dayForm.title.trim()) return; patch({ days: [...book.days, { id: makeId(), ...dayForm, title: dayForm.title.trim() }] }); setDayForm({ date: "", title: "", notes: "" }); };
  const addExpense = (event: FormEvent) => { event.preventDefault(); const amount = Number(normalizeDigits(expenseForm.amount).replace(/[^0-9]/g, "")); if (!expenseForm.title.trim() || !Number.isSafeInteger(amount) || amount <= 0) return; patch({ expenses: [...book.expenses, { id: makeId(), title: expenseForm.title.trim(), amount, payer: expenseForm.payer.trim() || "ثبت نشده", category: expenseForm.category }] }); setExpenseForm({ title: "", amount: "", payer: "", category: "خوراک" }); };
  const addPacking = (event: FormEvent) => { event.preventDefault(); if (!packingTitle.trim()) return; patch({ packing: [...book.packing, { id: makeId(), title: packingTitle.trim(), checked: false, category: "شخصی" }] }); setPackingTitle(""); };
  const addMemory = (event: FormEvent) => { event.preventDefault(); if (!memoryForm.title.trim() && !memoryForm.body.trim()) return; patch({ memories: [...book.memories, { id: makeId(), ...memoryForm }] }); setMemoryForm({ date: new Date().toISOString().slice(0, 10), title: "", body: "" }); };
  const printBook = () => {
    let style = document.getElementById("kojachee-journal-print-size") as HTMLStyleElement | null;
    if (!style) { style = document.createElement("style"); style.id = "kojachee-journal-print-size"; document.head.appendChild(style); }
    style.textContent = `@media print { @page { size: ${paper} portrait; margin: 14mm; } }`;
    window.print();
  };
  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify({ format: "kojachee-travel-journal", version: 1, exportedAt: new Date().toISOString(), book }, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "kojachee-travel-journal.json"; anchor.click(); URL.revokeObjectURL(url);
  };
  return <main className="kj-book" dir="rtl">
    <style>{`
      .kj-book{--ink:#293b31;--green:#244d3b;--gold:#a9875a;--paper:#fffaf1;color:var(--ink);max-width:1120px;margin:0 auto;padding:24px 18px 100px;font-family:Vazirmatn,Tahoma,sans-serif}
      .kj-book *{box-sizing:border-box}.kj-book-hero{background:linear-gradient(130deg,#183d2d,#315d45);color:#fffaf1;border:1px solid #b99a69;border-radius:26px;padding:clamp(24px,5vw,48px);position:relative;overflow:hidden}
      .kj-book-hero:after{content:"";position:absolute;inset:auto -60px -130px auto;width:320px;height:320px;border:1px solid #d5bd8d66;border-radius:50%;box-shadow:0 0 0 28px #d5bd8d12,0 0 0 58px #d5bd8d0b}
      .kj-book-kicker{color:#e4c990;font-size:12px;font-weight:800;letter-spacing:.08em}.kj-book h1{font-size:clamp(26px,5vw,42px);line-height:1.5;margin:8px 0}.kj-book-hero p{color:#f4ead7;max-width:680px;line-height:2;margin:0}
      .kj-book-toolbar{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}.kj-book button,.kj-book select,.kj-book input,.kj-book textarea{font:inherit}
      .kj-book button{cursor:pointer}.kj-book-action{border:1px solid #c8b58f;background:#fffaf1;color:#294334;border-radius:13px;padding:10px 14px;display:inline-flex;align-items:center;gap:8px;font-weight:800}
      .kj-book-action.primary{background:#244d3b;color:#fffaf1;border-color:#244d3b}.kj-book-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:20px 0}
      .kj-book-tab{border:1px solid #d9cdb6;background:#fffaf1;color:#405044;border-radius:14px;padding:13px 8px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:13px;font-weight:800}
      .kj-book-tab[aria-pressed=true]{background:#eadfc9;border-color:#a9875a;color:#553d25;box-shadow:inset 0 0 0 1px #a9875a}
      .kj-book-panel{background:#fffaf1;border:1px solid #e1d6c3;border-radius:22px;padding:clamp(16px,3vw,28px);box-shadow:0 12px 35px #49351a0b}
      .kj-book-panel h2{margin:0 0 8px;font-size:23px}.kj-book-muted{color:#657267;line-height:1.9}.kj-book-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
      .kj-book-field{display:flex;flex-direction:column;gap:7px}.kj-book-field label{font-size:13px;font-weight:800;color:#435348}.kj-book-field input,.kj-book-field textarea,.kj-book-field select{width:100%;border:1px solid #d9d0c0;border-radius:12px;background:#fff;color:#202b23;padding:11px 12px;min-height:46px;outline-color:#a9875a}
      .kj-book-field textarea{min-height:100px;resize:vertical}.kj-book-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:18px 0}.kj-book-form .wide{grid-column:1/-1}
      .kj-book-list{display:grid;gap:10px;margin-top:18px}.kj-book-item{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:14px;border:1px solid #e6ddcd;border-radius:14px;background:#fff}
      .kj-book-item p{margin:5px 0 0;color:#657267;line-height:1.8;white-space:pre-wrap}.kj-book-delete{border:0;background:#f8e9e4;color:#8e3828;border-radius:9px;padding:8px}
      .kj-book-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}.kj-book-stat{padding:16px;border:1px solid #e1d6c3;background:#fff;border-radius:14px}.kj-book-stat small{display:block;color:#69756b}.kj-book-stat b{display:block;font-size:20px;margin-top:5px}
      .kj-book-empty{padding:22px;border:1px dashed #cbbd9f;border-radius:14px;text-align:center;color:#69756b;line-height:2}.kj-book-check{display:flex;align-items:center;gap:10px;flex:1}.kj-book-check input{width:18px;height:18px;accent-color:#315d45}
      .kj-book-print-cover{display:none}.kj-book-print-document{display:none}.kj-book-print-section{padding:10mm 0;break-before:page}.kj-book-print-section h2{border-bottom:1px solid #a9875a;padding-bottom:8px}.kj-book-print-line{padding:9px 0;border-bottom:1px solid #e8dfd1;line-height:1.9}.kj-book-print-line small{display:block;color:#657267}
      @media(max-width:700px){.kj-book{padding:14px 12px 100px}.kj-book-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}.kj-book-tab:last-child{grid-column:1/-1}.kj-book-grid,.kj-book-form{grid-template-columns:1fr}.kj-book-form .wide{grid-column:auto}.kj-book-stats{grid-template-columns:1fr}.kj-book-toolbar .kj-book-action{flex:1;justify-content:center}}
      @media print{body{background:#fff!important}.kj-book{max-width:none;padding:0;color:#202820}.kj-book-hero{background:#fff!important;color:#202820!important;border:2px solid #a9875a;min-height:180mm;display:flex;flex-direction:column;justify-content:center;break-after:page}.kj-book-hero p,.kj-book-kicker{color:#425348!important}.kj-book-toolbar,.kj-book-tabs,.kj-book-form,.kj-book-delete,.kj-book-action,.kj-book-panel{display:none!important}.kj-book-print-document{display:block!important}.kj-book-print-section{break-inside:auto}.kj-book-print-line{break-inside:avoid}.kj-book-panel h2{break-after:avoid}.kj-book-item,.kj-book-stat{break-inside:avoid}.kj-book-print-cover{display:block}.kj-book section{break-inside:avoid}.kj-book input,.kj-book textarea{border:0!important;padding:2px!important}.kj-book .kj-book-panel{background:#fff!important}}
    `}</style>
    <header className="kj-book-hero">
      <span className="kj-book-kicker">KOJACHEE · TRAVEL JOURNAL</span>
      <h1>دفتر سفر کجاچی</h1>
      <p>از انتخاب مقصد تا ثبت آخرین خاطره؛ برنامه، مسیر، هزینه‌ها و تجربه‌های سفرت را در یک دفتر منظم نگه دار.</p>
      <div className="kj-book-print-cover"><h2>{book.title}</h2><p>{book.destination || "مقصد سفر"} · {dateLabel(book.startDate)} تا {dateLabel(book.endDate)}</p></div>
    </header>
    <div className="kj-book-toolbar">
      <label className="kj-book-action">قطع چاپ <select value={paper} onChange={event => setPaper(event.target.value as "A4"|"A5")}><option value="A4">A4</option><option value="A5">A5</option></select></label>
      <button className="kj-book-action primary" onClick={printBook}><Printer size={17}/> چاپ / ذخیره PDF</button>
      <button className="kj-book-action" onClick={downloadBackup}><Download size={17}/> پشتیبان اطلاعات</button>
      <span className="kj-book-muted" style={{alignSelf:"center",fontSize:12}}>ذخیره خودکار روی همین دستگاه</span>
    </div>
    <nav className="kj-book-tabs" aria-label="بخش‌های دفتر سفر">{tabs.map(item => <button key={item.id} className="kj-book-tab" aria-pressed={section===item.id} onClick={() => setSection(item.id)}><item.icon size={17}/>{item.label}</button>)}</nav>
    {section==="guide" && <TravelGuideContent/>}\n    {section==="guide" && <TravelGuideContent/>}\n    {section==="overview" && <section className="kj-book-panel">
      <h2>شناسنامه و مشخصات سفر</h2><p className="kj-book-muted">اطلاعات پایه را ثبت کن؛ در نسخه چاپی به‌عنوان صفحه آغاز دفتر نمایش داده می‌شوند.</p>
      <div className="kj-book-form">
        <Field label="عنوان سفر"><input value={book.title} onChange={e=>patch({title:e.target.value})}/></Field>
        <Field label="مقصد اصلی"><input value={book.destination} onChange={e=>patch({destination:e.target.value})} placeholder="مثلاً جنگل‌های هیرکانی"/></Field>
        <Field label="استان"><input value={book.province} onChange={e=>patch({province:e.target.value})}/></Field>
        <Field label="وسیله نقلیه"><select value={book.transport} onChange={e=>patch({transport:e.target.value})}><option>خودرو شخصی</option><option>اتوبوس</option><option>قطار</option><option>هواپیما</option><option>ترکیبی</option><option>پیاده‌روی / طبیعت‌گردی</option></select></Field>
        <Field label="تاریخ شروع"><input type="date" value={book.startDate} onChange={e=>patch({startDate:e.target.value})}/></Field>
        <Field label="تاریخ پایان"><input type="date" value={book.endDate} onChange={e=>patch({endDate:e.target.value})}/></Field>
        <Field label="هم‌سفران"><input value={book.companions} onChange={e=>patch({companions:e.target.value})} placeholder="نام اعضای گروه"/></Field>
        <Field label="شماره تماس اضطراری"><input value={book.emergencyContact} onChange={e=>patch({emergencyContact:e.target.value})}/></Field>
        <Field label="مسیر کلی سفر" wide><textarea value={book.route} onChange={e=>patch({route:e.target.value})} placeholder="مبدأ، مسیرهای اصلی و توقفگاه‌ها"/></Field>
      </div>
      <div className="kj-book-stats"><div className="kj-book-stat"><small>روزهای برنامه‌ریزی‌شده</small><b>{book.days.length.toLocaleString("fa-IR")}</b></div><div className="kj-book-stat"><small>تعداد هزینه‌ها</small><b>{book.expenses.length.toLocaleString("fa-IR")}</b></div><div className="kj-book-stat"><small>مجموع هزینه ثبت‌شده</small><b>{money(total)}</b></div></div>
    </section>}
    {section==="plan" && <section className="kj-book-panel">
      <h2>برنامه روزانه و توقفگاه‌ها</h2><p className="kj-book-muted">برای هر روز، فعالیت‌ها و یادداشت‌های مسیر را جداگانه ثبت کن.</p>
      <form className="kj-book-form" onSubmit={addDay}><Field label="تاریخ"><input type="date" value={dayForm.date} onChange={e=>setDayForm({...dayForm,date:e.target.value})}/></Field><Field label="عنوان برنامه"><input required value={dayForm.title} onChange={e=>setDayForm({...dayForm,title:e.target.value})} placeholder="مثلاً حرکت به سمت ماسال"/></Field><Field label="جزئیات و توقف‌ها" wide><textarea value={dayForm.notes} onChange={e=>setDayForm({...dayForm,notes:e.target.value})}/></Field><button className="kj-book-action primary wide" type="submit"><Plus size={16}/> افزودن به برنامه</button></form>
      <div className="kj-book-list">{book.days.length?book.days.map((item,index)=><article className="kj-book-item" key={item.id}><div><b>روز { (index+1).toLocaleString("fa-IR") } · {item.title}</b><p>{dateLabel(item.date)}<br/>{item.notes}</p></div><button className="kj-book-delete" onClick={()=>patch({days:book.days.filter(x=>x.id!==item.id)})} aria-label="حذف برنامه"><Trash2 size={16}/></button></article>):<div className="kj-book-empty">هنوز برنامه‌ای ثبت نشده است.</div>}</div>
    </section>}
    {section==="budget" && <section className="kj-book-panel">
      <h2>دفتر هزینه و تقسیم مخارج</h2><p className="kj-book-muted">مبلغ‌ها به تومان ثبت می‌شوند. این نسخه جمع هزینه‌ها را محاسبه می‌کند؛ تسویه سهم افراد در گام بعدی توسعه می‌یابد.</p>
      <div className="kj-book-stats"><div className="kj-book-stat"><small>جمع کل</small><b>{money(total)}</b></div><div className="kj-book-stat"><small>تعداد ثبت‌ها</small><b>{book.expenses.length.toLocaleString("fa-IR")}</b></div><div className="kj-book-stat"><small>میانگین هر ثبت</small><b>{money(book.expenses.length?Math.round(total/book.expenses.length):0)}</b></div></div>
      <form className="kj-book-form" onSubmit={addExpense}><Field label="شرح هزینه"><input required value={expenseForm.title} onChange={e=>setExpenseForm({...expenseForm,title:e.target.value})}/></Field><Field label="مبلغ به تومان"><input required inputMode="numeric" value={expenseForm.amount} onChange={e=>setExpenseForm({...expenseForm,amount:e.target.value})}/></Field><Field label="پرداخت‌کننده"><input value={expenseForm.payer} onChange={e=>setExpenseForm({...expenseForm,payer:e.target.value})}/></Field><Field label="دسته‌بندی"><select value={expenseForm.category} onChange={e=>setExpenseForm({...expenseForm,category:e.target.value})}><option>خوراک</option><option>اقامت</option><option>سوخت و حمل‌ونقل</option><option>ورودی و تفریح</option><option>تجهیزات</option><option>سایر</option></select></Field><button className="kj-book-action primary wide" type="submit"><Plus size={16}/> ثبت هزینه</button></form>
      <div className="kj-book-list">{book.expenses.length?book.expenses.map(item=><article className="kj-book-item" key={item.id}><div><b>{item.title}</b><p>{item.category} · پرداخت‌کننده: {item.payer}</p><strong>{money(item.amount)}</strong></div><button className="kj-book-delete" onClick={()=>patch({expenses:book.expenses.filter(x=>x.id!==item.id)})} aria-label="حذف هزینه"><Trash2 size={16}/></button></article>):<div className="kj-book-empty">هنوز هزینه‌ای ثبت نشده است.</div>}</div>
    </section>}
    {section==="packing" && <section className="kj-book-panel">
      <h2>چک‌لیست تجهیزات و لوازم</h2><p className="kj-book-muted">وسایل موردنیاز را اضافه کن و هنگام آماده‌سازی وضعیت هر مورد را علامت بزن.</p>
      <form className="kj-book-form" onSubmit={addPacking}><Field label="نام وسیله"><input value={packingTitle} onChange={e=>setPackingTitle(e.target.value)} placeholder="مثلاً چراغ پیشانی"/></Field><button className="kj-book-action primary" type="submit"><Plus size={16}/> افزودن وسیله</button></form>
      <div className="kj-book-list">{book.packing.length?book.packing.map(item=><article className="kj-book-item" key={item.id}><label className="kj-book-check"><input type="checkbox" checked={item.checked} onChange={()=>patch({packing:book.packing.map(x=>x.id===item.id?{...x,checked:!x.checked}:x)})}/><span style={{textDecoration:item.checked?"line-through":"none"}}>{item.title}</span></label><button className="kj-book-delete" onClick={()=>patch({packing:book.packing.filter(x=>x.id!==item.id)})} aria-label="حذف وسیله"><Trash2 size={16}/></button></article>):<div className="kj-book-empty">فهرست وسایل خالی است؛ اولین مورد را اضافه کن.</div>}</div>
      <p className="kj-book-muted">{book.packing.filter(x=>x.checked).length.toLocaleString("fa-IR")} از {book.packing.length.toLocaleString("fa-IR")} مورد آماده شده است.</p>
    </section>}
    {section==="memories" && <section className="kj-book-panel">
      <h2>خاطرات و یادداشت‌های سفر</h2><p className="kj-book-muted">لحظه‌ها، تجربه‌ها و نکته‌هایی را که می‌خواهی به یادگار بمانند ثبت کن.</p>
      <form className="kj-book-form" onSubmit={addMemory}><Field label="تاریخ"><input type="date" value={memoryForm.date} onChange={e=>setMemoryForm({...memoryForm,date:e.target.value})}/></Field><Field label="عنوان خاطره"><input value={memoryForm.title} onChange={e=>setMemoryForm({...memoryForm,title:e.target.value})}/></Field><Field label="متن خاطره" wide><textarea value={memoryForm.body} onChange={e=>setMemoryForm({...memoryForm,body:e.target.value})} placeholder="چه دیدی؟ چه حسی داشتی؟ چه چیزی آموختی؟"/></Field><button className="kj-book-action primary wide" type="submit"><Plus size={16}/> ثبت خاطره</button></form>
      <div className="kj-book-list">{book.memories.length?book.memories.map(item=><article className="kj-book-item" key={item.id}><div><b>{item.title||"یادداشت سفر"}</b><p>{dateLabel(item.date)}<br/>{item.body}</p></div><button className="kj-book-delete" onClick={()=>patch({memories:book.memories.filter(x=>x.id!==item.id)})} aria-label="حذف خاطره"><Trash2 size={16}/></button></article>):<div className="kj-book-empty">هنوز خاطره‌ای ثبت نشده است.</div>}</div>
    </section>}
    <div className="kj-book-print-document">
      <section className="kj-book-print-section"><h2>شناسنامه سفر</h2>
        {[["عنوان سفر",book.title],["مقصد",book.destination],["استان",book.province],["تاریخ شروع",dateLabel(book.startDate)],["تاریخ پایان",dateLabel(book.endDate)],["وسیله نقلیه",book.transport],["هم‌سفران",book.companions],["تماس اضطراری",book.emergencyContact],["مسیر کلی",book.route]].map(([label,value])=><div className="kj-book-print-line" key={label}><small>{label}</small>{value||"ثبت نشده"}</div>)}
      </section>
      <section className="kj-book-print-section"><h2>برنامه روزانه و توقفگاه‌ها</h2>
        {book.days.length?book.days.map((item,index)=><div className="kj-book-print-line" key={item.id}><b>روز {(index+1).toLocaleString("fa-IR")} · {item.title}</b><small>{dateLabel(item.date)}</small>{item.notes||"یادداشتی ثبت نشده است."}</div>):<p>هنوز برنامه‌ای ثبت نشده است.</p>}
      </section>
      <section className="kj-book-print-section"><h2>هزینه‌ها و مخارج سفر</h2>
        <div className="kj-book-print-line"><b>مجموع هزینه ثبت‌شده: {money(total)}</b></div>
        {book.expenses.length?book.expenses.map(item=><div className="kj-book-print-line" key={item.id}>{item.title}<small>{item.category} · پرداخت‌کننده: {item.payer}</small><b>{money(item.amount)}</b></div>):<p>هنوز هزینه‌ای ثبت نشده است.</p>}
      </section>
      <section className="kj-book-print-section"><h2>چک‌لیست تجهیزات</h2>
        {book.packing.length?book.packing.map(item=><div className="kj-book-print-line" key={item.id}>{item.checked?"☑":"□"} {item.title}</div>):<p>هنوز وسیله‌ای ثبت نشده است.</p>}
      </section>
      <section className="kj-book-print-section"><h2>خاطرات و یادداشت‌ها</h2>
        {book.memories.length?book.memories.map(item=><div className="kj-book-print-line" key={item.id}><b>{item.title||"یادداشت سفر"}</b><small>{dateLabel(item.date)}</small>{item.body||"—"}</div>):<p>هنوز خاطره‌ای ثبت نشده است.</p>}
      </section>
      <TravelGuideContent printOnly/>
    </div>
    <footer className="kj-book-muted" style={{textAlign:"center",padding:22,fontSize:12}}>دفتر سفر کجاچی · اطلاعات این نسخه در مرورگر همین دستگاه ذخیره می‌شود.</footer>
  </main>;
}
function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <div className={"kj-book-field"+(wide?" wide":"")}><label>{label}</label>{children}</div>;
}
