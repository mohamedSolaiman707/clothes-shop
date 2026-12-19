// ZOMA resilience: pure worst-case decisions shared by client, server, tests.
export const CHECKOUT_TIMEOUT_MS = 15000;
export const CHECKOUT_DRAFT_KEY = "zoma-checkout-draft-v1";
export const LARGE_ORDER_TOTAL = 3000;
export const LARGE_ORDER_QUANTITY = 10;
export const UNCERTAIN_ORDER_MESSAGE = "مش متأكدين الطلب وصل ولا لأ بسبب انقطاع الاتصال. متعمليش طلب جديد؛ هنحاول نتحقق من نفس الطلب الأول.";
export const MAINTENANCE_MESSAGE = "المتجر بيمر بصيانة قصيرة دلوقتي ومش قادرين نكمل الطلب. سلتك محفوظة، حاولي بعد شوية أو كلمينا واتساب وهنساعدك.";
export function isValidIdempotencyKey(v: unknown): v is string { return typeof v === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(v.trim()); }
export function cartFingerprint(items: Array<{id?:unknown;productId?:unknown;color?:unknown;size?:unknown;quantity?:unknown}>): string {
  return items.map(i=>[String(i.id??i.productId??""),String(i.color??""),String(i.size??""),Math.max(1,Math.floor(Number(i.quantity))||1)].join(":")).sort().join("|");
}
export function shouldRotateCheckoutKey(saved:{key?:unknown;fingerprint?:unknown}|null|undefined, fingerprint:string): boolean {
  return !saved || !isValidIdempotencyKey(saved.key) || saved.fingerprint !== fingerprint || !fingerprint;
}
export type OrderRiskInput={total:number;quantity:number;recentOrders:number;cancelledOrReturned:number;samePhonePending:number};
export function assessOrderRisk(input:OrderRiskInput){
  const flags:string[]=[]; let score=0;
  if(input.total>=LARGE_ORDER_TOTAL){flags.push("large_total");score+=35;}
  if(input.quantity>=LARGE_ORDER_QUANTITY){flags.push("large_quantity");score+=25;}
  if(input.recentOrders>=3){flags.push("repeat_phone_24h");score+=25;}
  if(input.samePhonePending>=2){flags.push("multiple_pending_phone");score+=25;}
  if(input.cancelledOrReturned>=2){flags.push("cancelled_returned_history");score+=30;}
  return {score:Math.min(100,score),flags,needsWhatsAppConfirmation:flags.length>0};
}
export const RISK_FLAG_LABELS:Record<string,string>={large_total:"قيمة كبيرة",large_quantity:"كمية كبيرة",repeat_phone_24h:"طلبات متكررة من نفس الرقم",multiple_pending_phone:"أكثر من طلب معلّق لنفس الرقم",cancelled_returned_history:"إلغاء/مرتجعات سابقة"};
export function captchaRequired(input:{configured:boolean;riskScore:number;recentOrders:number}):boolean{return input.configured&&(input.riskScore>=35||input.recentOrders>=2);}
export function cartChangeMessages(changes:Array<{title:string;oldPrice?:number;currentPrice?:number|null;quantity:number;stock?:number|null;available:boolean}>):string[]{
 return changes.flatMap(c=>{const out:string[]=[];if(!c.available)out.push(`«${c.title}» مبقاش متاح ولازم يتشال من السلة.`);else{
 if(c.currentPrice!=null&&c.oldPrice!=null&&Math.abs(c.currentPrice-c.oldPrice)>0.01)out.push(`سعر «${c.title}» اتحدّث من ${c.oldPrice} إلى ${c.currentPrice} جنيه.`);
 if(c.stock!=null&&c.stock<c.quantity)out.push(c.stock>0?`المتاح من «${c.title}» بقى ${c.stock} بس، وسلتك فيها ${c.quantity}.`:`«${c.title}» نفدت كميته.`);
 }return out;});
}
export function isUncertainCheckoutError(error:any):boolean{
 const status=error?.response?.status; return !status||status>=500||error?.code==="ECONNABORTED"||error?.name==="AbortError"||error?.name==="TimeoutError";
}
