"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import toast from "react-hot-toast";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import useCart from "@/hooks/use-cart";
import { formatPrice } from "@/lib/format";
import { effectivePrice } from "@/lib/variants";
import type { Product } from "@/types";

// Smart-recovery phase: signed recovery link landing («سلتك محفوظة»).
// Restores the exact saved lines into the cart at CURRENT prices and
// stock caps (the snapshot never sets money — checkout recomputes),
// then sends her to checkout. One-tap opt-out deletes the saved cart.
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
  const [missingCount, setMissingCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    axios
      .get(`/api/saved-cart/${params.token}`)
      .then(({ data }) => {
        if (cancelled) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setMissingCount(Number(data.missingCount) || 0);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [params.token]);

  const restoreAndCheckout = () => {
    if (!items) return;
    const cart = useCart.getState();
    cart.removeAllCart();
    let added = 0;
    for (const item of items) {
      const product = item.product;
      const variants = product.variants ?? [];
      if (variants.length > 0) {
        const variant = variants.find(
          (v) =>
            (v.color ?? "") === (item.color ?? "") &&
            (v.size?.name ?? "") === (item.size ?? "")
        );
        if (!variant || variant.stock <= 0) continue;
        cart.addItem(
          {
            ...product,
            price: effectivePrice(product, variant),
            finalPrice: undefined,
            size: item.size ?? undefined,
            color: variant.color,
            variantId: variant.id,
            stock: variant.stock,
          },
          Math.min(item.quantity, variant.stock),
          { showToast: false }
        );
        added += 1;
      } else {
        cart.addItem(
          { ...product, size: item.size ?? undefined },
          item.quantity,
          { showToast: false }
        );
        added += 1;
      }
    }
    if (added === 0) {
      toast.error("القطع دي خلصت للأسف. شوفي المتجر، فيه جديد.");
      router.push("/shop");
      return;
    }
    toast.success("رجعنا سلتك زي ما هي ✓");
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

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-black lg:text-4xl">
          سلتك محفوظة
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>

        {deleted ? (
          <div className="mt-8 border-2 border-ink bg-white p-6 text-center shadow-hard">
            <p className="text-lg font-black">اتمسحت السلة المحفوظة ✓</p>
            <p className="mt-2 font-semibold text-neutral-600">
              مش هنبعتلك أي تذكير تاني. أهلًا بيكي في أي وقت.
            </p>
            <Button
              asChild
              className="mt-5 h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand"
            >
              <Link href="/shop">تسوّق الآن</Link>
            </Button>
          </div>
        ) : failed ? (
          <div className="mt-8 border-2 border-ink bg-white p-6 text-center shadow-hard">
            <p className="text-lg font-black">الرابط ده مش صالح</p>
            <p className="mt-2 font-semibold text-neutral-600">
              ممكن تكون السلة اتمسحت أو الرابط اتغير. تقدر تبدأ سلة جديدة
              من المتجر.
            </p>
            <Button
              asChild
              className="mt-5 h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand"
            >
              <Link href="/shop">تسوّق الآن</Link>
            </Button>
          </div>
        ) : !items ? (
          <p className="mt-8 font-bold text-neutral-500">بنجيب سلتك…</p>
        ) : items.length === 0 ? (
          <div className="mt-8 border-2 border-ink bg-white p-6 text-center shadow-hard">
            <p className="text-lg font-black">القطع دي مبقتش متاحة</p>
            <Button
              asChild
              className="mt-5 h-12 border-2 border-ink bg-ink px-8 font-black text-paper shadow-hard hover:bg-brand"
            >
              <Link href="/shop">شوف الجديد</Link>
            </Button>
          </div>
        ) : (
          <>
            <ul className="mt-6 space-y-3">
              {items.map((item, index) => {
                const variant =
                  item.product.variants && item.size
                    ? item.product.variants.find(
                        (v) =>
                          (v.color ?? "") === (item.color ?? "") &&
                          (v.size?.name ?? "") === item.size
                      )
                    : undefined;
                const unitPrice = effectivePrice(item.product, variant ?? null);
                const soldOut = variant ? variant.stock <= 0 : false;
                return (
                  <li
                    key={index}
                    className="flex items-center justify-between gap-3 border-2 border-ink bg-white p-4 shadow-hard"
                  >
                    <div>
                      <p className="font-black">{item.product.title}</p>
                      <p className="text-sm font-semibold text-neutral-500">
                        {[item.color, item.size ? `مقاس ${item.size}` : null]
                          .filter(Boolean)
                          .join(" / ")}
                        {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                        {soldOut ? " — خلصت الكمية" : ""}
                      </p>
                    </div>
                    <p className="font-black text-brand">
                      {formatPrice(unitPrice * item.quantity)}
                    </p>
                  </li>
                );
              })}
            </ul>
            {missingCount > 0 && (
              <p className="mt-3 text-sm font-bold text-neutral-500">
                فيه {missingCount} قطعة مبقتش متاحة وشلناها من السلة.
              </p>
            )}
            <Button
              onClick={restoreAndCheckout}
              className="mt-6 h-14 w-full border-2 border-ink bg-brand text-base font-black text-white shadow-hard hover:bg-ink"
            >
              كمّلي الطلب — الدفع عند الاستلام
            </Button>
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
