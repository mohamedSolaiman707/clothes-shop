const seen=new Map<string,number>();
export async function alertAdmin(event:string,detail:Record<string,unknown>={}){
 const now=Date.now(); if(now-(seen.get(event)??0)<10*60*1000)return; seen.set(event,now);
 console.error(JSON.stringify({event:"admin_alert",alert:event,...detail}));
 const url=process.env.ADMIN_ALERT_WEBHOOK_URL; if(!url)return;
 try{await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,detail,at:new Date().toISOString()}),signal:AbortSignal.timeout(5000)});}catch(e){console.error(JSON.stringify({event:"admin_alert_webhook_failed",alert:event,error:e instanceof Error?e.message:String(e)}));}
}
export function maintenanceResponse(){return {error:"المتجر بيمر بصيانة قصيرة دلوقتي ومش قادرين نكمل الطلب. سلتك محفوظة، حاولي بعد شوية أو كلمينا واتساب وهنساعدك.",maintenance:true};}
