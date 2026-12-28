// ZOMA Bosta prep checks — run: node scripts/test-zoma-bosta-prep.mjs
// 2026-12-28: Mo contacted Bosta for API access; the store must be
// ready to connect the moment the key arrives, and fully dormant
// until then. No real Bosta calls anywhere in this suite.
import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const dir = mkdtempSync(join(tmpdir(), "bosta-prep-"));
const { outputText } = ts.transpileModule(read("lib/bosta.ts"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const modulePath = join(dir, "bosta.mjs");
writeFileSync(modulePath, outputText);
const b = await import(pathToFileURL(modulePath).href);

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else { fail++; console.log("FAIL", name); }
}

// Dormant by default.
check("enabled absent -> off", b.parseBostaEnabled(undefined) === false);
check("enabled garbage -> off", b.parseBostaEnabled("yes") === false);
check("enabled true -> on", b.parseBostaEnabled("true") === true);
check("pickup garbage -> empty", b.parseBostaPickup("nope").governorate === "");
check("readiness disabled", b.bostaReadiness({ enabled: false, keyConfigured: true }).reason.includes("فعّل"));
check("readiness no key", b.bostaReadiness({ enabled: true, keyConfigured: false }).reason.includes("مفتاح"));
check("readiness ready", b.bostaReadiness({ enabled: true, keyConfigured: true }).ready === true);

// Governorate mapping covers all 27 store governorates.
const govSource = read("lib/governorates.ts");
const govNames = [...govSource.matchAll(/"([^"]+)",/g)].map((m) => m[1]).slice(0, 27);
check("27 governorates found", govNames.length === 27);
check("all governorates mapped", govNames.every((g) => b.bostaCityForGovernorate(g)));
check("cairo mapped", b.bostaCityForGovernorate("القاهرة") === "Cairo");
check("red sea mapped", b.bostaCityForGovernorate("البحر الأحمر") === "Red Sea");
check("unmapped -> null", b.bostaCityForGovernorate("غير محددة") === null);

// Phone normalization.
check("phone local", b.normalizeBostaPhone("01014250577") === "01014250577");
check("phone +20", b.normalizeBostaPhone("+201014250577") === "01014250577");
check("phone arabic digits", b.normalizeBostaPhone("٠١٠١٤٢٥٠٥٧٧") === "01014250577");
check("phone invalid", b.normalizeBostaPhone("12345") === null);

// Payload builder.
const settings = {
  enabled: true,
  pickup: {
    governorate: "الغربية",
    district: "طنطا أول",
    address: "شارع الأشرف، مول إعمار الدلتا",
    contactName: "محمد سليمان",
    contactPhone: "01014724372",
  },
};
const order = {
  orderNumber: "ZOMA-TEST01",
  customerName: "مريم أحمد",
  customerPhone: "+201012120122",
  governorate: "القاهرة",
  address: "مدينة نصر، شارع مصطفى النحاس عمارة 5",
  total: 219,
  paymentMethod: "cod",
  isPaid: false,
  itemsCount: 3,
};
const built = b.buildBostaDeliveryPayload({
  order, settings, districtId: "dist-1", pickupDistrictId: "pick-1",
  webhookUrl: "https://zoma-eg.vercel.app/api/webhooks/bosta",
});
check("payload ok", built.ok === true);
check("payload type 10", built.payload.type === 10);
check("payload cod = total", built.payload.cod === 219);
check("payload reference", built.payload.businessReference === "ZOMA-TEST01" && built.payload.uniqueBusinessReference === "ZOMA-TEST01");
check("payload city", built.payload.dropOffAddress.city === "Cairo");
check("payload districtId", built.payload.dropOffAddress.districtId === "dist-1");
check("payload receiver phone", built.payload.receiver.phone === "01012120122");
check("payload pickup city", built.payload.pickupAddress.city === "Gharbia");
check("payload webhook", built.payload.webhookUrl.endsWith("/api/webhooks/bosta"));
const paidBuilt = b.buildBostaDeliveryPayload({
  order: { ...order, isPaid: true }, settings, districtId: "d", pickupDistrictId: "p",
});
check("payload cod 0 when paid", paidBuilt.payload.cod === 0);
const badGov = b.buildBostaDeliveryPayload({
  order: { ...order, governorate: "غير محددة" }, settings,
});
check("payload unmapped gov error", badGov.ok === false && badGov.error.includes("مش مربوطة"));
const badPhone = b.buildBostaDeliveryPayload({
  order: { ...order, customerPhone: "123" }, settings, districtId: "d",
});
check("payload bad phone error", badPhone.ok === false);
check("district from address", b.districtFromAddress(order.address) === "مدينة نصر");

// Pickup validation.
check("pickup valid", b.validateBostaPickup(settings.pickup, govNames) === null);
check("pickup bad gov", b.validateBostaPickup({ ...settings.pickup, governorate: "X" }, govNames) !== null);
check("pickup bad phone", b.validateBostaPickup({ ...settings.pickup, contactPhone: "1" }, govNames) !== null);

// Webhook state mapping + transitions.
check("state 41 shipped", b.mapBostaState(41).fulfillment === "shipped");
check("state 45 delivered+cod", b.mapBostaState(45).fulfillment === "delivered" && b.mapBostaState(45).codCollected === true);
check("state 46 returned", b.mapBostaState("46").fulfillment === "returned");
check("state 48 cancelled", b.mapBostaState(48).fulfillment === "cancelled");
check("state 47 exception record-only", b.mapBostaState(47).fulfillment === null);
check("state name delivered", b.mapBostaState("Delivered").fulfillment === "delivered");
check("state object", b.mapBostaState({ code: 30, value: "In transit" }).fulfillment === "shipped");
check("state unknown record-only", b.mapBostaState(999).fulfillment === null);
check("transition forward", b.canBostaTransition("preparing", "shipped") === true);
check("transition delivered terminal", b.canBostaTransition("delivered", "returned") === false);
check("transition backward blocked", b.canBostaTransition("shipped", "delivered") === true && b.canBostaTransition("delivered", "shipped") === false);
check("transition same idempotent", b.canBostaTransition("shipped", "shipped") === true);
check("transition returned from shipped", b.canBostaTransition("shipped", "returned") === true);

// Secret verification fails closed.
check("secret ok", b.verifyBostaWebhookSecret("s3cret", "s3cret") === true);
check("secret wrong", b.verifyBostaWebhookSecret("nope", "s3cret") === false);
check("secret unset fails closed", b.verifyBostaWebhookSecret("s3cret", null) === false);
check("secret missing fails", b.verifyBostaWebhookSecret(null, "s3cret") === false);

// Webhook event parsing.
const evt = b.parseBostaWebhookEvent({
  data: { _id: "del1", trackingNumber: "123456", businessReference: "ZOMA-TEST01", state: 45 },
});
check("event parsed", evt.deliveryId === "del1" && evt.trackingNumber === "123456" && evt.state.fulfillment === "delivered");
const flat = b.parseBostaWebhookEvent({ trackingNumber: 987, state: { code: 41 } });
check("event flat parsed", flat.trackingNumber === "987" && flat.state.fulfillment === "shipped");

// Wiring: env-only secrets, dormant guards, idempotency claim,
// webhook fail-closed, admin panel + orders button, schema fields.
const server = read("lib/bosta-server.ts");
check("env key server-only", server.includes("process.env.BOSTA_API_KEY") && server.includes("process.env.BOSTA_WEBHOOK_SECRET"));
check("authorization header", server.includes("Authorization: env.apiKey"));
check("idempotent existing shipment", server.includes("alreadyExisted: true"));
check("claim guard", server.includes("bostaShipmentClaimAt") && server.includes("claimed.count !== 1"));
check("district resolution via bosta lists", server.includes("/cities?countryId=") && server.includes("/districts"));
check("no key in client panel", !read("app/(admin)/admin/settings/_components/bosta-panel.tsx").includes("BOSTA_API_KEY"));
const webhook = read("app/api/webhooks/bosta/route.ts");
check("webhook fail closed 401", webhook.includes("verifyBostaWebhookSecret") && webhook.includes("status: 401"));
check("webhook unknown order 200", webhook.includes("unknown-order"));
check("webhook cod collected", webhook.includes("isPaid: true"));
const ordersTable = read("app/(admin)/admin/orders/_components/table-orders.tsx");
check("orders create button", ordersTable.includes("إنشاء شحنة Bosta"));
check("orders awb button", ordersTable.includes("بوليصة Bosta"));
const schema = read("prisma/schema.prisma");
check("schema bosta fields", schema.includes("bostaDeliveryId") && schema.includes("bostaTrackingNumber") && schema.includes("bostaLastEventAt"));
check("tracking shows bosta number", read("lib/tracking.ts").includes("bostaTrackingNumber"));

console.log(`zoma-bosta-prep: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
