import { useState, type ReactNode, type FormEvent } from "react";
import { ArrowLeft, Backpack, BookmarkCheck, CalendarDays, CheckCircle2, Download, MapPin, Plus, Route, Trash2, Upload, X, Wallet, Clock3, Users, CarFront, Tent, ChevronDown, ListChecks, BedDouble } from "lucide-react";
import { toman } from "../data";
import type { PlannerTrip, PlannerPackingItem, TripActivity, TripExpense } from "../lib/planner-sync";
export type { TripActivity } from "../lib/planner-sync";
export type TripPlan = PlannerTrip;
export type PackingItem = PlannerPackingItem;
type Destination = { id: number; name: string; province: string };

function localDate(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function makeId(): string { return "activity-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8); }
function parseTomanInput(value: string): number { const normalized = value.replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[٬,،\\s]/g, ""); return normalized ? Number(normalized) : 0; }
function PageTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return <div className="pagetitle"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
}
const tripTypeLabels: Record<TripPlan["tripType"], string> = { nature: "طبیعت‌گردی", road: "جاده‌گردی", camping: "کمپینگ", cultural: "فرهنگی و تاریخی", urban: "شهری" };
const transportLabels: Record<TripPlan["transportMode"], string> = { car: "خودروی شخصی", motorcycle: "موتورسیکلت", public: "حمل‌ونقل عمومی", walking: "پیاده‌روی" };
const activityLabels: Record<TripActivity["kind"], string> = { visit: "بازدید", meal: "غذا", transfer: "جابه‌جایی", rest: "اقامت و استراحت", other: "سایر" };

