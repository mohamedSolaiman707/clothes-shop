"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { http as axios } from "@/lib/http";
import { toast } from "@/lib/toast";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import useCart from "@/hooks/use-cart";
import { formatPrice } from "@/lib/format";
import {
  classifyRecoveredItem,
  isUnspecifiedColor,
  variantSizeName,
} from "@/lib/smart-recovery";
import { effectivePrice } from "@/lib/variants";
import { imageUrlForColor, resolveImageUrl } from "@/lib/images";
import type { Product, ProductVariant } from "@/types";

// Smart-recovery phase: signed recovery link landing («سلتك محفوظة»).
// Restores the saved lines into the cart at CURRENT prices and stock
// caps (the snapshot never sets money — checkout recomputes), then
// sends her to checkout. One-tap opt-out deletes the saved cart.
//
// Recover-fix phase: NEVER a dead-end while anything is purchasable.
// Matching tolerates whitespace/case, size aliases (2XL=XXL) and
// null/Default color; when the exact color+size sold out but the same
// product has other variants in stock, she picks an alternative in
// one tap on this page; available lines restore even when others
// don't; only a product with no purchasable variant at all is
// «خلصت», and then similar in-stock products are suggested.
interface RecoveredItem {
  product: Product;
  color: string | null;
  size: string | null;
  quantity: number;
}

