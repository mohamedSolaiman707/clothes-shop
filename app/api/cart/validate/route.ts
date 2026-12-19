import {NextResponse} from "next/server"; import {resolveCartLines} from "@/lib/stock"; import {db} from "@/lib/db"; import {checkRateLimit,clientIpFromRequest} from "@/lib/rate-limit-server"; import {alertAdmin,maintenanceResponse} from "@/lib/admin-alert-server";
export const dynamic="force-dynamic";
export async function POST(req:Request){if(!(await checkRateLimit("catalogApiPerIp",clientIpFromRequest(req))))return NextResponse.json({error:"محاولات كتير، استني شوية."},{status:429});let body:any;try{body=await req.json();}catch{return NextResponse.json({error:"بيانات السلة غير صالحة."},{status:400});}const raw: any[]=Array.isArray(body?.items)?body.items.slice(0,50):[];try{
 const ids: string[]=Array.from(new Set<string>(raw.map((i:any)=>String(i.productId??i.id??"")).filter((id:string)=>id.length>0)));
 const products=await db.product.findMany({where:{id:{in:ids}},include:{variants:{include:{size:true}}}});
 const byId=new Map(products.map((p:any)=>[p.id,p]));
 const changes=raw.map((i:any)=>{const p:any=byId.get(String(i.productId??i.id??""));const qty=Math.max(1,Math.floor(Number(i.quantity))||1);if(!p||p.archivedAt)return{productId:String(i.productId??i.id??""),title:String(i.title??"منتج"),quantity:qty,available:false,currentPrice:null,stock:0};
 const variant=(p.variants??[]).find((v:any)=>v.color===(i.color??v.color)&&v.size?.name===i.size);
 // resolve one line for authoritative price; stock from variant when present
 return{productId:p.id,title:p.title,quantity:qty,available:!variant||variant.stock>0,currentPrice:null as number|null,stock:variant?variant.stock:null,_input:{productId:p.id,color:i.color??null,size:i.size??null,quantity:qty}};});
 for(const c of changes as any[]){if(c._input){const r=await resolveCartLines([c._input]);c.currentPrice=r.ok?r.lines[0].unitPrice:null;if(!r.ok)c.available=false;delete c._input;}}
 return NextResponse.json({changes});}catch(e){await alertAdmin("cart_validate_database_failed",{error:e instanceof Error?e.message:String(e)});return NextResponse.json(maintenanceResponse(),{status:503});}}