function TripWorkspace({ trip, updateTrip, changeStatus, removeTrip, destination }: {
  trip: TripPlan; updateTrip: (trip: TripPlan) => void; changeStatus: () => void; removeTrip: () => void; destination?: Destination;
}) {
  const [title, setTitle] = useState("");
  const [activityDate, setActivityDate] = useState(trip.startDate || localDate());
  const [activityTime, setActivityTime] = useState("09:00");
  const [activityKind, setActivityKind] = useState<TripActivity["kind"]>("visit");
  const [activityLocation, setActivityLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [cost, setCost] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("حمل‌ونقل");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const activities = trip.activities || [];
  const expenses = trip.expenses || [];
  const activityCost = activities.reduce((sum, item) => sum + item.cost, 0);
  const expenseCost = expenses.reduce((sum, item) => sum + item.amountToman, 0);
  const estimatedCost = activityCost + expenseCost;
  const paidCost = expenses.filter(item => item.paid).reduce((sum, item) => sum + item.amountToman, 0);
  const completed = activities.filter(item => item.done).length;
  const budgetLeft = (trip.budgetToman ?? 0) - estimatedCost;
  const budgetRatio = trip.budgetToman ? Math.min(100, Math.round(estimatedCost / trip.budgetToman * 100)) : 0;
  const days = Array.from(new Set(activities.map(item => item.date))).sort();
  const expenseCategories = ["حمل‌ونقل", "اقامت", "خوراک", "ورودی و تفریح", "تجهیزات", "سوخت", "سایر"];
  const addActivity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const amount = cost.trim() ? parseTomanInput(cost) : 0;
    if (!cleanTitle || !/^\\d{4}-\\d{2}-\\d{2}$/.test(activityDate) || !Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000_000_000) return;
    if (trip.startDate && activityDate < trip.startDate || trip.endDate && activityDate > trip.endDate) return;
    const activity: TripActivity = {
      id: makeId(), date: activityDate, time: activityTime, title: cleanTitle, location: activityLocation.trim().slice(0, 180),
      notes: notes.trim().slice(0, 500), kind: activityKind, category: activityLabels[activityKind], cost: amount, done: false
    };
    updateTrip({ ...trip, activities: [...activities, activity].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)) });
    setTitle(""); setActivityLocation(""); setNotes(""); setCost("");
  };
  const addExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amountToman = parseTomanInput(expenseAmount);
    if (!Number.isSafeInteger(amountToman) || amountToman <= 0 || amountToman > 1_000_000_000_000) return;
    const expense: TripExpense = { id: "expense-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8), category: expenseCategory, amountToman, note: expenseNote.trim().slice(0, 240), paid: false };
    updateTrip({ ...trip, expenses: [...expenses, expense] });
    setExpenseAmount(""); setExpenseNote("");
  };
  const updateExpense = (id: string, patch: Partial<TripExpense>) => updateTrip({ ...trip, expenses: expenses.map(item => item.id === id ? { ...item, ...patch } : item) });
  const removeExpense = (id: string) => updateTrip({ ...trip, expenses: expenses.filter(item => item.id !== id) });
  const toggleActivity = (id: string) => updateTrip({ ...trip, activities: activities.map(item => item.id === id ? { ...item, done: !item.done } : item) });
  const removeActivity = (id: string) => updateTrip({ ...trip, activities: activities.filter(item => item.id !== id) });
  return <article className={"trip-card trip-workspace " + (trip.status === "completed" ? "trip-completed" : "")}>
    <div className="trip-card-icon"><Backpack/></div><div className="trip-card-main">
      <div className="trip-card-title"><h3>{trip.title}</h3><span className={trip.status === "completed" ? "status-done" : "status-planning"}>{trip.status === "completed" ? "انجام‌شده" : "در برنامه"}</span></div>
      <div className="trip-meta-chips"><span><Tent size={13}/>{tripTypeLabels[trip.tripType]}</span><span><CarFront size={13}/>{transportLabels[trip.transportMode]}</span><span><Users size={13}/>{trip.travelersCount} نفر</span></div>
      {destination && <small className="trip-destination"><MapPin size={14}/>{destination.name} · {destination.province}</small>}
      {(trip.startDate || trip.endDate) && <small className="trip-dates"><CalendarDays size={14}/>{trip.startDate || "تاریخ شروع تعیین نشده"}{trip.endDate ? " تا " + trip.endDate : ""}</small>}
      {trip.notes && <p>{trip.notes}</p>}
      <div className="trip-card-actions"><button type="button" onClick={changeStatus}><CheckCircle2 size={15}/>{trip.status === "completed" ? "بازگرداندن به برنامه" : "علامت‌گذاری انجام‌شده"}</button><button type="button" className="delete-trip" onClick={removeTrip}><Trash2 size={15}/>حذف</button></div>
      <details className="trip-detail-panel">
        <summary><span><ListChecks size={17}/> برنامه بازدید و جابه‌جایی و مدیریت مالی <small>{activities.length} فعالیت</small></span><ChevronDown size={17}/></summary>
        <div className="trip-detail-content">
          <section className="trip-budget-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">داشبورد مالی سفر</span><b>برآورد هزینه‌ها</b></div><Wallet size={20}/></div>
            <div className="trip-budget-metrics">
              <div><small>بودجه هدف</small><strong>{trip.budgetToman !== null ? toman(trip.budgetToman) : "تعیین نشده"}</strong></div>
              <div><small>هزینه کل ثبت‌شده</small><strong>{toman(estimatedCost)}</strong></div>
              <div><small>هزینه‌های پرداخت‌شده</small><strong>{toman(paidCost)}</strong></div>
              <div><small>بودجه باقی‌مانده</small><strong className={trip.budgetToman !== null && budgetLeft < 0 ? "over-budget" : ""}>{trip.budgetToman !== null ? toman(budgetLeft) : "—"}</strong></div>
              <div><small>پیشرفت اجرا</small><strong>{activities.length ? Math.round(completed / activities.length * 100) + "٪" : "۰٪"}</strong></div>
            </div>
            {trip.budgetToman !== null && <div className="trip-budget-progress"><span className={budgetRatio >= 100 ? "over" : ""} style={{ width: budgetRatio + "%" }}/></div>}
            {trip.budgetToman !== null && budgetLeft < 0 && <p className="trip-budget-warning">هزینه‌های برنامه‌ریزی‌شده از بودجه هدف بیشتر شده است؛ بودجه یا برنامه را بازبینی کن.</p>}
            {trip.budgetToman !== null && <small className="trip-budget-per-person">سهم بودجه هر نفر: {toman(Math.round(trip.budgetToman / Math.max(1, trip.travelersCount)))}</small>}
            <form className="trip-expense-form" onSubmit={addExpense}>
              <label><span>دسته هزینه</span><select value={expenseCategory} onChange={event => setExpenseCategory(event.target.value)}>{expenseCategories.map(item => <option key={item}>{item}</option>)}</select></label>
              <label><span>مبلغ (تومان)</span><input inputMode="numeric" value={expenseAmount} onChange={event => setExpenseAmount(event.target.value)} placeholder="مثلاً ۲۵۰۰۰۰" required/></label>
              <label className="trip-expense-note"><span>شرح هزینه</span><input value={expenseNote} onChange={event => setExpenseNote(event.target.value)} maxLength={240} placeholder="مثلاً سوخت مسیر رفت"/></label>
              <button type="submit" className="primary"><Plus size={15}/>ثبت هزینه</button>
            </form>
            {expenses.length > 0 ? <div className="trip-expense-list">{expenses.map(item => <div className="trip-expense-row" key={item.id}>
              <label><input type="checkbox" checked={item.paid} onChange={event => updateExpense(item.id, { paid: event.target.checked })}/><span><b>{item.category}</b><small>{item.note || "بدون شرح"}</small></span></label>
              <strong>{toman(item.amountToman)}</strong><button type="button" aria-label="حذف هزینه" onClick={() => removeExpense(item.id)}><X size={15}/></button>
            </div>)}</div> : <p className="trip-detail-empty">هنوز هزینه مستقلی ثبت نشده است؛ می‌توانی هزینه‌ها را جدا از فعالیت‌ها ثبت کنی.</p>}

            <small className="trip-budget-note">این مبالغ برآورد ثبت‌شده برای فعالیت‌ها هستند و به معنی پرداخت واقعی نیستند.</small>
          </section>
          <section className="trip-itinerary-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">زمان‌بندی روزانه</span><b>فعالیت‌ها و توقف‌های سفر</b></div><Clock3 size={20}/></div>
            <form className="trip-activity-form" onSubmit={addActivity}>
              <label className="trip-activity-title"><span>عنوان فعالیت *</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} placeholder="مثلاً حرکت به سمت آبشار" required/></label>
              <label><span>تاریخ</span><input type="date" value={activityDate} min={trip.startDate || undefined} max={trip.endDate || undefined} onChange={event => setActivityDate(event.target.value)} required/></label>
              <label><span>ساعت</span><input type="time" value={activityTime} onChange={event => setActivityTime(event.target.value)}/></label>
              <label><span>نوع فعالیت</span><select value={activityKind} onChange={event => setActivityKind(event.target.value as TripActivity["kind"])}>{Object.entries(activityLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <label><span>هزینه برآوردی (تومان)</span><input inputMode="numeric" value={cost} onChange={event => setCost(event.target.value)} placeholder="۰ اگر رایگان است"/></label>
              <label className="trip-activity-location"><span>مکان / توقف</span><input value={activityLocation} onChange={event => setActivityLocation(event.target.value)} maxLength={180} placeholder="نام محل یا نشانی"/></label>
              <label className="trip-activity-notes"><span>یادداشت اجرایی</span><input value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} placeholder="رزرو، شماره تماس یا وسیله لازم"/></label>
              <button type="submit" className="primary"><Plus size={15}/>افزودن فعالیت</button>
            </form>
            {days.length ? <div className="trip-agenda">{days.map(day => <section key={day} className="trip-agenda-day">
              <h4><CalendarDays size={15}/>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "full" }).format(new Date(day + "T12:00:00"))}</h4>
              {activities.filter(item => item.date === day).map(item => <div className={"trip-agenda-item " + (item.done ? "is-done" : "")} key={item.id}>
                <label className="trip-agenda-check"><input type="checkbox" checked={item.done} onChange={() => toggleActivity(item.id)}/></label>
                <time>{item.time || "—"}</time><div><b>{item.title}</b><small>{activityLabels[item.kind]}{item.location ? " · " + item.location : ""}</small>{item.notes && <p>{item.notes}</p>}</div>
                {item.cost > 0 && <strong>{toman(item.cost)}</strong>}<button type="button" aria-label="حذف فعالیت" onClick={() => removeActivity(item.id)}><X size={15}/></button>
              </div>)}
            </section>)}</div> : <p className="trip-detail-empty">هنوز فعالیتی ثبت نشده؛ با افزودن توقف‌ها، برنامه روزانه و برآورد هزینه سفر شکل می‌گیرد.</p>}
          </section>
        </div>
      </details>
    </div>
  </article>;
}

