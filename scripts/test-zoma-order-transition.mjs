// ZOMA order-transition checks —
// run: node scripts/test-zoma-order-transition.mjs
// Mo approved 2026-12-28: fix the empty-cart flash after a successful
// order («اهم حاجه الاحترافيه... وطبعا اهم حاجه السلاسه»). Root cause:
// finishOrder cleared the cart before router.push resolved, so the
// checkout empty branch rendered during the navigation gap.
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const page = read("app/(routes)/checkout/page.tsx");
const css = read("app/globals.css");

let pass = 0,
  fail = 0;
function check(name, cond) {
  if (cond) pass++;
  else {
    fail++;
    console.log("FAIL", name);
  }
}

// Finishing flag exists and is set BEFORE the cart is cleared, so the
// empty branch is unreachable in the success render.
check("orderFinishing state", page.includes("const [orderFinishing, setOrderFinishing] = useState(false);"));
check("finishOrder sets flag before removeAllCart",
  page.indexOf("setOrderFinishing(true)") > -1 &&
  page.indexOf("setOrderFinishing(true)") < page.indexOf("removeAllCart();router.push"));
check("cart-clear timing unchanged (clear then push)",
  page.includes('removeAllCart();router.push("/checkout/confirmation")'));
check("finishing = submitting || orderFinishing",
  page.includes("const finishing = submitting || orderFinishing;"));

// Transition branch wins over the empty branch while finishing; the
// genuine empty cart still shows «سلتك فارغة» unchanged.
check("transition branch gated on empty+finishing",
  page.includes("{items.length === 0 && finishing ? ("));
check("transition copy", page.includes("جاري تأكيد طلبك…") && page.includes("لحظة واحدة وهنوصلك لصفحة تأكيد الطلب."));
check("transition is a polite status", page.includes('aria-live="polite"') && page.includes('aria-busy="true"'));
check("transition footprint avoids collapse", page.includes("min-h-[58dvh]"));
check("genuine empty state kept after transition branch",
  page.indexOf(") : items.length === 0 ? (") > page.indexOf("جاري تأكيد طلبك") &&
  page.includes("سلتك فارغة.") && page.includes("كمّلي تسوق"));

// Banners never sit above the transition state.
check("banners gated while finishing",
  page.includes("sanitizedNotice && !finishing") &&
  page.includes("uncertain && !finishing") &&
  page.includes("cartChanges.length && !finishing"));

// checkOrderStatus recovery path goes through the same finishOrder.
check("checkOrderStatus uses finishOrder", page.includes("finishOrder(data.order)"));

// Confirmation page prefetched while filling the form.
check("confirmation prefetched", page.includes('router.prefetch("/checkout/confirmation")'));

// Order logic untouched: submitting only resets on error, idempotency kept.
check("submitting reset only in catch",
  (page.match(/setSubmitting\(false\)/g) || []).length === 1);
check("idempotency key kept", page.includes("idempotencyKey: ensureCheckoutAttempt()"));

// Animation: CSS only, draw-in check, reduced-motion fully static with
// the finished drawing as the base state.
check("transition fade/scale keyframes", css.includes("@keyframes order-transition-in"));
check("ring/check draw keyframes", css.includes("@keyframes order-transition-draw"));
check("dots keyframes", css.includes("@keyframes order-transition-dot"));
check("check base state is fully drawn",
  css.includes(".order-transition-check {\n  stroke-dasharray: 100;\n  stroke-dashoffset: 0;"));
check("reduced motion disables transition animation",
  /@media \(prefers-reduced-motion: reduce\) \{\n  \.order-transition,/.test(css));

console.log(`zoma-order-transition: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
