import type { Dispatch, ReactNode, SetStateAction, FormEvent } from "react";
import { ArrowLeft, Backpack, BookmarkCheck, CalendarDays, CheckCircle2, Download, MapPin, Plus, Route, Trash2, Upload, X } from "lucide-react";
import { destinations } from "../data";

export type TripPlan = {
  id: string; title: string; destinationId: number | null; startDate: string;
  endDate: string; notes: string; status: "planning" | "completed"; createdAt: string;
};
export type PackingItem = { id: string; title: string; category: string; checked: boolean };
type Destination = typeof destinations[number];

function localDate(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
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
  publicDestinations: Destination[]; createTrip: (event: FormEvent<HTMLFormElement>) => void;
  changeTripStatus: (id: string) => void; deleteTrip: (id: string) => void;
  savedCount: number; savedContent: ReactNode; goTourism: () => void;
}) {
  const p = props;
  const checkedCount = p.packingItems.filter(item => item.checked).length;
  const progress = p.packingItems.length ? Math.round(checkedCount / p.packingItems.length * 100) : 0;
  return <>
    <PageTitle eyebrow="برنامه‌ریز شخصی" title="سفرهای من" desc="ایده‌های سفرت را ثبت کن، مقصد انتخاب کن و تاریخ و یادداشت‌ها را کنار هم نگه دار."/>
    <div className="planner-sync-status" role="status"><span className={p.plannerCloudUserId && p.plannerCloudReady ? "connected" : ""}>{p.plannerSyncBusy ? "در حال همگام‌سازی…" : p.plannerSyncNotice}</span>{!p.plannerCloudUserId && <button type="button" className="textbtn" onClick={p.openAccount}>ورود برای همگام‌سازی <ArrowLeft size={14}/></button>}{p.plannerCloudUserId && !p.plannerCloudReady && <button type="button" className="textbtn" onClick={p.retrySync}>تلاش مجدد <ArrowLeft size={14}/></button>}</div>
    <section className="backup-tools" aria-label="پشتیبان اطلاعات سفر">
      <div><b>پشتیبان اطلاعات شخصی</b><small>سفرها و مقصدهای ذخیره‌شده را برای انتقال به دستگاه دیگر نگه دار.</small></div>
      <div className="backup-actions">
        <button type="button" className="secondary-action" onClick={p.exportBackup}><Download size={16}/>دانلود پشتیبان</button>
        <button type="button" className="secondary-action" onClick={p.importBackup}><Upload size={16}/>بازیابی پشتیبان</button>
      </div>
    </section>
    <section className="packing-panel" aria-label="چک‌لیست آماده سفر">
      <div className="packing-header">
        <div><span className="eyebrow">قبل از حرکت</span><h2>چک‌لیست سفر</h2><p>وسایل و کارهای مهم را علامت بزن و موردهای مخصوص سفر خودت را اضافه کن.</p></div>
        <div className="packing-progress"><b>{checkedCount} / {p.packingItems.length}</b><small>{p.packingItems.length ? progress + "٪ آماده سفر" : "هنوز موردی ثبت نشده"}</small><div className="progress-track" role="progressbar" aria-label="پیشرفت آماده‌سازی سفر" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: progress + "%" }}/></div></div>
      </div>
      <form className="packing-add" onSubmit={p.addPackingItem}>
        <input aria-label="مورد جدید چک‌لیست" value={p.packingTitle} onChange={event => p.setPackingTitle(event.target.value)} maxLength={80} placeholder="یک وسیله یا کار جدید بنویس..." required/>
        <select aria-label="دسته‌بندی چک‌لیست" value={p.packingCategory} onChange={event => p.setPackingCategory(event.target.value)}>{p.packingCategories.map(category => <option key={category}>{category}</option>)}</select>
        <button type="submit" className="primary"><Plus size={16}/>افزودن</button>
      </form>
      <div className="packing-groups">
        {p.packingCategories.map(category => {
          const items = p.packingItems.filter(item => item.category === category);
          if (!items.length) return null;
          return <section className="packing-group" key={category}>
            <h3>{category}<span>{items.filter(item => item.checked).length}/{items.length}</span></h3>
            <div>{items.map(item => <div className={"packing-item " + (item.checked ? "packing-checked" : "")} key={item.id}>
              <label><input type="checkbox" checked={item.checked} onChange={() => p.togglePackingItem(item.id)}/><span>{item.title}</span></label>
              <button type="button" aria-label={"حذف " + item.title} onClick={() => p.deletePackingItem(item.id)}><X size={15}/></button>
            </div>)}</div>
          </section>;
        })}
        {p.packingItems.length === 0 && <div className="packing-empty">چک‌لیست خالی است؛ اولین مورد را اضافه کن.</div>}
      </div>
      <div className="packing-footer"><small>این فهرست در همین مرورگر ذخیره می‌شود و در فایل پشتیبان سفر هم قرار می‌گیرد.</small><button type="button" onClick={p.resetPackingChecks}>پاک‌کردن همه تیک‌ها</button></div>
    </section>
    <form className="tripform tripform-advanced" onSubmit={p.createTrip}>
      <div className="tripform-heading"><Route/><div><b>ساخت برنامه سفر</b><small>برنامه‌ها فقط روی همین دستگاه ذخیره می‌شوند.</small></div></div>
      <label className="field-wide"><span>عنوان سفر *</span><input required maxLength={80} value={p.tripTitle} onChange={event => p.setTripTitle(event.target.value)} placeholder="مثلاً سفر سه‌روزه به جنگل‌های شمال"/></label>
      <label><span>مقصد (اختیاری)</span><select value={p.tripDestination} onChange={event => p.setTripDestination(event.target.value)}><option value="">هنوز انتخاب نکرده‌ام</option>{p.publicDestinations.map(destination => <option key={destination.id} value={destination.id}>{destination.name} · {destination.province}</option>)}</select></label>
      <label><span>تاریخ شروع</span><input type="date" min={localDate()} value={p.tripStart} onChange={event => p.setTripStart(event.target.value)}/></label>
      <label><span>تاریخ پایان</span><input type="date" min={p.tripStart || localDate()} value={p.tripEnd} onChange={event => p.setTripEnd(event.target.value)}/></label>
      <label className="field-wide"><span>یادداشت‌ها و کارهای لازم</span><textarea rows={3} maxLength={600} value={p.tripNotes} onChange={event => p.setTripNotes(event.target.value)} placeholder="وسایل موردنیاز، هم‌سفرها، مسیر یا نکته‌های مهم..."/></label>
      <div className="tripform-actions"><small>اطلاعات در حافظه مرورگر ذخیره می‌شود.</small><button className="primary" type="submit">ذخیره برنامه سفر <Plus size={17}/></button></div>
    </form>
    <div className="sectionhead trips-head"><div><span className="eyebrow">برنامه‌های شخصی</span><h2>فهرست سفرها <span className="count-pill">{p.trips.length}</span></h2></div></div>
    {p.trips.length > 0 ? <div className="triplist">{p.trips.map(trip => {
      const destination = p.publicDestinations.find(item => item.id === trip.destinationId);
      return <article className={"trip-card " + (trip.status === "completed" ? "trip-completed" : "")} key={trip.id}>
        <div className="trip-card-icon"><Backpack/></div><div className="trip-card-main">
          <div className="trip-card-title"><h3>{trip.title}</h3><span className={trip.status === "completed" ? "status-done" : "status-planning"}>{trip.status === "completed" ? "انجام‌شده" : "در برنامه"}</span></div>
          {destination && <small className="trip-destination"><MapPin size={14}/>{destination.name} · {destination.province}</small>}
          {(trip.startDate || trip.endDate) && <small className="trip-dates"><CalendarDays size={14}/>{trip.startDate || "تاریخ شروع تعیین نشده"}{trip.endDate ? " تا " + trip.endDate : ""}</small>}
          {trip.notes && <p>{trip.notes}</p>}
          <div className="trip-card-actions"><button onClick={() => p.changeTripStatus(trip.id)}><CheckCircle2 size={15}/>{trip.status === "completed" ? "بازگرداندن به برنامه" : "علامت‌گذاری انجام‌شده"}</button><button className="delete-trip" onClick={() => p.deleteTrip(trip.id)}><Trash2 size={15}/>حذف</button></div>
        </div>
      </article>;
    })}</div> : <div className="empty"><Backpack/><b>هنوز برنامه سفری نداری</b><span>اولین سفر را با فرم بالا بساز یا از صفحه مقصدها یک مکان را انتخاب کن.</span></div>}
    <div className="sectionhead saved-head"><div><span className="eyebrow">برای بعداً نگه داشته‌ای</span><h2>مقصدهای ذخیره‌شده <span className="count-pill">{p.savedCount}</span></h2></div><button className="textbtn" onClick={p.goTourism}>کشف مقصدها <ArrowLeft size={16}/></button></div>
    {p.savedCount > 0 ? p.savedContent : <div className="saved-empty"><BookmarkCheck/><span>هنوز مقصدی ذخیره نکرده‌ای.</span><button className="textbtn" onClick={p.goTourism}>دیدن مقصدها</button></div>}
  </>;
}
