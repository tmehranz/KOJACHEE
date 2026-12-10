import { useState, type ReactNode, type FormEvent } from "react";
import { ArrowLeft, Backpack, BookmarkCheck, CalendarDays, CheckCircle2, Download, MapPin, Plus, Route, Trash2, Upload, X, Wallet, Clock3, Users, CarFront, Tent, ChevronDown, ListChecks, BedDouble, CircleCheck } from "lucide-react";
import { toman } from "../data";
import type { PlannerTrip, PlannerPackingItem, TripActivity } from "../lib/planner-sync";

export type TripPlan = PlannerTrip;
export type PackingItem = PlannerPackingItem;
type Destination = { id: number; name: string; province: string };

function localDate(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function activityId(): string { return "activity-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8); }
function PageTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return <div className="pagetitle"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
}
const activityCategories = ["بازدید و تفریح", "حمل‌ونقل و سوخت", "خوراک", "اقامت", "خرید و تجهیزات", "سایر"];

function TripWorkspace({ trip, destination, changeStatus, removeTrip, addActivity, toggleActivity, deleteActivity }: {
  trip: TripPlan; destination?: Destination; changeStatus: () => void; removeTrip: () => void;
  addActivity: (activity: Omit<TripActivity, "id" | "done">) => void;
  toggleActivity: (id: string) => void; deleteActivity: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(trip.startDate || localDate());
  const [time, setTime] = useState("09:00");
  const [category, setCategory] = useState(activityCategories[0]);
  const [cost, setCost] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const activities = trip.itinerary || [];
  const estimatedCost = activities.reduce((sum, item) => sum + item.cost, 0);
  const completed = activities.filter(item => item.done).length;
  const budgetLeft = trip.estimatedBudget - estimatedCost;
  const budgetRatio = trip.estimatedBudget > 0 ? Math.min(100, Math.round(estimatedCost / trip.estimatedBudget * 100)) : 0;
  const days = Array.from(new Set(activities.map(item => item.date))).sort();
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const amount = cost.trim() ? Number(cost.replace(/[٬,،\\s]/g, "")) : 0;
    if (!cleanTitle || !/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000_000_000) return;
    if (trip.startDate && date < trip.startDate || trip.endDate && date > trip.endDate) return;
    addActivity({ title: cleanTitle, date, time, cost: amount, category, notes: notes.trim().slice(0, 500), location: location.trim().slice(0, 180) });
    setTitle(""); setCost(""); setLocation(""); setNotes("");
  };
  return <article className={"trip-card trip-workspace " + (trip.status === "completed" ? "trip-completed" : "")}>
    <div className="trip-card-icon"><Backpack/></div>
    <div className="trip-card-main">
      <div className="trip-card-title"><h3>{trip.title}</h3><span className={trip.status === "completed" ? "status-done" : "status-planning"}>{trip.status === "completed" ? "انجام‌شده" : "در برنامه"}</span></div>
      <div className="trip-meta-chips"><span><Tent size={13}/>{trip.transport || "وسیله مشخص نشده"}</span><span><Users size={13}/>{trip.travelersCount} نفر</span>{trip.accommodation && <span><BedDouble size={13}/>{trip.accommodation}</span>}</div>
      {destination && <small className="trip-destination"><MapPin size={14}/>{destination.name} · {destination.province}</small>}
      {(trip.startDate || trip.endDate) && <small className="trip-dates"><CalendarDays size={14}/>{trip.startDate || "تاریخ شروع تعیین نشده"}{trip.endDate ? " تا " + trip.endDate : ""}</small>}
      {trip.notes && <p>{trip.notes}</p>}
      <div className="trip-card-actions"><button type="button" onClick={changeStatus}><CheckCircle2 size={15}/>{trip.status === "completed" ? "بازگرداندن به برنامه" : "علامت‌گذاری انجام‌شده"}</button><button type="button" className="delete-trip" onClick={removeTrip}><Trash2 size={15}/>حذف</button></div>
      <details className="trip-detail-panel">
        <summary><span><ListChecks size={17}/> برنامه روزانه و کنترل هزینه‌ها <small>{activities.length} فعالیت</small></span><ChevronDown size={17}/></summary>
        <div className="trip-detail-content">
          <section className="trip-budget-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">داشبورد مالی سفر</span><b>بودجه و هزینه‌های برنامه‌ریزی‌شده</b></div><Wallet size={20}/></div>
            <div className="trip-budget-metrics">
              <div><small>بودجه کل</small><strong>{trip.estimatedBudget > 0 ? toman(trip.estimatedBudget) : "تعیین نشده"}</strong></div>
              <div><small>هزینه‌های ثبت‌شده</small><strong>{toman(estimatedCost)}</strong></div>
              <div><small>بودجه باقی‌مانده</small><strong className={trip.estimatedBudget > 0 && budgetLeft < 0 ? "over-budget" : ""}>{trip.estimatedBudget > 0 ? toman(budgetLeft) : "—"}</strong></div>
              <div><small>پیشرفت برنامه</small><strong>{activities.length ? Math.round(completed / activities.length * 100) + "٪" : "۰٪"}</strong></div>
            </div>
            {trip.estimatedBudget > 0 && <div className="trip-budget-progress"><span className={budgetRatio >= 100 ? "over" : ""} style={{ width: budgetRatio + "%" }}/></div>}
            {trip.estimatedBudget > 0 && budgetLeft < 0 && <p className="trip-budget-warning">برآورد فعلی از بودجه تعیین‌شده بیشتر شده است؛ هزینه‌ها یا بودجه سفر را بازبینی کن.</p>}
            <small className="trip-budget-note">مبالغ این بخش برآورد هزینه فعالیت‌ها هستند، نه تراکنش بانکی یا پرداخت تأییدشده.</small>
          </section>
          <section className="trip-itinerary-panel">
            <div className="trip-budget-head"><div><span className="eyebrow">برنامه‌ریزی مرحله‌ای</span><b>فعالیت‌ها و توقف‌های سفر</b></div><Clock3 size={20}/></div>
            <form className="trip-activity-form" onSubmit={add}>
              <label className="trip-activity-title"><span>عنوان فعالیت *</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} placeholder="مثلاً حرکت به سمت آبشار" required/></label>
              <label><span>تاریخ</span><input type="date" value={date} min={trip.startDate || undefined} max={trip.endDate || undefined} onChange={event => setDate(event.target.value)} required/></label>
              <label><span>ساعت</span><input type="time" value={time} onChange={event => setTime(event.target.value)}/></label>
              <label><span>دسته‌بندی</span><select value={category} onChange={event => setCategory(event.target.value)}>{activityCategories.map(item => <option key={item}>{item}</option>)}</select></label>
              <label><span>هزینه برآوردی (تومان)</span><input inputMode="numeric" value={cost} onChange={event => setCost(event.target.value)} placeholder="۰ اگر رایگان است"/></label>
              <label className="trip-activity-location"><span>مکان / توقف</span><input value={location} onChange={event => setLocation(event.target.value)} maxLength={180} placeholder="نام محل یا نشانی"/></label>
              <label className="trip-activity-notes"><span>یادداشت اجرایی</span><input value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} placeholder="رزرو، شماره تماس، وسایل لازم یا نکته مسیر"/></label>
              <button type="submit" className="primary"><Plus size={15}/>افزودن فعالیت</button>
            </form>
            {days.length > 0 ? <div className="trip-agenda">{days.map(day => <section key={day} className="trip-agenda-day">
              <h4><CalendarDays size={15}/>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "full" }).format(new Date(day + "T12:00:00"))}</h4>
              {activities.filter(item => item.date === day).map(item => <div className={"trip-agenda-item " + (item.done ? "is-done" : "")} key={item.id}>
                <label className="trip-agenda-check"><input type="checkbox" checked={item.done} onChange={() => toggleActivity(item.id)}/></label>
                <time>{item.time || "—"}</time>
                <div><b>{item.title}</b><small>{item.category}{item.location ? " · " + item.location : ""}</small>{item.notes && <p>{item.notes}</p>}</div>
                {item.cost > 0 && <strong>{toman(item.cost)}</strong>}
                <button type="button" aria-label="حذف فعالیت" onClick={() => deleteActivity(item.id)}><X size={15}/></button>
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
  tripNotes: string; setTripNotes: (value: string) => void; tripBudget: string; setTripBudget: (value: string) => void;
  tripTransport: string; setTripTransport: (value: string) => void; tripAccommodation: string; setTripAccommodation: (value: string) => void;
  tripTravelers: string; setTripTravelers: (value: string) => void;
  publicDestinations: Destination[]; createTrip: (event: FormEvent<HTMLFormElement>) => void;
  addTripActivity: (tripId: string, activity: Omit<TripActivity, "id" | "done">) => void;
  toggleTripActivity: (tripId: string, activityId: string) => void; deleteTripActivity: (tripId: string, activityId: string) => void;
  changeTripStatus: (id: string) => void; deleteTrip: (id: string) => void;
  savedCount: number; savedContent: ReactNode; goTourism: () => void;
}) {
  const p = props;
  const checkedCount = p.packingItems.filter(item => item.checked).length;
  const progress = p.packingItems.length ? Math.round(checkedCount / p.packingItems.length * 100) : 0;
  return <>
    <PageTitle eyebrow="برنامه‌ریز حرفه‌ای سفر" title="سفرهای من" desc="از آماده‌سازی وسایل تا زمان‌بندی توقف‌ها، برآورد هزینه و هماهنگی اقامت؛ پرونده اجرایی هر سفر را یک‌جا بساز."/>
    <div className="planner-sync-status" role="status"><span className={p.plannerCloudUserId && p.plannerCloudReady ? "connected" : ""}>{p.plannerSyncBusy ? "در حال همگام‌سازی…" : p.plannerSyncNotice}</span>{!p.plannerCloudUserId && <button type="button" className="textbtn" onClick={p.openAccount}>ورود برای همگام‌سازی <ArrowLeft size={14}/></button>}{p.plannerCloudUserId && !p.plannerCloudReady && <button type="button" className="textbtn" onClick={p.retrySync}>تلاش مجدد <ArrowLeft size={14}/></button>}</div>
    <section className="backup-tools" aria-label="پشتیبان اطلاعات سفر"><div><b>پشتیبان اطلاعات شخصی</b><small>برنامه‌ها، زمان‌بندی روزانه، هزینه‌ها و چک‌لیست را برای انتقال به دستگاه دیگر نگه دار.</small></div>
      <div className="backup-actions"><button type="button" className="secondary-action" onClick={p.exportBackup}><Download size={16}/>دانلود پشتیبان</button><button type="button" className="secondary-action" onClick={p.importBackup}><Upload size={16}/>بازیابی پشتیبان</button></div>
    </section>
    <section className="packing-panel" aria-label="چک‌لیست آماده سفر">
      <div className="packing-header"><div><span className="eyebrow">قبل از حرکت</span><h2>چک‌لیست سفر</h2><p>وسایل و کارهای مهم را علامت بزن و موردهای مخصوص سفر خودت را اضافه کن.</p></div>
        <div className="packing-progress"><b>{checkedCount} / {p.packingItems.length}</b><small>{p.packingItems.length ? progress + "٪ آماده سفر" : "هنوز موردی ثبت نشده"}</small><div className="progress-track" role="progressbar" aria-label="پیشرفت آماده‌سازی سفر" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: progress + "%" }}/></div></div>
      </div>
      <form className="packing-add" onSubmit={p.addPackingItem}>
        <input aria-label="مورد جدید چک‌لیست" value={p.packingTitle} onChange={event => p.setPackingTitle(event.target.value)} maxLength={80} placeholder="یک وسیله یا کار جدید بنویس..." required/>
        <select aria-label="دسته‌بندی چک‌لیست" value={p.packingCategory} onChange={event => p.setPackingCategory(event.target.value)}>{p.packingCategories.map(category => <option key={category}>{category}</option>)}</select>
        <button type="submit" className="primary"><Plus size={16}/>افزودن</button>
      </form>
      <div className="packing-groups">{p.packingCategories.map(category => {
        const items = p.packingItems.filter(item => item.category === category);
        if (!items.length) return null;
        return <section className="packing-group" key={category}><h3>{category}<span>{items.filter(item => item.checked).length}/{items.length}</span></h3>
          <div>{items.map(item => <div className={"packing-item " + (item.checked ? "packing-checked" : "")} key={item.id}><label><input type="checkbox" checked={item.checked} onChange={() => p.togglePackingItem(item.id)}/><span>{item.title}</span></label><button type="button" aria-label={"حذف " + item.title} onClick={() => p.deletePackingItem(item.id)}><X size={15}/></button></div>)}</div>
        </section>;
      })}{p.packingItems.length === 0 && <div className="packing-empty">چک‌لیست خالی است؛ اولین مورد را اضافه کن.</div>}</div>
      <div className="packing-footer"><small>این فهرست در همین مرورگر ذخیره می‌شود و در فایل پشتیبان سفر هم قرار می‌گیرد.</small><button type="button" onClick={p.resetPackingChecks}>پاک‌کردن همه تیک‌ها</button></div>
    </section>
    <form className="tripform tripform-advanced" onSubmit={p.createTrip}>
      <div className="tripform-heading"><Route/><div><b>ساخت پرونده سفر</b><small>اطلاعات پایه و محدودیت‌های اجرایی سفر را پیش از ساخت ثبت کن.</small></div></div>
      <label className="field-wide"><span>عنوان سفر *</span><input required maxLength={80} value={p.tripTitle} onChange={event => p.setTripTitle(event.target.value)} placeholder="مثلاً سفر سه‌روزه به جنگل‌های شمال"/></label>
      <label><span>مقصد</span><select value={p.tripDestination} onChange={event => p.setTripDestination(event.target.value)}><option value="">هنوز انتخاب نکرده‌ام</option>{p.publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
      <label><span>وسیله جابه‌جایی</span><select value={p.tripTransport} onChange={event => p.setTripTransport(event.target.value)}><option>خودروی شخصی</option><option>موتورسیکلت</option><option>اتوبوس و حمل‌ونقل عمومی</option><option>قطار</option><option>هواپیما</option><option>پیاده‌روی</option><option>ترکیبی</option></select></label>
      <label><span>تعداد هم‌سفران</span><input type="number" min="1" max="100" step="1" value={p.tripTravelers} onChange={event => p.setTripTravelers(event.target.value)} required/></label>
      <label><span>محل اقامت / کمپ</span><input maxLength={180} value={p.tripAccommodation} onChange={event => p.setTripAccommodation(event.target.value)} placeholder="مثلاً کمپ مجاز، هتل یا اقامتگاه"/></label>
      <label><span>تاریخ شروع</span><input type="date" min={localDate()} value={p.tripStart} onChange={event => p.setTripStart(event.target.value)}/></label>
      <label><span>تاریخ پایان</span><input type="date" min={p.tripStart || localDate()} value={p.tripEnd} onChange={event => p.setTripEnd(event.target.value)}/></label>
      <label><span>بودجه کل (تومان)</span><input inputMode="numeric" value={p.tripBudget} onChange={event => p.setTripBudget(event.target.value)} placeholder="مثلاً ۱۵۰۰۰۰۰۰"/></label>
      <label className="field-wide"><span>ملاحظات، رزروها و نکات ایمنی</span><textarea rows={3} maxLength={2000} value={p.tripNotes} onChange={event => p.setTripNotes(event.target.value)} placeholder="شرایط مسیر، محدودیت‌ها، رزروها، نکات آب‌وهوا و موارد مهم..."/></label>
      <div className="tripform-actions"><small>اطلاعات در دستگاه ذخیره و در صورت ورود به حساب همگام‌سازی می‌شود.</small><button className="primary" type="submit">ساخت پرونده سفر <Plus size={17}/></button></div>
    </form>
    <div className="sectionhead trips-head"><div><span className="eyebrow">پرونده‌های شخصی</span><h2>فهرست سفرها <span className="count-pill">{p.trips.length}</span></h2></div></div>
    {p.trips.length > 0 ? <div className="triplist">{p.trips.map(trip => <TripWorkspace key={trip.id} trip={trip} destination={p.publicDestinations.find(item => item.id === trip.destinationId)} changeStatus={() => p.changeTripStatus(trip.id)} removeTrip={() => p.deleteTrip(trip.id)} addActivity={activity => p.addTripActivity(trip.id, activity)} toggleActivity={id => p.toggleTripActivity(trip.id, id)} deleteActivity={id => p.deleteTripActivity(trip.id, id)}/>)}</div> : <div className="empty"><Backpack/><b>هنوز برنامه سفری نداری</b><span>اولین سفر را با فرم بالا بساز یا از صفحه مقصدها یک مکان را انتخاب کن.</span></div>}
    <div className="sectionhead saved-head"><div><span className="eyebrow">برای بعداً نگه داشته‌ای</span><h2>مقصدهای ذخیره‌شده <span className="count-pill">{p.savedCount}</span></h2></div><button className="textbtn" onClick={p.goTourism}>کشف مقصدها <ArrowLeft size={16}/></button></div>
    {p.savedCount > 0 ? p.savedContent : <div className="saved-empty"><BookmarkCheck/><span>هنوز مقصدی ذخیره نکرده‌ای.</span><button className="textbtn" onClick={p.goTourism}>دیدن مقصدها</button></div>}
  </>;
}
