import ZarinPal from "zarinpal-node-sdk";

const allowedOrigins = new Set(["https://tmehranz.github.io","http://localhost:5173","http://127.0.0.1:5173"]);
function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://tmehranz.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function json(data: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(data), {status,headers:{...cors(origin),"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
}
async function rest(url: string, key: string, method = "GET", body?: unknown, authorization?: string) {
  return await fetch(url, {
    method,
    headers: {
      apikey: key,
      Authorization: authorization || `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
}

Deno.serve(async (req: Request) => {
  const origin=req.headers.get("origin");
  if(req.method==="OPTIONS") {
    if(origin&&!allowedOrigins.has(origin)) return json({error:"Origin is not allowed."},403,origin);
    return new Response("ok",{headers:cors(origin)});
  }
  if(origin&&!allowedOrigins.has(origin)) return json({error:"Origin is not allowed."},403,origin);
  if(req.method!=="POST") return json({error:"Method not allowed."},405,origin);

  const supabaseUrl=Deno.env.get("SUPABASE_URL");
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
  const publishableKey=Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRole=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const merchantId=Deno.env.get("ZARINPAL_MERCHANT_ID");
  const sandbox=Deno.env.get("ZARINPAL_SANDBOX")!=="false";
  const callbackUrl=Deno.env.get("ZARINPAL_CALLBACK_URL") || (supabaseUrl ? `${supabaseUrl}/functions/v1/zarinpal-callback` : "");
  const apiKey=req.headers.get("apikey")||"";
  const authorization=req.headers.get("authorization")||"";
  if(!supabaseUrl||!anonKey||!serviceRole) return json({error:"Supabase server configuration is incomplete."},503,origin);
  if(!new Set([anonKey,publishableKey].filter(Boolean)).has(apiKey)) return json({error:"Invalid application API key."},401,origin);
  if(!authorization.startsWith("Bearer ")) return json({error:"برای پرداخت آنلاین ابتدا وارد حساب کاربری شوید."},401,origin);
  if(!merchantId) return json({error:"درگاه زرین‌پال هنوز پیکربندی نشده است؛ پرداخت در محل همچنان فعال است.",code:"ZARINPAL_NOT_CONFIGURED"},503,origin);

  let orderId="";
  let attemptId="";
  let attemptCreated=false;
  try {
    const userResponse=await rest(`${supabaseUrl}/auth/v1/user`,anonKey,"GET",undefined,authorization);
    if(!userResponse.ok) return json({error:"نشست کاربری معتبر نیست."},401,origin);
    const user=await userResponse.json();
    if(!user?.id) return json({error:"نشست کاربری معتبر نیست."},401,origin);

    const body=await req.json();
    const idempotencyKey=String(body?.p_idempotency_key||"");
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      return json({error:"کلید یکتای ثبت سفارش معتبر نیست."},400,origin);
    }
    const items=Array.isArray(body?.p_items)?body.p_items:[];
    if(items.length===0||items.length>50) return json({error:"سبد خرید معتبر نیست."},400,origin);

    const orderResponse=await rest(`${supabaseUrl}/rest/v1/rpc/create_zarinpal_order_with_coupon`,anonKey,"POST",{
      p_items:items,
      p_shipping_address:body?.p_shipping_address||{},
      p_customer_note:body?.p_customer_note||null,
      p_coupon_code:body?.p_coupon_code||null,
      p_idempotency_key:idempotencyKey,
    },authorization);
    const orderData=await orderResponse.json();
    if(!orderResponse.ok) return json({error:orderData?.message||"ثبت سفارش برای پرداخت آنلاین انجام نشد."},400,origin);
    const order=Array.isArray(orderData)?orderData[0]:orderData;
    if(!order?.order_id||!Number.isSafeInteger(Number(order.total_toman))||Number(order.total_toman)<=0) {
      return json({error:"مبلغ سفارش معتبر نیست."},400,origin);
    }
    orderId=String(order.order_id);
    const amountToman=Number(order.total_toman);
    const amountIrr=amountToman*10;
    if(!Number.isSafeInteger(amountIrr)) throw new Error("Order amount exceeds safe payment limits.");

    const existingUrl=new URL("/rest/v1/payment_attempts",supabaseUrl);
    existingUrl.searchParams.set("select","id,authority,status,amount_toman,amount_irr");
    existingUrl.searchParams.set("order_id",`eq.${orderId}`);
    existingUrl.searchParams.set("limit","1");
    const existingResponse=await rest(existingUrl.toString(),serviceRole);
    if(!existingResponse.ok) throw new Error("Could not read payment attempt.");
    const existing=(await existingResponse.json())?.[0];
    if(existing?.status==="verified") return json({paid:true,order_number:order.order_number},200,origin);
    if(existing?.status==="redirected"&&existing?.authority) {
      const gateway=new ZarinPal({merchantId,sandbox});
      return json({payment_url:gateway.payments.getRedirectUrl(existing.authority),order_number:order.order_number,amount_toman:amountToman,reused:true},200,origin);
    }
    if(existing) return json({error:"درخواست پرداخت قبلی در حال بررسی یا ناموفق است. وضعیت سفارش را بررسی کنید.",code:"PAYMENT_ATTEMPT_EXISTS"},409,origin);

    const attemptResponse=await rest(`${supabaseUrl}/rest/v1/payment_attempts`,serviceRole,"POST",{
      order_id:orderId,user_id:user.id,provider:"zarinpal",amount_toman:amountToman,amount_irr:amountIrr,status:"requested",
      expires_at:new Date(Date.now()+20*60*1000).toISOString(),
    });
    if(!attemptResponse.ok) {
      if(attemptResponse.status===409) {
        const duplicateResponse=await rest(existingUrl.toString(),serviceRole);
        const duplicate=(await duplicateResponse.json())?.[0];
        if(duplicate?.status==="verified") return json({paid:true,order_number:order.order_number},200,origin);
        if(duplicate?.status==="redirected"&&duplicate?.authority) {
          const duplicateGateway=new ZarinPal({merchantId,sandbox});
          return json({payment_url:duplicateGateway.payments.getRedirectUrl(duplicate.authority),order_number:order.order_number,amount_toman:amountToman,reused:true},200,origin);
        }
        return json({error:"درخواست پرداخت این سفارش هم‌اکنون در حال پردازش است.",code:"PAYMENT_ATTEMPT_EXISTS"},409,origin);
      }
      throw new Error("Could not create secure payment attempt.");
    }
    const createdAttempt=(await attemptResponse.json())?.[0];
    attemptId=String(createdAttempt?.id||"");
    attemptCreated=Boolean(attemptId);

    const gateway=new ZarinPal({merchantId,sandbox});
    const result=await gateway.payments.create({
      amount:amountIrr,
      callback_url:callbackUrl,
      description:`پرداخت سفارش ${order.order_number} کجاچی`,
    });
    const code=Number(result?.data?.code);
    const authority=String(result?.data?.authority||"");
    if(code!==100||!authority) {
      await rest(`${supabaseUrl}/rest/v1/rpc/cancel_zarinpal_order`,serviceRole,"POST",{p_order_id:orderId,p_reason:"درخواست پرداخت زرین‌پال ناموفق بود"});
      return json({error:result?.errors?.[0]?.message||"درخواست درگاه پرداخت ناموفق بود.",code:"GATEWAY_REQUEST_FAILED"},502,origin);
    }

    const updateResponse=await rest(`${supabaseUrl}/rest/v1/payment_attempts?order_id=eq.${orderId}`,serviceRole,"PATCH",{
      authority,status:"redirected",gateway_code:code,updated_at:new Date().toISOString(),
    });
    if(!updateResponse.ok) {
      await rest(`${supabaseUrl}/rest/v1/rpc/cancel_zarinpal_order`,serviceRole,"POST",{p_order_id:orderId,p_reason:"ذخیره شناسه پرداخت ناموفق بود"});
      throw new Error("Could not persist payment authority.");
    }
    return json({
      payment_url:gateway.payments.getRedirectUrl(authority),
      order_number:order.order_number,
      amount_toman:amountToman,
      sandbox,
    },200,origin);
  } catch(error) {
    if(orderId&&attemptCreated&&attemptId) {
      await rest(`${supabaseUrl}/rest/v1/payment_attempts?id=eq.${attemptId}`,serviceRole,"PATCH",{status:"failed",updated_at:new Date().toISOString()});
      await rest(`${supabaseUrl}/rest/v1/rpc/cancel_zarinpal_order`,serviceRole,"POST",{p_order_id:orderId,p_reason:"خطا در ایجاد درخواست پرداخت"});
    } else if(orderId) {
      const checkUrl=new URL("/rest/v1/payment_attempts",supabaseUrl);
      checkUrl.searchParams.set("select","id,status");
      checkUrl.searchParams.set("order_id",`eq.${orderId}`);
      checkUrl.searchParams.set("limit","1");
      const checkResponse=await rest(checkUrl.toString(),serviceRole);
      const existingAttempts=checkResponse.ok?await checkResponse.json():null;
      if(Array.isArray(existingAttempts)&&existingAttempts.length===0) {
        await rest(`${supabaseUrl}/rest/v1/rpc/cancel_zarinpal_order`,serviceRole,"POST",{p_order_id:orderId,p_reason:"خطا در ایجاد درخواست پرداخت"});
      }
    }
    return json({error:error instanceof Error?error.message:"درخواست پرداخت ناموفق بود."},502,origin);
  }
});