export function TripPlannerPage(props: {
  plannerCloudUserId: string | null; plannerCloudReady: boolean; plannerSyncBusy: boolean; plannerSyncNotice: string;
  openAccount: () => void; retrySync: () => void; exportBackup: () => void; importBackup: () => void;
  packingItems: PackingItem[]; packingCategories: string[]; packingTitle: string; setPackingTitle: (value: string) => void;
  packingCategory: string; setPackingCategory: (value: string) => void;
  addPackingItem: (event: FormEvent<HTMLFormElement>) => void; togglePackingItem: (id: string) => void;
  deletePackingItem: (id: string) => void; resetPackingChecks: () => void;
  trips: TripPlan[]; tripTitle: string; setTripTitle: (value: string) => void;
  tripDestination: string; setTripDestination: (value: string) => void;
  tripStart: string; setTripStart: (value: string) => void; tripEnd: string; setTripEnd: (value: string) => void;
  tripNotes: string; setTripNotes: (value: string) => void;
  tripType: TripPlan["tripType"]; setTripType: (value: TripPlan["tripType"]) => void;
  transportMode: TripPlan["transportMode"]; setTransportMode: (value: TripPlan["transportMode"]) => void;
  travelersCount: string; setTravelersCount: (value: string) => void;
  budgetToman: string; setBudgetToman: (value: string) => void;
  publicDestinations: Destination[]; createTrip: (event: FormEvent<HTMLFormElement>) => void;
  updateTrip: (trip: TripPlan) => void; changeTripStatus: (id: string) => void; deleteTrip: (id: string) => void;
  savedCount: number; savedContent: ReactNode; goTourism: () => void;
}) {
  const p = props;
  const checkedCount = p.packingItems.filter(item => item.checked).length;
  const progress = p.packingItems.length ? Math.round(checkedCount / p.packingItems.length * 100) : 0;
  return <>
    <PageTitle eyebrow="برنامه‌ریز تخصصی سفر" title="سفرهای من" desc="از آماده‌سازی وسایل تا زمان‌بندی روزانه، مدیریت توقف‌ها و کنترل بودجه؛ پرونده اجرایی هر سفر را یک‌جا بساز."/>
    <div className="planner-sync-status" role="status"><span className={p.plannerCloudUserId && p.plannerCloudReady ? "connected" : ""}>{p.plannerSyncBusy ? "در حال همگام‌سازی…" : p.plannerSyncNotice}</span>{!p.plannerCloudUserId && <button type="button" className="textbtn" onClick={p.openAccount}>ورود برای همگام‌سازی <ArrowLeft size={14}/></button>}{p.plannerCloudUserId && !p.plannerCloudReady && <button type="button" className="textbtn" onClick={p.retrySync}>تلاش مجدد <ArrowLeft size={14}/></button>}</div>
    <section className="backup-tools" aria-label="پشتیبان اطلاعات سفر"><div><b>پشتیبان اطلاعات شخصی</b><small>پرونده‌ها، زمان‌بندی روزانه، برآورد هزینه‌ها و چک‌لیست را برای انتقال به دستگاه دیگر نگه دار.</small></div>
      <div className="backup-actions"><button type="button" className="secondary-action" onClick={p.exportBackup}><Download size={16}/>دانلود پشتیبان</button><button type="button" className="secondary-action" onClick={p.importBackup}><Upload size={16}/>بازیابی پشتیبان</button></div>
    </section>
    <section className="packing-panel" aria-label="چک‌لیست آماده سفر">
      <div className="packing-header"><div><span className="eyebrow">قبل از حرکت</span><h2>چک‌لیست سفر</h2><p>وسایل و کارهای مهم را علامت بزن و موردهای مخصوص سفر خودت را اضافه کن.</p></div>
        <div className="packing-progress"><b>{checkedCount} / {p.packingItems.length}</b><small>{p.packingItems.length ? progress + "٪ آماده سفر" : "هنوز موردی ثبت نشده"}</small><div className="progress-track" role="progressbar" aria-label="پیشرفت آماده‌سازی سفر" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: progress + "%" }}/></div></div>
      </div>
      <form className="packing-add" onSubmit={p.addPackingItem}><input aria-label="مورد جدید چک‌لیست" value={p.packingTitle} onChange={event => p.setPackingTitle(event.target.value)} maxLength={80} placeholder="یک وسیله یا کار جدید بنویس..." required/><select aria-label="دسته‌بندی چک‌لیست" value={p.packingCategory} onChange={event => p.setPackingCategory(event.target.value)}>{p.packingCategories.map(category => <option key={category}>{category}</option>)}</select><button type="submit" className="primary"><Plus size={16}/>افزودن</button></form>
      <div className="packing-groups">{p.packingCategories.map(category => {
        const items = p.packingItems.filter(item => item.category === category);
        if (!items.length) return null;
        return <section className="packing-group" key={category}><h3>{category}<span>{items.filter(item => item.checked).length}/{items.length}</span></h3><div>{items.map(item => <div className={"packing-item " + (item.checked ? "packing-checked" : "")} key={item.id}><label><input type="checkbox" checked={item.checked} onChange={() => p.togglePackingItem(item.id)}/><span>{item.title}</span></label><button type="button" aria-label={"حذف " + item.title} onClick={() => p.deletePackingItem(item.id)}><X size={15}/></button></div>)}</div></section>;
      })}{p.packingItems.length === 0 && <div className="packing-empty">چک‌لیست خالی است؛ اولین مورد را اضافه کن.</div>}</div>
      <div className="packing-footer"><small>این فهرست در همین مرورگر ذخیره می‌شود و در فایل پشتیبان سفر هم قرار می‌گیرد.</small><button type="button" onClick={p.resetPackingChecks}>پاک‌کردن همه تیک‌ها</button></div>
    </section>
    <form className="tripform tripform-advanced" onSubmit={p.createTrip}>
      <div className="tripform-heading"><Route/><div><b>ساخت پرونده سفر</b><small>نوع سفر، وسیله جابه‌جایی، تعداد هم‌سفران و بودجه اولیه را ثبت کن.</small></div></div>
      <label className="field-wide"><span>عنوان سفر *</span><input required maxLength={80} value={p.tripTitle} onChange={event => p.setTripTitle(event.target.value)} placeholder="مثلاً سفر سه‌روزه به جنگل‌های شمال"/></label>
      <label><span>مقصد</span><select value={p.tripDestination} onChange={event => p.setTripDestination(event.target.value)}><option value="">هنوز انتخاب نکرده‌ام</option>{p.publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
      <label><span>نوع سفر</span><select value={p.tripType} onChange={event => p.setTripType(event.target.value as TripPlan["tripType"])}>{Object.entries(tripTypeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label><span>وسیله جابه‌جایی</span><select value={p.transportMode} onChange={event => p.setTransportMode(event.target.value as TripPlan["transportMode"])}>{Object.entries(transportLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label><span>تعداد هم‌سفران</span><input type="number" min="1" max="100" step="1" value={p.travelersCount} onChange={event => p.setTravelersCount(event.target.value)} required/></label>
      <label><span>تاریخ شروع</span><input type="date" min={localDate()} value={p.tripStart} onChange={event => p.setTripStart(event.target.value)}/></label>
      <label><span>تاریخ پایان</span><input type="date" min={p.tripStart || localDate()} value={p.tripEnd} onChange={event => p.setTripEnd(event.target.value)}/></label>
      <label><span>بودجه کل (تومان)</span><input inputMode="numeric" value={p.budgetToman} onChange={event => p.setBudgetToman(event.target.value)} placeholder="مثلاً ۱۵۰۰۰۰۰۰"/></label>
      <label className="field-wide"><span>ملاحظات، رزروها و نکات ایمنی</span><textarea rows={3} maxLength={2000} value={p.tripNotes} onChange={event => p.setTripNotes(event.target.value)} placeholder="شرایط مسیر، محدودیت‌ها، رزروها، نکات آب‌وهوا و موارد مهم..."/></label>
      <div className="tripform-actions"><small>اطلاعات در دستگاه ذخیره و در صورت ورود به حساب همگام‌سازی می‌شود.</small><button className="primary" type="submit">ساخت پرونده سفر <Plus size={17}/></button></div>
    </form>
    <div className="sectionhead trips-head"><div><span className="eyebrow">پرونده‌های شخصی</span><h2>فهرست سفرها <span className="count-pill">{p.trips.length}</span></h2></div></div>
    {p.trips.length ? <div className="triplist">{p.trips.map(trip => <TripWorkspace key={trip.id} trip={trip} updateTrip={p.updateTrip} changeStatus={() => p.changeTripStatus(trip.id)} removeTrip={() => p.deleteTrip(trip.id)} destination={p.publicDestinations.find(item => item.id === trip.destinationId)}/>)}</div> : <div className="empty"><Backpack/><b>هنوز برنامه سفری نداری</b><span>اولین سفر را با فرم بالا بساز یا از صفحه مقصدها یک مکان را انتخاب کن.</span></div>}
    <div className="sectionhead saved-head"><div><span className="eyebrow">برای بعداً نگه داشته‌ای</span><h2>مقصدهای ذخیره‌شده <span className="count-pill">{p.savedCount}</span></h2></div><button className="textbtn" onClick={p.goTourism}>کشف مقصدها <ArrowLeft size={16}/></button></div>
    {p.savedCount > 0 ? p.savedContent : <div className="saved-empty"><BookmarkCheck/><span>هنوز مقصدی ذخیره نکرده‌ای.</span><button className="textbtn" onClick={p.goTourism}>دیدن مقصدها</button></div>}
  </>;
}
