// ZOMA Bosta customer checks — node scripts/test-zoma-bosta-customer.mjs
// 2026-12-28: Mo approved customer-facing Bosta details, ALL gated on
// the admin Bosta toggle: off = zero Bosta mention anywhere she sees.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const dir = mkdtempSync(join(tmpdir(), "bosta-customer-"));
async function loadTs(path, name, rewrites = {}) {
  let src = read(path);
  for (const [from, to] of Object.entries(rewrites)) src = src.split(from).join(to);
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  const file = join(dir, name);
  writeFileSync(file, outputText);
  return import(pathToFileURL(file).href);
}
const b = await loadTs("lib/bosta.ts", "bosta.mjs");
// tracking.ts imports checkout/order-status/exchange (types mostly);
// stub the runtime imports it actually calls.
writeFileSync(join(dir, "checkout.mjs"), "export const roundMoney=(n)=>Math.round(n*100)/100;\n");
writeFileSync(
  join(dir, "order-status.mjs"),
  `export const fulfillmentStatus=(s)=>["pending_confirmation","preparing","shipped","delivered","cancelled","returned"].includes(s)?s:(s==="paid"?"preparing":"pending_confirmation");
   export const isOrderPaid=(o)=>Boolean(o.isPaid)||o.status==="paid";\n`
);
writeFileSync(join(dir, "exchange.mjs"), "export {};\n");
const tracking = await loadTs("lib/tracking.ts", "tracking.mjs", {
  "@/lib/checkout": "./checkout.mjs",
  "@/lib/exchange": "./exchange.mjs",
  "@/lib/order-status": "./order-status.mjs",
  "@/lib/bosta": "./bosta.mjs",
});

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

// Customer status mapping: human lines, never warehouse wording.
check("out for delivery", b.bostaCustomerStatus("خرجت للتوصيل", "shipped").text === "طلبك خرج للتوصيل");
check("out courier note", b.bostaCustomerStatus("خرجت للتوصيل", "shipped").courierNote === true);
check("warehouse -> in transit", b.bostaCustomerStatus("وصلت مخزن Bosta", "shipped").text === "طلبك في الطريق");
check("route -> in transit", b.bostaCustomerStatus("اتخصص خط سير للشحنة", "shipped").text === "طلبك في الطريق");
check("pickup -> in transit", b.bostaCustomerStatus("تم طلب الاستلام من Bosta", "shipped").text === "طلبك في الطريق");
check("delivered", b.bostaCustomerStatus("تم التوصيل", "delivered").tone === "done");
check("exception friendly", b.bostaCustomerStatus("في مشكلة في التوصيل — محتاجة متابعة", "shipped").text.includes("هنكلمك"));
check("lost not alarming", !b.bostaCustomerStatus("الشحنة مفقودة عند Bosta — محتاجة متابعة", "shipped").text.includes("مفقودة"));
check("damaged not alarming", !b.bostaCustomerStatus("الشحنة تالفة عند Bosta — محتاجة متابعة", "shipped").text.includes("تالفة"));
check("terminated friendly", b.bostaCustomerStatus("الشحنة اتلغت عند Bosta", "cancelled").tone === "problem");
check("returned", b.bostaCustomerStatus("رجعت للمتجر", "returned").tone === "returned");
check("unknown label generic", b.bostaCustomerStatus("حالة Bosta رقم 99", "shipped").text === "طلبك في الطريق");
check("null label generic", b.bostaCustomerStatus(null, "shipped").text === "طلبك في الطريق");
check("no raw code leaks", !b.bostaCustomerStatus("حالة Bosta رقم 99", "shipped").text.includes("99"));

// COD amount to prepare.
check("cod unpaid", b.codAmountToPrepare({ paymentMethod: "cod", isPaid: false, status: "shipped", total: 548 }) === 548);
check("cod paid -> null", b.codAmountToPrepare({ paymentMethod: "cod", isPaid: true, status: "shipped", total: 548 }) === null);
check("online -> null", b.codAmountToPrepare({ paymentMethod: "online", isPaid: false, status: "shipped", total: 548 }) === null);
check("delivered -> null", b.codAmountToPrepare({ paymentMethod: "cod", isPaid: false, status: "delivered", total: 548 }) === null);
check("cancelled -> null", b.codAmountToPrepare({ paymentMethod: "cod", isPaid: false, status: "cancelled", total: 548 }) === null);
check("zero -> null", b.codAmountToPrepare({ paymentMethod: "cod", isPaid: false, status: "shipped", total: 0 }) === null);

// Tracking payload gating: off = zero Bosta fields even with shipment.
const order = {
  orderNumber: "ZOMA-TEST1", status: "shipped", paymentMethod: "cod",
  isPaid: false, governorate: "القاهرة", subtotal: 478, shippingCost: 70,
  total: 548, createdAt: new Date(), orderItems: [], exchangeRequests: [],
  bostaTrackingNumber: "123456789", bostaStatus: "خرجت للتوصيل",
};
const off = tracking.toTrackingPayload(order, { bostaEnabled: false });
check("off tracking number null", off.bostaTrackingNumber === null);
check("off tracking url null", off.bostaTrackingUrl === null);
check("off customer status null", off.bostaCustomerStatus === null);
check("off cod line null", off.codAmountToPrepare === null);
const absent = tracking.toTrackingPayload(order);
check("absent option = off", absent.bostaTrackingNumber === null && absent.codAmountToPrepare === null);
const on = tracking.toTrackingPayload(order, { bostaEnabled: true });
check("on tracking number", on.bostaTrackingNumber === "123456789");
check("on tracking url", on.bostaTrackingUrl.includes("bosta.co/tracking-shipment"));
check("on status human", on.bostaCustomerStatus.text === "طلبك خرج للتوصيل");
check("on cod amount", on.codAmountToPrepare === 548);
const noShipment = tracking.toTrackingPayload(
  { ...order, bostaTrackingNumber: null, bostaStatus: null },
  { bostaEnabled: true }
);
check("enabled no shipment status null", noShipment.bostaCustomerStatus === null);
check("enabled no shipment cod still shown", noShipment.codAmountToPrepare === 548);

// Source gating: every customer surface checks the toggle.
const checkout = read("app/(routes)/checkout/page.tsx");
check("checkout trust gated", checkout.includes("bostaEnabled ?") && checkout.includes("الشحن والتوصيل عن طريق Bosta"));
check("checkout reads gate", checkout.includes("data.bostaEnabled === true"));
const info = read("components/gallery/info.tsx");
check("product trust gated", info.includes("bostaEnabled ?") && info.includes("الشحن والتوصيل عن طريق Bosta"));
const view = read("components/order-tracking-view.tsx");
check("tracking courier note", view.includes("المندوب هيكلمك قبل ما يوصل"));
check("tracking cod line", view.includes("جهزي") && view.includes("codAmountToPrepare"));
const confirmation = read("app/(routes)/checkout/confirmation/page.tsx");
check("confirmation cod gated", confirmation.includes("bostaEnabled &&") && confirmation.includes("جهزي"));
const shippingApi = read("app/api/shipping/route.ts");
check("shipping api exposes gate", shippingApi.includes("bostaEnabled,"));
const settings = read("lib/store-settings-server.ts");
check("server gate default off", settings.includes("parseBostaEnabled(map[BOSTA_ENABLED_KEY])"));

console.log(`zoma-bosta-customer: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
