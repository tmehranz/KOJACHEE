import ZarinPal from "zarinpal-node-sdk";

function redirect(payment: "success"|"failed"|"processing", orderNumber?: number|string) {
  const url=new URL("https://tmehranz.github.io/KOJACHEE/");
  url.searchParams.set("payment",payment);
  if(orderNumber) url.searchParams.set("order",String(orderNumber));
  return Response.redirect(url.toString(),303);
}
async function rest(url: string,key: string,method="GET",body?:unknown) {
  return await fetch(url,{method,headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json",Prefer:"return=representation"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
}

Deno.serve(async(req:Request)=>{
  if(req.method!=="GET") return new Response("Method not allowed.",{status:405});
  const supabaseUrl=Deno.env.get("SUPABASE_URL");
  const serviceRole=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const merchantId=Deno.env.get("ZARINPAL_MERCHANT_ID");
  const sandbox=Deno.env.get("ZARINPAL_SANDBOX")!=="false";
  if(!supabaseUrl||!serviceRole||!merchantId) return redirect("processing");

  const url=new URL(req.url);
  const authority=url.searchParams.get("Authority")||url.searchParams.get("authority")||"";
  const status=(url.searchParams.get("Status")||url.searchParams.get("status")||"").toUpperCase();
  if(!authority) return redirect("failed");

  try {
    const attemptUrl=new URL("/rest/v1/payment_attempts",supabaseUrl);
    attemptUrl.searchParams.set("select","id,order_id,user_id,authority,amount_toman,amount_irr,status,gateway_ref_id");
    attemptUrl.searchParams.set("authority",`eq.${authority}`);
    attemptUrl.searchParams.set("limit","1");
    const attemptResponse=await rest(attemptUrl.toString(),serviceRole);
    if(!attemptResponse.ok) return redirect("processing");
    const attempt=(await attemptResponse.json())?.[0];
    if(!attempt) return redirect("failed");
    const orderUrl=new URL("/rest/v1/orders",supabaseUrl);
    orderUrl.searchParams.set("select","order_number");
    orderUrl.searchParams.set("id",`eq.${attempt.order_id}`);
    orderUrl.searchParams.set("limit","1");
    const orderResponse=await rest(orderUrl.toString(),serviceRole);
    const orderNumber=(await orderResponse.json())?.[0]?.order_number||attempt.order_id;
    if(attempt.status==="verified") return redirect("success",orderNumber);
    if(status!=="OK") {
      await rest(`${supabaseUrl}/rest/v1/rpc/cancel_zarinpal_order`,serviceRole,"POST",{p_order_id:attempt.order_id,p_reason:"کاربر پرداخت را تکمیل نکرد"});
      return redirect("failed",orderNumber);
    }

    const gateway=new ZarinPal({merchantId,sandbox});
    let verification:any;
    try {
      verification=await gateway.verifications.verify({amount:Number(attempt.amount_irr),authority});
    } catch {
      // A gateway/network timeout is not proof of failure; keep the order pending for reconciliation.
      return redirect("processing",orderNumber);
    }
    const code=Number(verification?.data?.code);
    const refId=String(verification?.data?.ref_id||attempt.gateway_ref_id||"");
    if((code!==100&&code!==101)||!refId) {
      await rest(`${supabaseUrl}/rest/v1/rpc/cancel_zarinpal_order`,serviceRole,"POST",{p_order_id:attempt.order_id,p_reason:"تأیید پرداخت از سوی زرین‌پال انجام نشد"});
      return redirect("failed",orderNumber);
    }

    const recordResponse=await rest(`${supabaseUrl}/rest/v1/rpc/record_zarinpal_payment`,serviceRole,"POST",{
      p_authority:authority,p_ref_id:refId,p_amount_irr:Number(attempt.amount_irr),
    });
    if(!recordResponse.ok) return redirect("processing",attempt.order_id);
    return redirect("success",orderNumber);
  } catch {
    return redirect("processing");
  }
});
