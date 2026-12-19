import {readFileSync,writeFileSync,mkdtempSync} from "fs";import {tmpdir} from "os";import {join,dirname} from "path";import {fileURLToPath,pathToFileURL} from "url";import ts from "typescript";
const root=join(dirname(fileURLToPath(import.meta.url)),"..");const dir=mkdtempSync(join(tmpdir(),"zoma-res-"));
for(const n of ["resilience","cart-storage"]){const src=readFileSync(join(root,"lib",`${n}.ts`),"utf8");writeFileSync(join(dir,`${n}.mjs`),ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText);}
const r=await import(pathToFileURL(join(dir,"resilience.mjs")).href);const c=await import(pathToFileURL(join(dir,"cart-storage.mjs")).href);
const read=p=>readFileSync(join(root,p),"utf8");let p=0,f=0;const check=(n,ok)=>{ok?p++:f++;console.log(`${ok?"✓":"✗"} ${n}`);};
const fp=r.cartFingerprint([{id:"a",size:"M",quantity:2}]);check("fingerprint stable",fp===r.cartFingerprint([{id:"a",size:"M",quantity:2}]));
check("key rotates on cart change",r.shouldRotateCheckoutKey({key:"1234567890abcdef",fingerprint:fp},"other"));
check("key kept same cart after refresh",!r.shouldRotateCheckoutKey({key:"1234567890abcdef",fingerprint:fp},fp));
check("large order flagged whatsapp",r.assessOrderRisk({total:3000,quantity:1,recentOrders:0,cancelledOrReturned:0,samePhonePending:0}).needsWhatsAppConfirmation);
check("repeat phone flagged",r.assessOrderRisk({total:100,quantity:1,recentOrders:3,cancelledOrReturned:0,samePhonePending:0}).flags.includes("repeat_phone_24h"));
check("normal order clean",r.assessOrderRisk({total:500,quantity:2,recentOrders:0,cancelledOrReturned:0,samePhonePending:0}).score===0);
check("captcha only configured+risky",r.captchaRequired({configured:true,riskScore:35,recentOrders:0})&&!r.captchaRequired({configured:false,riskScore:100,recentOrders:9}));
check("price change message",r.cartChangeMessages([{title:"بيجامة",oldPrice:100,currentPrice:120,quantity:1,stock:5,available:true}]).join(" ").includes("اتحدّث"));
check("stock change message",r.cartChangeMessages([{title:"بيجامة",quantity:3,stock:1,available:true}]).join(" ").includes("بقى 1"));
check("uncertain network",r.isUncertainCheckoutError({})&&r.isUncertainCheckoutError({response:{status:503}})&&!r.isUncertainCheckoutError({response:{status:400}}));
const migrated=c.migrateCartState({items:[{id:"a",title:"بيجامة",category:"بيجامات",price:100,imageURLs:["x.jpg"],quantity:1}],governorate:"القاهرة",checkoutAttempt:{key:"1234567890abcdef",fingerprint:fp,uncertain:true}},4);
check("persisted attempt survives migrate",migrated.checkoutAttempt?.uncertain===true&&c.CART_STORAGE_VERSION===4);
for(const [name,file,needle] of [
 ["checkout timeout+status","app/(routes)/checkout/page.tsx","/api/checkout/status"],["draft persist","app/(routes)/checkout/page.tsx","CHECKOUT_DRAFT_KEY"],["offline banner","app/layout.tsx","OfflineBanner"],["offline page whatsapp","app/offline/page.tsx","ZOMA_WHATSAPP_NUMBER"],["service worker","public/sw.js","/offline"],["safe image beacon","components/safe-image.tsx","/api/image-health"],["cart transparency","app/(routes)/cart/page.tsx","cartChangeMessages"],["risk schema","prisma/schema.prisma","needsWhatsAppConfirmation"],["admin risk badge","app/(admin)/admin/orders/_components/table-orders.tsx","يحتاج تأكيد واتساب"],["health","app/api/health/route.ts","database"],["backup script","scripts/backup-export.mjs","sha256"],["captcha server","app/api/checkout/route.ts","siteverify"],["maintenance","app/api/checkout/route.ts","maintenanceResponse"],["skeleton","app/(routes)/loading.tsx","animate-pulse"],["alert hook","lib/admin-alert-server.ts","ADMIN_ALERT_WEBHOOK_URL"],["cart validate ids typed string[]","app/api/cart/validate/route.ts","const ids: string[]"],["safe image alt","components/safe-image.tsx","alt={props.alt"]])check(name,read(file).includes(needle));
console.log(`zoma-resilience: ${p}/${p+f}`);if(f)process.exit(1);