const RecoverPage = () => {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [items, setItems] = useState<RecoveredItem[] | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [missingCount, setMissingCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const [deleted, setDeleted] = useState(false);
  // Chosen alternative variant id per item index.
  const [chosen, setChosen] = useState<Record<number, string>>({});

  useEffect(() => {
    let cancelled = false;
    axios
      .get(`/api/saved-cart/${params.token}`)
      .then(({ data }) => {
        if (cancelled) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setSimilar(Array.isArray(data.similar) ? data.similar : []);
        setMissingCount(Number(data.missingCount) || 0);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [params.token]);

  const classified = useMemo(
    () =>
      (items ?? []).map((item) =>
        classifyRecoveredItem(item.product.variants, item.color, item.size)
      ),
    [items]
  );

  const restoreAndCheckout = () => {
    if (!items) return;
    const cart = useCart.getState();
    if (
      cart.items.length > 0 &&
      !window.confirm(
        "عندك سلة حالية فيها قطع. استرجاع السلة المحفوظة هيستبدلها. تكمل؟"
      )
    ) {
      return;
    }
    cart.removeAllCart();
    let added = 0;
    let skipped = 0;
    items.forEach((item, index) => {
      const product = item.product;
      const { state, variant, alternatives } = classified[index];
      if (state === "ready" && !variant) {
        // Legacy product without variants — no stock figure exists.
        cart.addItem(
          { ...product, size: item.size ?? undefined },
          item.quantity,
          { showToast: false }
        );
        added += 1;
        return;
      }
      const picked: ProductVariant | undefined =
        state === "ready"
          ? variant
          : alternatives.find((v) => v.id && v.id === chosen[index]);
      if (!picked || picked.stock <= 0) {
        skipped += 1;
        return;
      }
      cart.addItem(
        {
          ...product,
          price: effectivePrice(product, picked),
          finalPrice: undefined,
          size: variantSizeName(picked) || item.size || undefined,
          color: picked.color,
          variantId: picked.id,
          stock: picked.stock,
        },
        Math.min(item.quantity, picked.stock),
        { showToast: false }
      );
      added += 1;
    });
    if (added === 0) {
      // Nothing restored yet: if alternatives exist she just hasn't
      // picked one — stay on the page and say so, never dump to /shop.
      const hasAlternatives = classified.some(
        (c) => c.state === "alternative"
      );
      toast.error(
        hasAlternatives
          ? "المقاس المختار خلص، اختار بديل متاح من تحت كل قطعة وكمّل."
          : "القطع دي خلصت للأسف، بس فيه بدائل قريبة تحت."
      );
      return;
    }
    toast.success(
      skipped > 0
        ? "رجعنا المتاح من سلتك، والباقي خلص للأسف."
        : "رجعنا سلتك زي ما هي ✓"
    );
    router.push("/checkout");
  };

  const optOut = async () => {
    try {
      await axios.delete(`/api/saved-cart/${params.token}`);
      setDeleted(true);
      toast.success("اتمسحت السلة المحفوظة، ومش هنبعت تذكير تاني.");
    } catch {
      toast.error("معرفناش نمسحها دلوقتي. حاول مرة أخرى.");
    }
  };

  const anyPurchasable = classified.some((c) => c.state !== "unavailable");

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:py-8 sm:px-6 lg:px-8">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          سلتك محفوظة
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>

        {deleted ? (
          <div className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 text-center shadow-hard sm:mt-8 sm:p-6">
            <p className="text-lg font-extrabold">اتمسحت السلة المحفوظة ✓</p>
            <p className="mt-2 font-semibold text-neutral-600">
              مش هنبعتلك أي تذكير تاني. أهلًا بيك في أي وقت.
            </p>
            <Button
              asChild
              className="mt-5 h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
            >
              <Link href="/shop">تسوّق الآن</Link>
            </Button>
          </div>
        ) : failed ? (
          <div className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 text-center shadow-hard sm:mt-8 sm:p-6">
            <p className="text-lg font-extrabold">الرابط ده مش صالح</p>
            <p className="mt-2 font-semibold text-neutral-600">
              ممكن تكون السلة اتمسحت أو الرابط اتغير. تقدر تبدأ سلة جديدة
              من المتجر.
            </p>
            <Button
              asChild
              className="mt-5 h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
            >
              <Link href="/shop">تسوّق الآن</Link>
            </Button>
          </div>
        ) : !items ? (
          <p className="mt-6 font-bold sm:mt-8 text-neutral-500">بنجيب سلتك…</p>
        ) : items.length === 0 ? (
          <div className="mt-6 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-5 text-center shadow-hard sm:mt-8 sm:p-6">
            <p className="text-lg font-extrabold">القطع دي مبقتش متاحة</p>
            <Button
              asChild
              className="mt-5 h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
            >
              <Link href="/shop">شوف الجديد</Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="mt-6 space-y-3">
              {items.map((item, index) => {
                const { state, variant, alternatives } = classified[index];
                const picked =
                  state === "alternative"
                    ? alternatives.find((v) => v.id && v.id === chosen[index])
                    : variant;
                const unitPrice = effectivePrice(
                  item.product,
                  picked ?? variant ?? null
                );
                const savedLabel = [
                  isUnspecifiedColor(item.color) ? null : item.color,
                  item.size ? `مقاس ${item.size}` : null,
                ]
                  .filter(Boolean)
                  .join(" / ");
                return (
                  <li
                    key={index}
                    className="rounded-[1.5rem] border border-[#BFE3D2] bg-white p-4 shadow-hard"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {resolveImageUrl(
                          imageUrlForColor(item.product, item.color)
                        ) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={
                              resolveImageUrl(
                                imageUrlForColor(item.product, item.color)
                              ) as string
                            }
                            alt={item.product.title}
                            className="h-14 w-12 shrink-0 rounded-2xl border border-[#BFE3D2] object-cover sm:h-16 sm:w-14"
                          />
                        ) : null}
                        <div>
                        <p className="font-extrabold">{item.product.title}</p>
                        <p className="text-sm font-semibold text-neutral-500">
                          {savedLabel}
                          {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                          {state === "alternative"
                            ? " — المقاس ده خلص"
                            : state === "unavailable"
                              ? " — خلصت الكمية"
                              : ""}
                        </p>
                        </div>
                      </div>
                      <p className="font-extrabold text-brand">
                        {formatPrice(unitPrice * item.quantity)}
                      </p>
                    </div>
                    {state === "alternative" && (
                      <div className="mt-3 border-t-2 border-dashed border-neutral-200 pt-3">
                        <p className="text-sm font-extrabold">
                          اختار بديل متاح من نفس القطعة:
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {alternatives.map((alt) => {
                            const altSize = variantSizeName(alt);
                            const label = [
                              isUnspecifiedColor(alt.color)
                                ? null
                                : alt.color,
                              altSize ? `مقاس ${altSize}` : null,
                            ]
                              .filter(Boolean)
                              .join(" / ");
                            const isChosen =
                              !!alt.id && chosen[index] === alt.id;
                            return (
                              <button
                                key={alt.id ?? label}
                                type="button"
                                onClick={() =>
                                  alt.id &&
                                  setChosen((prev) => ({
                                    ...prev,
                                    [index]: alt.id as string,
                                  }))
                                }
                                className={
                                  isChosen
                                    ? "min-h-11 border-2 border-ink bg-ink px-3 py-2 text-sm font-extrabold text-paper shadow-hard"
                                    : "min-h-11 border-2 border-ink bg-white px-3 py-2 text-sm font-extrabold text-ink hover:bg-paper"
                                }
                              >
                                {label || "متاح"}
                                {isChosen ? " ✓" : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {missingCount > 0 && (
              <p className="mt-3 text-sm font-bold text-neutral-500">
                فيه {missingCount} قطعة مبقتش متاحة وشلناها من السلة.
              </p>
            )}
            {similar.length > 0 && (
              <div className="mt-6">
                <p className="font-extrabold">بدائل قريبة ومتاحة دلوقتي:</p>
                <ul className="mt-3 grid grid-cols-2 gap-3">
                  {similar.map((product) => (
                    <li
                      key={product.id}
                      className="rounded-[1.5rem] border border-[#BFE3D2] bg-white p-3 shadow-hard"
                    >
                      <Link href={`/product/${product.id}`} prefetch>
                        <p className="font-extrabold">{product.title}</p>
                        <p className="mt-1 font-extrabold text-brand">
                          {formatPrice(effectivePrice(product))}
                        </p>
                        <p className="mt-1 text-sm font-bold text-neutral-500 underline underline-offset-4">
                          شوفها واختار مقاسك
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {anyPurchasable ? (
              <Button
                onClick={restoreAndCheckout}
                className="mt-5 h-12 w-full text-sm sm:mt-6 sm:h-14 sm:text-base border-2 border-ink bg-brand font-extrabold text-white shadow-hard hover:bg-ink"
              >
                كمّل الطلب — الدفع عند الاستلام
              </Button>
            ) : (
              <Button
                asChild
                className="mt-5 h-12 w-full text-sm sm:mt-6 sm:h-14 sm:text-base border-2 border-ink bg-brand font-extrabold text-white shadow-hard hover:bg-ink"
              >
                <Link href="/shop">شوف الجديد في المتجر</Link>
              </Button>
            )}
            <button
              type="button"
              onClick={optOut}
              className="mt-4 w-full text-center text-sm font-bold text-neutral-500 underline underline-offset-4 hover:text-ink"
            >
              امسح السلة المحفوظة ومتجبليش تذكير تاني
            </button>
          </>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default RecoverPage;
