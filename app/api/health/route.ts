import {NextResponse} from "next/server"; import {db} from "@/lib/db"; import {alertAdmin} from "@/lib/admin-alert-server";
export const dynamic="force-dynamic";
export async function GET(){try{await db.storeSetting.findFirst({select:{id:true}});return NextResponse.json({ok:true,database:"up"});}catch(e){await alertAdmin("database_health_failed",{error:e instanceof Error?e.message:String(e)});return NextResponse.json({ok:false,database:"down",error:"المتجر بيمر بصيانة قصيرة دلوقتي. حاولي بعد شوية أو كلمينا واتساب."},{status:503});}}
