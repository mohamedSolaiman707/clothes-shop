// Smart-recovery unit checks — run: node scripts/test-smart-recovery.mjs
// Transpiles lib/smart-recovery.ts (+ its lib/checkout.ts dependency)
// with the project's own typescript devDependency (no new packages)
// and exercises the pure logic: phone validation, wa.me links, cart
// signature/subtotal/snapshot cleaning, restock eligibility, price
// drop detection, message building, age labels. Token sign/verify is
// server-only (secrets) and mirrors the proven tracking-token code.

import { readFileSync, writeFileSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "smart-recovery-"));

function transpile(name, outName, replacements = {}) {
  let source = readFileSync(join(root, "lib", name), "utf8");
  for (const [from, to] of Object.entries(replacements)) {
    source = source.split(from).join(to);
  }
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
  });
  writeFileSync(join(dir, outName), outputText);
}

transpile("checkout.ts", "checkout.mjs");
transpile("smart-recovery.ts", "smart-recovery.mjs", {
  '"./checkout"': '"./checkout.mjs"',
});
const recovery = await import(
  pathToFileURL(join(dir, "smart-recovery.mjs")).href
);

let passed = 0;
let failed = 0;
function check(name, condition) {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`FAIL: ${name}`);
  }
}
function eq(name, actual, expected) {
  check(
    `${name} (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`,
    JSON.stringify(actual) === JSON.stringify(expected)
  );
}

const {
  isValidEgyptianMobile,
  whatsappNumberFor,
  whatsappLink,
  cartSignature,
  savedCartSubtotal,
  cleanSavedCartLines,
  stockAlertDedupeKey,
  isRestockReady,
  isPriceDrop,
  priceDropPercent,
  buildCartRecoveryMessage,
  buildRestockMessage,
  buildPriceDropMessage,
  ageLabel,
  isSavedCartStatus,
  isStockAlertStatus,
} = recovery;

// --- Phone ---
check("valid mobile", isValidEgyptianMobile("01012345678"));
check("valid mobile spaced", isValidEgyptianMobile("0101 234 5678"));
check("short rejected", !isValidEgyptianMobile("010123"));
check("landline rejected", !isValidEgyptianMobile("0223456789"));
check("non-string rejected", !isValidEgyptianMobile(1012345678));
eq("wa number", whatsappNumberFor("01012345678"), "201012345678");
check(
  "wa link encoded",
  whatsappLink("01012345678", "أهلًا بيكي").startsWith(
    "https://wa.me/201012345678?text="
  )
);

// --- Saved cart ---
const lines = [
  { productId: "p1", title: "تيشيرت", color: "أسود", size: "L", quantity: 2, unitPrice: 300, variantId: "v1" },
  { productId: "p2", title: "بنطلون", color: null, size: "32", quantity: 1, unitPrice: 450.5, variantId: "v2" },
];
eq("subtotal", savedCartSubtotal(lines), 1050.5);
eq(
  "signature order-independent",
  cartSignature(lines),
  cartSignature([lines[1], lines[0]])
);
check(
  "signature changes with quantity",
  cartSignature(lines) !==
    cartSignature([{ ...lines[0], quantity: 1 }, lines[1]])
);
eq("clean lines drops junk", cleanSavedCartLines([null, { productId: "x" }, lines[0]]).length, 1);
eq("clean lines non-array", cleanSavedCartLines("nope"), []);
eq(
  "clean lines clamps quantity",
  cleanSavedCartLines([{ ...lines[0], quantity: 500 }])[0].quantity,
  99
);
check("saved cart status ok", isSavedCartStatus("contacted"));
check("saved cart status junk", !isSavedCartStatus("sent"));

// --- Restock alerts ---
eq(
  "dedupe key",
  stockAlertDedupeKey({ phone: "0101 234 5678", productId: "p1", color: "أسود", size: "L" }),
  "01012345678|p1|أسود|L"
);
check("ready when stock back", isRestockReady({ status: "waiting", variantStock: 3 }));
check("not ready at zero", !isRestockReady({ status: "waiting", variantStock: 0 }));
check("not ready when sent", !isRestockReady({ status: "sent", variantStock: 3 }));
check("not ready unknown stock", !isRestockReady({ status: "waiting", variantStock: null }));
check("stock alert status ok", isStockAlertStatus("waiting"));
check("stock alert status junk", !isStockAlertStatus("pending"));

// --- Price drops ---
check("drop detected", isPriceDrop({ priceAtAdd: 500, currentPrice: 400 }));
check("same price no drop", !isPriceDrop({ priceAtAdd: 500, currentPrice: 500 }));
check("rise no drop", !isPriceDrop({ priceAtAdd: 500, currentPrice: 600 }));
check("no snapshot no claim", !isPriceDrop({ priceAtAdd: null, currentPrice: 400 }));
check(
  "already notified same drop",
  !isPriceDrop({ priceAtAdd: 500, currentPrice: 400, alertSentPrice: 400 })
);
check(
  "further drop re-arms",
  isPriceDrop({ priceAtAdd: 500, currentPrice: 350, alertSentPrice: 400 })
);
eq("drop percent", priceDropPercent(500, 400), 20);
eq("drop percent none", priceDropPercent(500, 500), 0);

// --- Messages: honest, link present, opt-out present ---
const cartMsg = buildCartRecoveryMessage({
  customerName: "مريم أحمد",
  lines,
  subtotal: 1050.5,
  recoveryUrl: "https://zayy-eg.vercel.app/recover/abc.def",
  storeName: "زيّ",
});
check("cart msg greets by first name", cartMsg.includes("مريم"));
check("cart msg has recovery link", cartMsg.includes("/recover/abc.def"));
check("cart msg lists items", cartMsg.includes("تيشيرت") && cartMsg.includes("بنطلون"));
check("cart msg opt-out", cartMsg.includes("إيقاف"));

const restockMsg = buildRestockMessage({
  productTitle: "فستان",
  color: "أحمر",
  size: "M",
  productUrl: "https://zayy-eg.vercel.app/product/p9",
  storeName: "زيّ",
});
check("restock msg names variant", restockMsg.includes("أحمر") && restockMsg.includes("مقاس M"));
check("restock msg link", restockMsg.includes("/product/p9"));
check("restock msg opt-out", restockMsg.includes("إيقاف"));

const dropMsg = buildPriceDropMessage({
  productTitle: "هودي",
  priceAtAdd: 800,
  currentPrice: 600,
  productUrl: "https://zayy-eg.vercel.app/product/p7",
  storeName: "زيّ",
});
check("drop msg prices", dropMsg.includes("٨٠٠") || dropMsg.includes("800"));
check("drop msg link", dropMsg.includes("/product/p7"));

// --- Age labels ---
const now = new Date("2026-12-16T12:00:00Z");
eq("age minutes", ageLabel(new Date("2026-12-16T11:30:00Z"), now), "من 30 دقيقة");
eq("age hour", ageLabel(new Date("2026-12-16T11:00:00Z"), now), "من ساعة");
eq("age hours", ageLabel(new Date("2026-12-16T07:00:00Z"), now), "من 5 ساعة");
eq("age day", ageLabel(new Date("2026-12-15T12:00:00Z"), now), "من يوم");
eq("age days", ageLabel(new Date("2026-12-13T12:00:00Z"), now), "من 3 يوم");

console.log(`smart-recovery: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
