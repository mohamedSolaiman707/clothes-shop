import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const info = read("components/gallery/info.tsx");
const cart = read("app/(routes)/cart/page.tsx");
const summary = read("app/(routes)/cart/_components/summary.tsx");
const checkout = read("app/(routes)/checkout/page.tsx");
const confirmation = read("app/(routes)/checkout/confirmation/page.tsx");
const save = read("components/recovery/save-cart-box.tsx");
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

check("buy now present", info.includes("اشتري الآن"));
check("buy now goes checkout", info.includes('router.push("/checkout")'));
check("added sheet", info.includes("تمت الإضافة إلى سلتك") && info.includes("كمّلي تسوق"));
check("sheet checkout CTA", info.includes("إتمام الطلب"));
check("no governorate gate in cart summary", !summary.includes("governorate") && !summary.includes("محافظة الشحن"));
check("cart sticky checkout", summary.includes("bottom-14") && summary.includes("إتمام الطلب"));
check("cart free shipping bar", summary.includes("FreeShippingProgress"));
check("cart empty CTA", cart.includes("كمّلي تسوق"));
check("save cart quiet link", save.includes("هكمّل بعدين؟") && save.includes("useState(false)"));
check("checkout summary collapsible mobile", checkout.includes("summaryOpen") && checkout.includes("lg:block"));
check("summary order first mobile", checkout.includes('order-1 rounded-[28px]') && checkout.includes("lg:order-2"));
check("COD trust line", checkout.includes("الدفع عند الاستلام") && checkout.includes("هتدفعي كاش"));
check("no disabled online payment", !checkout.includes("دفع أونلاين") && !checkout.includes("CreditCard"));
check("coupon collapsed", checkout.includes("عندك كود خصم؟") && checkout.includes("couponOpen"));
check("gift collapsed", checkout.includes("دي هدية؟") && checkout.includes("giftOpen"));
check("sticky confirm COD", checkout.includes("الإجمالي عند الاستلام") && checkout.includes("تأكيد الطلب"));
check("reminder consent present once", (checkout.match(/recoveryConsent/g) || []).length >= 3 && checkout.includes("تذكير واتساب واحد"));
check("governorate once in checkout form", (checkout.match(/id="checkoutGovernorate"/g) || []).length === 1);
check("server payload identifiers only", checkout.includes("idempotencyKey: idempotencyKeyRef.current") && checkout.includes('paymentMethod: "cod"'));
check("feminine confirmation", confirmation.includes("كمّلي تسوق") && confirmation.includes("تابعي حالة طلبك"));
for (const [name, src] of [["cart", cart + summary], ["checkout", checkout], ["confirmation", confirmation], ["save", save]]) {
  check(`${name} no black border/hard shadow/orange`, !src.includes("border-ink") && !src.includes("shadow-hard") && !src.includes("FF4D00") && !src.includes("bg-ink"));
}
console.log(`zoma-checkout-flow-a: ${passed}/${passed} passed`);
