import { useState, type Dispatch, type ReactNode, type SetStateAction, type FormEvent } from "react";
import { ArrowLeft, Backpack, BookmarkCheck, CalendarDays, CheckCircle2, Download, MapPin, Plus, Route, Trash2, Upload, X, Wallet, Clock3, CarFront, BedDouble, ListChecks, CircleDollarSign } from "lucide-react";
import { destinations, toman } from "../data";

export type TripActivity = {
  id: string; title: string; date: string; time: string; cost: number;
  category: string; notes: string; done: boolean;
};
export type TripPlan = {
  id: string; title: string; destinationId: number | null; startDate: string;
  endDate: string; notes: string; status: "planning" | "completed"; createdAt: string;
  estimatedBudget: number; transport: string; accommodation: string; itinerary: TripActivity[];
};
export type PackingItem = { id: string; title: string; category: string; checked: boolean };
type Destination = typeof destinations[number];

function localDate(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function persianDate(value: string): string {
  if (!value) return "تاریخ تعیین نشده";
  return new Date(value + "T12:00:00").toLocaleDateString("fa-IR", { weekday: "long", day: "numeric", month: "long" });
}
function PageTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return <div className="pagetitle"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>;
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
  tripBudget: string; setTripBudget: (value: string) => void; tripTransport: string; setTripTransport: (value: string) => void;
  tripAccommodation: string; setTripAccommodation: (value: string) => void;
  publicDestinations: Destination[]; createTrip: (event: FormEvent<HTMLFormElement>) => void;
  addTripActivity: (tripId: string, activity: Omit<TripActivity, "id" | "done">) => void;
  toggleTripActivity: (tripId: string, activityId: string) => void; deleteTripActivity: (tripId: string, activityId: string) => void;
  changeTripStatus: (id: string) => void; deleteTrip: (id: string) => void;
  savedCount: number; savedContent: ReactNode; goTourism: () => void;
}) {
  const p = props;
  const [activityTripId, setActivityTripId] = useState<string | null>(null);
  const [activityTitle, setActivityTitle] = useState("");
  const [activityDate, setActivityDate] = useState(localDate());
  const [activityTime, setActivityTime] = useState("");
  const [activityCost, setActivityCost] = useState("");
  const [activityCategory, setActivityCategory] = useState("بازدید");
  const [activityNotes, setActivityNotes] = useState("");
  const checkedCount = p.packingItems.filter(item => item.checked).length;
  const progress = p.packingItems.length ? Math.round(checkedCount / p.packingItems.length * 100) : 0;
  const submitActivity = (event: FormEvent<HTMLFormElement>, trip: TripPlan) => {
    event.preventDefault();
    const title = activityTitle.trim();
    const cost = Math.max(0, Math.round(Number(activityCost) || 0));
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(activityDate)) return;
    if (trip.startDate && activityDate < trip.startDate || trip.endDate && activityDate > trip.endDate) return;
    p.addTripActivity(trip.id, { title, date: activityDate, time: activityTime, cost, category: activityCategory, notes: activityNotes.trim() });
    setActivityTitle(""); setActivityTime(""); setActivityCost(""); setActivityNotes(""); setActivityTripId(null);
  };
  return <>
    <PageTitle eyebrow="برنامه‌ریز شخصی" title="سفرهای من" desc="از ثبت ایده تا زمان‌بندی روزانه، مدیریت هزینه‌ها و آماده‌سازی وسایل؛ همه جزئیات سفر را یک‌جا مدیریت کن."/>
    <div className="planner-sync-status" role="status"><span className={p.plannerCloudUserId && p.plannerCloudReady ? "connected" : ""}>{p.plannerSyncBusy ? "در حال همگام‌سازی…" : p.plannerSyncNotice}</span>{!p.plannerCloudUserId && <button type="button" className="textbtn" onClick={p.openAccount}>ورود برای همگام‌سازی <ArrowLeft size={14}/></button>}{p.plannerCloudUserId && !p.plannerCloudReady && <button type="button" className="textbtn" onClick={p.retrySync}>تلاش مجدد <ArrowLeft size={14}/></button>}</div>
    <section className="backup-tools" aria-label="پشتیبان اطلاعات سفر"><div><b>پشتیبان اطلاعات شخصی</b><small>برنامه‌ها، زمان‌بندی روزانه، هزینه‌ها و مقصدهای ذخیره‌شده را برای انتقال به دستگاه دیگر نگه دار.</small></div><div className="backup-actions"><button type="button" className="secondary-action" onClick={p.exportBackup}><Download size={16}/>دانلود پشتیبان</button><button type="button" className="secondary-action" onClick={p.importBackup}><Upload size={16}/>بازیابی پشتیبان</button></div></section>
    <section className="packing-panel" aria-label="چک‌لیست آماده سفر">
      <div className="packing-header"><div><span className="eyebrow">قبل از حرکت</span><h2>چک‌لیست سفر</h2><p>وسایل و کارهای مهم را علامت بزن و موردهای مخصوص سفر خودت را اضافه کن.</p></div><div className="packing-progress"><b>{checkedCount} / {p.packingItems.length}</b><small>{p.packingItems.length ? progress + "٪ آماده سفر" : "هنوز موردی ثبت نشده"}</small><div className="progress-track" role="progressbar" aria-label="پیشرفت آماده‌سازی سفر" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: progress + "%" }}/></div></div></div>
      <form className="packing-add" onSubmit={p.addPackingItem}><input aria-label="مورد جدید چک‌لیست" value={p.packingTitle} onChange={event => p.setPackingTitle(event.target.value)} maxLength={80} placeholder="یک وسیله یا کار جدید بنویس..." required/><select aria-label="دسته‌بندی چک‌لیست" value={p.packingCategory} onChange={event => p.setPackingCategory(event.target.value)}>{p.packingCategories.map(category => <option key={category}>{category}</option>)}</select><button type="submit" className="primary"><Plus size={16}/>افزودن</button></form>
      <div className="packing-groups">{p.packingCategories.map(category => { const items = p.packingItems.filter(item => item.category === category); if (!items.length) return null; return <section className="packing-group" key={category}><h3>{category}<span>{items.filter(item => item.checked).length}/{items.length}</span></h3><div>{items.map(item => <div className={"packing-item " + (item.checked ? "packing-checked" : "")} key={item.id}><label><input type="checkbox" checked={item.checked} onChange={() => p.togglePackingItem(item.id)}/><span>{item.title}</span></label><button type="button" aria-label={"حذف " + item.title} onClick={() => p.deletePackingItem(item.id)}><X size={15}/></button></div>)}</div></section>; })}{p.packingItems.length === 0 && <div className="packing-empty">چک‌لیست خالی است؛ اولین مورد را اضافه کن.</div>}</div>
      <div className="packing-footer"><small>این فهرست در همین مرورگر ذخیره می‌شود و در فایل پشتیبان سفر هم قرار می‌گیرد.</small><button type="button" onClick={p.resetPackingChecks}>پاک‌کردن همه تیک‌ها</button></div>
    </section>
    <form className="tripform tripform-advanced" onSubmit={p.createTrip}>
      <div className="tripform-heading"><Route/><div><b>ساخت برنامه سفر</b><small>برای هر سفر می‌توانی برنامه روزانه و هزینه‌های جداگانه ثبت کنی.</small></div></div>
      <label className="field-wide"><span>عنوان سفر *</span><input required maxLength={80} value={p.tripTitle} onChange={event => p.setTripTitle(event.target.value)} placeholder="مثلاً سفر سه‌روزه به جنگل‌های شمال"/></label>
      <label><span>مقصد</span><select value={p.tripDestination} onChange={event => p.setTripDestination(event.target.value)}><option value="">هنوز انتخاب نکرده‌ام</option>{p.publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
      <label><span>تاریخ شروع</span><input type="date" min={localDate()} value={p.tripStart} onChange={event => p.setTripStart(event.target.value)}/></label>
      <label><span>تاریخ پایان</span><input type="date" min={p.tripStart || localDate()} value={p.tripEnd} onChange={event => p.setTripEnd(event.target.value)}/></label>
      <label><span>بودجه کل تخمینی (تومان)</span><input type="number" min="0" max="999999999999" step="1000" inputMode="numeric" value={p.tripBudget} onChange={event => p.setTripBudget(event.target.value)} placeholder="مثلاً ۱۵۰۰۰۰۰۰"/></label>
      <label><span>وسیله نقلیه</span><select value={p.tripTransport} onChange={event => p.setTripTransport(event.target.value)}>{["خودروی شخصی","خودروی آفرود","اتوبوس","قطار","هواپیما","موتورسیکلت","ترکیبی","سایر"].map(item => <option key={item}>{item}</option>)}</select></label>
      <label className="field-wide"><span>اقامتگاه / محل شب‌مانی</span><input maxLength={160} value={p.tripAccommodation} onChange={event => p.setTripAccommodation(event.target.value)} placeholder="مثلاً کمپ مجاز، اقامتگاه بوم‌گردی یا هتل"/></label>
      <label className="field-wide"><span>یادداشت‌ها و کارهای لازم</span><textarea rows={3} maxLength={600} value={p.tripNotes} onChange={event => p.setTripNotes(event.target.value)} placeholder="هم‌سفرها، مسیر، رزروها، نکته‌های ایمنی و کارهای قبل از حرکت..."/></label>
      <div className="tripform-actions"><small>اطلاعات در دستگاه ذخیره می‌شود و پس از ورود، با حساب کاربری همگام می‌شود.</small><button className="primary" type="submit">ساخت برنامه سفر <Plus size={17}/></button></div>
    </form>
    <div className="sectionhead trips-head"><div><span className="eyebrow">برنامه‌های شخصی</span><h2>سفرهای من <span className="count-pill">{p.trips.length}</span></h2></div></div>
    {p.trips.length > 0 ? <div className="triplist">{p.trips.map(trip => {
      const destination = p.publicDestinations.find(item => item.id === trip.destinationId);
      const activities = [...(trip.itinerary || [])].sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      const spent = activities.reduce((sum,item) => sum + (item.cost || 0), 0);
      const completedActivities = activities.filter(item => item.done).length;
      const budgetPercent = trip.estimatedBudget > 0 ? Math.min(100, Math.round(spent / trip.estimatedBudget * 100)) : 0;
      const isActivityFormOpen = activityTripId === trip.id;
      return <article className={"trip-card trip-card-advanced " + (trip.status === "completed" ? "trip-completed" : "")} key={trip.id}>
        <div className="trip-card-icon"><Backpack/></div><div className="trip-card-main">
          <div className="trip-card-title"><h3>{trip.title}</h3><span className={trip.status === "completed" ? "status-done" : "status-planning"}>{trip.status === "completed" ? "انجام‌شده" : "در برنامه"}</span></div>
          {destination && <small className="trip-destination"><MapPin size={14}/>{destination.name} · {destination.province}</small>}
          {(trip.startDate || trip.endDate) && <small className="trip-dates"><CalendarDays size={14}/>{trip.startDate || "تاریخ شروع تعیین نشده"}{trip.endDate ? " تا " + trip.endDate : ""}</small>}
          <div className="trip-meta-grid"><span><CarFront size={14}/>{trip.transport || "وسیله نقلیه تعیین نشده"}</span><span><BedDouble size={14}/>{trip.accommodation || "اقامتگاه تعیین نشده"}</span></div>
          {trip.notes && <p>{trip.notes}</p>}
          <section className="trip-budget-box"><div className="trip-budget-summary"><span><Wallet size={15}/>بودجه تخمینی: <b>{trip.estimatedBudget > 0 ? toman(trip.estimatedBudget) : "تعیین نشده"}</b></span><span><CircleDollarSign size={15}/>ثبت هزینه: <b>{toman(spent)}</b></span></div>{trip.estimatedBudget > 0 && <><div className="trip-budget-track" role="progressbar" aria-label={"درصد مصرف بودجه " + trip.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={budgetPercent}><span style={{width:budgetPercent+"%"}}/></div><small className={spent > trip.estimatedBudget ? "budget-over" : ""}>{spent > trip.estimatedBudget ? "بیش از بودجه: " + toman(spent-trip.estimatedBudget) : "مانده بودجه: " + toman(trip.estimatedBudget-spent)}</small></>}</section>
          <section className="trip-itinerary"><div className="trip-itinerary-head"><div><h4><ListChecks size={16}/>برنامه روزانه</h4><small>{activities.length} فعالیت · {completedActivities} انجام‌شده</small></div><button type="button" className="secondary-action" onClick={() => { setActivityTripId(isActivityFormOpen ? null : trip.id); setActivityDate(trip.startDate || localDate()); }}>{isActivityFormOpen ? <X size={15}/> : <Plus size={15}/>}{isActivityFormOpen ? "بستن" : "افزودن برنامه"}</button></div>
            {isActivityFormOpen && <form className="trip-activity-form" onSubmit={event => submitActivity(event,trip)}>
              <label className="activity-title"><span>عنوان فعالیت *</span><input required maxLength={120} value={activityTitle} onChange={event=>setActivityTitle(event.target.value)} placeholder="مثلاً حرکت به سمت آبشار"/></label>
              <label><span>تاریخ</span><input type="date" required min={trip.startDate || undefined} max={trip.endDate || undefined} value={activityDate} onChange={event=>setActivityDate(event.target.value)}/></label>
              <label><span>ساعت</span><input type="time" value={activityTime} onChange={event=>setActivityTime(event.target.value)}/></label>
              <label><span>هزینه تخمینی (تومان)</span><input type="number" min="0" max="999999999999" step="1000" value={activityCost} onChange={event=>setActivityCost(event.target.value)} placeholder="۰"/></label>
              <label><span>نوع فعالیت</span><select value={activityCategory} onChange={event=>setActivityCategory(event.target.value)}>{["بازدید","حرکت و مسیر","غذا و استراحت","اقامت","تفریح و تجربه","خرید و خدمات","سایر"].map(item=><option key={item}>{item}</option>)}</select></label>
              <label className="activity-notes"><span>یادداشت</span><input maxLength={300} value={activityNotes} onChange={event=>setActivityNotes(event.target.value)} placeholder="آدرس، رزرو، نکته یا وسیله لازم"/></label>
              <button type="submit" className="primary"><Plus size={15}/>ثبت فعالیت</button>
            </form>}
            {activities.length ? <div className="trip-activity-list">{activities.map(activity=><article className={"trip-activity " +(activity.done?"activity-done":"")} key={activity.id}><label><input type="checkbox" checked={activity.done} onChange={()=>p.toggleTripActivity(trip.id,activity.id)}/><span className="activity-date">{persianDate(activity.date)}{activity.time && <small><Clock3 size={12}/>{activity.time}</small>}</span><span className="activity-main"><b>{activity.title}</b><small>{activity.category}{activity.notes ? " · "+activity.notes : ""}</small></span></label><span className="activity-cost">{activity.cost>0?toman(activity.cost):"—"}</span><button type="button" aria-label={"حذف "+activity.title} onClick={()=>p.deleteTripActivity(trip.id,activity.id)}><Trash2 size={14}/></button></article>)}</div> : <p className="trip-itinerary-empty">هنوز برنامه روزانه ثبت نشده؛ ساعت حرکت، بازدیدها، توقف‌ها و اقامت را به ترتیب اضافه کن.</p>}
          </section>
          <div className="trip-card-actions"><button type="button" onClick={() => p.changeTripStatus(trip.id)}><CheckCircle2 size={15}/>{trip.status === "completed" ? "بازگرداندن به برنامه" : "علامت‌گذاری انجام‌شده"}</button><button type="button" className="delete-trip" onClick={() => p.deleteTrip(trip.id)}><Trash2 size={15}/>حذف سفر</button></div>
        </div>
      </article>;
    })}</div> : <div className="empty"><Backpack/><b>هنوز برنامه سفری نداری</b><span>اولین سفر را با فرم بالا بساز یا از صفحه مقصدها یک مکان را انتخاب کن.</span></div>}
    <div className="sectionhead saved-head"><div><span className="eyebrow">برای بعداً نگه داشته‌ای</span><h2>مقصدهای ذخیره‌شده <span className="count-pill">{p.savedCount}</span></h2></div><button className="textbtn" onClick={p.goTourism}>کشف مقصدها <ArrowLeft size={16}/></button></div>
    {p.savedCount > 0 ? p.savedContent : <div className="saved-empty"><BookmarkCheck/><span>هنوز مقصدی ذخیره نکرده‌ای.</span><button className="textbtn" onClick={p.goTourism}>دیدن مقصدها</button></div>}
  </>;
}
