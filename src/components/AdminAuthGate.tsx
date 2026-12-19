import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

type Props = { children: ReactNode };
type GateState = "loading" | "signed-out" | "checking-role" | "allowed" | "denied";

function withTimeout<T>(task: PromiseLike<T>, milliseconds: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), milliseconds);
    Promise.resolve(task).then(value => { window.clearTimeout(timer); resolve(value); }, error => { window.clearTimeout(timer); reject(error); });
  });
}

export default function AdminAuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const currentUserId = useRef<string | null>(null);
  const [state, setState] = useState<GateState>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [roleCheckAttempt, setRoleCheckAttempt] = useState(0);

  useEffect(() => {
    if (!supabase) { setState("signed-out"); return; }
    let alive = true;
    let sessionResolved = false;
    const sessionTimer = window.setTimeout(() => {
      if (!alive || sessionResolved) return;
      sessionResolved = true;
      setMessage("بررسی نشست بیش از ۱۰ ثانیه طول کشید. اتصال شبکه یا سرویس ورود پاسخ نمی‌دهد؛ دوباره تلاش کن.");
      setState("signed-out");
    }, 10000);

    // Subscribe before reading the persisted session so INITIAL_SESSION cannot be missed.
    // Token refreshes keep the same user and must not send an already-authorized
    // administrator back to checking-role without retriggering the role effect.
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!alive) return;
      const nextUserId = nextSession?.user.id ?? null;
      const identityChanged = currentUserId.current !== nextUserId;
      const initialSessionEvent = event === "INITIAL_SESSION" && !sessionResolved;
      sessionResolved = true;
      window.clearTimeout(sessionTimer);
      currentUserId.current = nextUserId;
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(nextSession);
      if (identityChanged || event === "SIGNED_OUT" || initialSessionEvent) {
        setState(nextSession ? "checking-role" : "signed-out");
        setMessage("");
      }
    });

    void withTimeout(
      supabase.auth.getSession(),
      10000,
      "مهلت بازیابی نشست به پایان رسید."
    ).then(({ data, error }) => {
      if (!alive || sessionResolved) return;
      sessionResolved = true;
      window.clearTimeout(sessionTimer);
      if (error) {
        setMessage("بازیابی نشست ناموفق بود: " + error.message);
        setState("signed-out");
        return;
      }
      currentUserId.current = data.session?.user.id ?? null;
      setSession(data.session);
      setState(data.session ? "checking-role" : "signed-out");
    }).catch(error => {
      if (!alive || sessionResolved) return;
      sessionResolved = true;
      window.clearTimeout(sessionTimer);
      setMessage("بازیابی نشست انجام نشد: " + (error instanceof Error ? error.message : "خطای ناشناخته"));
      setState("signed-out");
    });
    return () => { alive = false; window.clearTimeout(sessionTimer); listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!supabase || !session?.user) return;
    let alive = true;
    setState("checking-role");
    setMessage("");
    void (async () => {
      try {
        const { data, error } = await withTimeout(
          supabase.from("profiles").select("role").eq("id", session.user.id).abortSignal(AbortSignal.timeout(7000)).maybeSingle(),
          8000,
          "مهلت بررسی نقش مدیر به پایان رسید."
        );
        if (!alive) return;
        if (error) {
          setMessage("بررسی نقش مدیر ناموفق بود: " + error.message);
          setState("denied");
          return;
        }
        if (data?.role === "admin") setState("allowed");
        else {
          setMessage(data?.role
            ? "این حساب دسترسی مدیر کل ندارد. نقش فعلی: " + data.role
            : "برای این حساب پروفایل مدیریتی ثبت نشده است. ابتدا پروفایل را در Supabase ایجاد و نقش admin را از مسیر امن پایگاه داده اختصاص بده.");
          setState("denied");
        }
      } catch (error) {
        if (!alive) return;
        setMessage("ارتباط برای بررسی نقش مدیر برقرار نشد: " + (error instanceof Error ? error.message : "خطای ناشناخته"));
        setState("denied");
      }
    })();
    return () => { alive = false; };
  }, [session?.user.id, roleCheckAttempt]);

  const retryRoleCheck = () => {
    if (busy || !session?.user) return;
    setMessage("");
    setState("checking-role");
    setRoleCheckAttempt(attempt => attempt + 1);
  };

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true); setMessage("");
    try {
      const { error } = await withTimeout(supabase.auth.signInWithPassword({ email: email.trim(), password }), 12000, "مهلت ورود مدیر به پایان رسید.");
      if (error) setMessage("ورود انجام نشد: " + error.message);
      else setPassword("");
    } catch (error) {
      setMessage("ارتباط برای ورود مدیر برقرار نشد: " + (error instanceof Error ? error.message : "خطای ناشناخته"));
    } finally {
      setBusy(false);
    }
  };

  const recover = async () => {
    if (!supabase || !email.trim() || busy) {
      setMessage("برای بازیابی رمز، ابتدا ایمیل حساب را وارد کن.");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const { error } = await withTimeout(supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + window.location.pathname
      }), 12000, "مهلت ارسال لینک بازیابی به پایان رسید.");
      setMessage(error ? "ارسال لینک بازیابی ناموفق بود: " + error.message : "اگر این ایمیل در سامانه ثبت شده باشد، لینک بازیابی ارسال می‌شود.");
    } catch (error) {
      setMessage("ارتباط برای بازیابی رمز برقرار نشد: " + (error instanceof Error ? error.message : "خطای ناشناخته"));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await withTimeout(supabase.auth.signOut(), 12000, "مهلت خروج امن به پایان رسید.");
      if (error) setMessage("خروج ناموفق بود: " + error.message);
    } catch (error) {
      setMessage("ارتباط برای خروج از حساب برقرار نشد: " + (error instanceof Error ? error.message : "خطای ناشناخته"));
    } finally {
      setBusy(false);
    }
  };

  const updatePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || busy) return;
    if (newPassword.length < 10) {
      setMessage("رمز عبور جدید باید حداقل ۱۰ نویسه داشته باشد.");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const { error } = await withTimeout(supabase.auth.updateUser({ password: newPassword }), 12000, "مهلت تغییر رمز عبور به پایان رسید.");
      if (error) setMessage("تغییر رمز انجام نشد: " + error.message);
      else { setRecovering(false); setNewPassword(""); setMessage("رمز عبور با موفقیت تغییر کرد."); }
    } catch (error) {
      setMessage("ارتباط برای تغییر رمز برقرار نشد: " + (error instanceof Error ? error.message : "خطای ناشناخته"));
    } finally {
      setBusy(false);
    }
  };

  if (!isSupabaseConfigured || !supabase) return <section className="auth-gate">
    <h2>ورود امن مدیر</h2>
    <p>اتصال Supabase هنوز پیکربندی نشده است. برای فعال‌سازی، مقادیر عمومی پروژه را در GitHub Actions Variables با نام‌های <code>VITE_SUPABASE_URL</code> و <code>VITE_SUPABASE_ANON_KEY</code> ثبت کن و سپس migrationها را روی پروژه اجرا کن.</p>
    <p className="notice">تا قبل از فعال‌شدن ورود و کنترل نقش سروری، پنل مدیریت قفل است و نباید داده عملیاتی در آن ثبت شود.</p>
  </section>;

  if (state === "loading" || state === "checking-role") return <section className="auth-gate" aria-live="polite"><p>در حال بررسی نشست و سطح دسترسی…</p></section>;
  if (state === "signed-out") return <section className="auth-gate">
    <h2>ورود به پنل مدیریت</h2>
    <p>فقط حسابی با نقش <b>admin</b> در پایگاه داده اجازه ورود به این بخش را دارد.</p>
    <form onSubmit={signIn} className="auth-form">
      <label>ایمیل حساب<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required/></label>
      <label>رمز عبور<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required/></label>
      <button className="primary" type="submit" disabled={busy}>{busy ? "در حال ورود…" : "ورود امن"}</button>
      <button className="secondary-action" type="button" onClick={recover} disabled={busy}>بازیابی رمز عبور</button>
    </form>
    {message && <p className="auth-message" role="alert">{message}</p>}
    <p className="notice">حساب مدیر باید از قبل در Supabase Auth ساخته شده و نقش آن به‌صورت امن در جدول profiles برابر admin باشد. فرم ثبت‌نام عمومی مدیر وجود ندارد.</p>
  </section>;

  if (state === "allowed" && recovering) return <section className="auth-gate">
    <h2>تعیین رمز عبور جدید</h2>
    <p>برای تکمیل بازیابی، رمز عبور تازه‌ای انتخاب کن.</p>
    <form className="auth-form" onSubmit={updatePassword}>
      <label>رمز عبور جدید<input type="password" autoComplete="new-password" minLength={10} value={newPassword} onChange={event => setNewPassword(event.target.value)} required/></label>
      <button className="primary" type="submit" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره رمز جدید"}</button>
    </form>
    {message && <p className="auth-message" role="status">{message}</p>}
  </section>;

  if (state === "denied") return <section className="auth-gate">
    <h2>دسترسی مدیر تأیید نشد</h2>
    <p>{message || "این حساب مجوز ورود به پنل مدیریت را ندارد."}</p>
    {session && <button className="secondary-action" type="button" onClick={retryRoleCheck} disabled={busy}>تلاش مجدد بررسی دسترسی</button>}
    <button className="secondary-action" onClick={signOut} disabled={busy}>خروج از حساب</button>
  </section>;

  return <section className="authenticated-admin">
    <div className="auth-session-bar"><span>ورود تأییدشده: {session?.user.email}</span><button className="secondary-action" onClick={signOut} disabled={busy}>خروج امن</button></div>
    {children}
  </section>;
}
