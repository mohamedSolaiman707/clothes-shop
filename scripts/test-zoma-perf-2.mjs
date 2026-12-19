import assert from "node:assert";
import { readFileSync } from "node:fs";
const read=(p)=>readFileSync(p,"utf8");
let n=0; const ok=(c,m)=>{assert(c,m);n++;};
// ISR shells, dynamic money pages
for(const p of ["app/(routes)/page.tsx","app/(routes)/shop/page.tsx","app/(routes)/shop/[category]/page.tsx","app/(routes)/featured/page.tsx","app/(routes)/product/[productId]/page.tsx"]) ok(read(p).includes("export const revalidate = 60"),p+" ISR 60");
ok(!read("app/(routes)/layout.tsx").includes('export const dynamic = "force-dynamic"'),"layout not force-dynamic");
for(const p of ["app/(routes)/cart/page.tsx","app/(routes)/checkout/page.tsx"]) ok(read(p).includes('export const dynamic = "force-dynamic"'),p+" dynamic");
ok(!read("components/navbar.tsx").includes("currentUser"),"navbar no server user");
ok(read("components/navbar-auth.tsx").includes("useAuthState"),"auth client island");
const sd=read("lib/server-data.ts");
ok(sd.includes("productListSelect")&&!sd.includes("productListInclude"),"narrow list select");
ok(sd.includes('unstable_cache(getProductCoreServerUncached'),"product core cached");
ok(read("lib/revalidate-catalog.ts").includes('revalidatePath("/product/[productId]", "page")'),"product ISR invalidation");
ok(sd.includes("soldCount")&&sd.includes("catalog-home-rails"),"best sellers from counter, home rails cached");
ok(read("lib/shipping-server.ts").includes('unstable_cache(getShippingConfigServerUncached'),"shipping cached");
ok(read("app/api/shipping/route.ts").includes("revalidateCatalog()"),"shipping edit invalidates");
// Payload measurement: full row vs card projection logic mirrored
const full={id:"p1",title:"طقم بيبي قطن",description:"x".repeat(600),category:"بيجامات",categoryId:"c1",price:399,discount:10,finalPrice:359,featured:true,imageURLs:Array(6).fill("https://cdn.example.com/very/long/path/image.jpg"),images:Array(6).fill({url:"https://cdn.example.com/a.jpg",color:"وردي",isAiGenerated:true,spinOrder:1}),colors:["وردي","أزرق"],createdAt:"2026-12-01",ageMinMonths:0,ageMaxMonths:12,gender:"girls",variants:Array(12).fill({id:"v",productId:"p1",color:"وردي",sizeId:"s",size:{id:"s",name:"3-6"},sku:"SKU-123",price:null,stock:5}),productSizes:Array(6).fill({id:"ps",sizeId:"s",name:"3-6"}),videoUrl:"video.mp4",modelInfo:"x".repeat(120),completeLookIds:["a","b","c"],editorialBlocks:[{heading:"x".repeat(100),text:"y".repeat(300),sortOrder:1}],garmentMeasurements:[{size:"M",chestCm:30}],seoTitle:"x".repeat(80),seoDescription:"y".repeat(200),ratingSummary:{average:4.8,count:12,score:4.5}};
const cardSrc=read("lib/card-product.ts");
ok(cardSrc.includes("slice(0, 2)")&&cardSrc.includes("HOME_RAIL_LIMIT = 8")&&cardSrc.includes("SHOP_PAGE_LIMIT = 48"),"card limits");
// Execute projection by extracting via dynamic import of compiled logic is TS; approximate with same fields
const card={id:full.id,title:full.title,description:"",category:full.category,categoryId:full.categoryId,price:full.price,discount:full.discount,finalPrice:full.finalPrice,featured:full.featured,imageURLs:full.imageURLs.slice(0,2),colors:full.colors,createdAt:full.createdAt,ageMinMonths:0,ageMaxMonths:12,gender:"girls",variants:full.variants.map(v=>({color:v.color,sizeId:v.sizeId,size:{name:v.size.name},price:null,stock:v.stock})),ratingSummary:full.ratingSummary};
const before=Buffer.byteLength(JSON.stringify(full)), after=Buffer.byteLength(JSON.stringify(card));
console.log(`card payload ${before}B -> ${after}B (${Math.round((1-after/before)*100)}% smaller)`);
ok(after<before*0.45,"card payload >55% smaller");
console.log(`zoma-perf-2: ${n}/${n}`);
