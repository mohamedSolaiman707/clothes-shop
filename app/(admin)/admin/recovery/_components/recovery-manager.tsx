"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";

// Smart-recovery phase: «الاسترجاع والتنبيهات» — ONE simple screen.
// Three queues, each row one clear action: tap «ابعت واتساب» (opens
// WhatsApp with the message ready, admin presses send — free
// constraint, no auto-send), then record what happened.
interface Queue {
  savedCarts: Array<{
    id: string;
    phone: string;
    customerName: string | null;
    source: string;
    status: string;
    lines: Array<{
      title: string;
      color: string | null;
      size: string | null;
      quantity: number;
    }>;
    subtotal: number;
    age: string;
    whatsappUrl: string | null;
  }>;
  restockReady: Array<{
    id: string;
    phone: string;
    productName: string;
    color: string | null;
    size: string | null;
    stock: number;
    age: string;
    whatsappUrl: string;
  }>;
  restockWaitingCount: number;
  priceDrops: Array<{
    favoriteId: string;
    phone: string | null;
    productName: string;
    priceAtAdd: number;
    currentPrice: number;
    age: string;
    whatsappUrl: string | null;
  }>;
  counts: { savedCarts: number; restockReady: number; priceDrops: number; total: number };
}

const SectionTitle = ({ children, count }: { children: string; count: number }) => (
  <h2 className="mt-8 flex items-center gap-2 text-xl font-black">
    {children}
    <span className="bg-brand px-2 py-0.5 text-sm font-black text-white">
      {count}
    </span>
  </h2>
);

const EmptyNote = ({ children }: { children: string }) => (
  <p className="mt-3 border-2 border-dashed border-neutral-300 bg-white p-4 font-semibold text-neutral-500">
    {children}
  </p>
);

const WhatsAppButton = ({ url }: { url: string }) => (
  <Button
    asChild
    className="h-11 border-2 border-ink bg-[#25D366] px-4 font-black text-ink shadow-hard hover:bg-ink hover:text-paper"
  >
    <a href={url} target="_blank" rel="noreferrer">
      <MessageCircle size={18} className="me-1.5" aria-hidden />
      ابعت واتساب
    </a>
  </Button>
);

const GhostButton = ({
  children,
  onClick,
  disabled,
}: {
  children: string;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <Button
    onClick={onClick}
    disabled={disabled}
    variant="outline"
    className="h-11 border-2 border-ink bg-white px-3 font-black shadow-hard hover:bg-paper"
  >
    {children}
  </Button>
);

const RecoveryManager = () => {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    axios
      .get("/api/admin/recovery")
      .then(({ data }) => setQueue(data))
      .catch(() => setLoadFailed(true));
  }, []);

  useEffect(load, [load]);

  const act = async (kind: string, id: string, status: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const { data } = await axios.patch("/api/admin/recovery", {
        kind,
        id,
        status,
      });
      setQueue(data);
      toast.success("اتسجلت ✓");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.error ?? "معرفناش نحدّث الحالة. حاول تاني."
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loadFailed) {
    return (
      <EmptyNote>معرفناش نحمّل القائمة دلوقتي. حدّث الصفحة وحاول تاني.</EmptyNote>
    );
  }
  if (!queue) {
    return <p className="mt-6 font-bold text-neutral-500">بنجيب القائمة…</p>;
  }

  return (
    <div>
      <p className="mt-3 max-w-3xl font-semibold leading-relaxed text-neutral-600">
        دي فرص بيع جاهزة: عملاء وافقوا إننا نذكرهم. دوس «ابعت واتساب»
        هتفتح المحادثة والرسالة مكتوبة جاهزة، وانت تدوس إرسال بس. الإرسال
        مش تلقائي لأن واتساب التجاري التلقائي خدمة مدفوعة، فإحنا عاملين
        كل حاجة جاهزة وانت عليك ضغطة واحدة.
      </p>

      <SectionTitle count={queue.counts.savedCarts}>سلال متروكة</SectionTitle>
      {queue.savedCarts.length === 0 ? (
        <EmptyNote>
          مفيش سلال متروكة دلوقتي. لما عميلة تسيب سلة وتوافق على التذكير
          هتظهر هنا.
        </EmptyNote>
      ) : (
        <ul className="mt-3 space-y-3">
          {queue.savedCarts.map((cart) => (
            <li
              key={cart.id}
              className="border-2 border-ink bg-white p-4 shadow-hard"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-black" dir="ltr">
                  {cart.phone}
                </span>
                {cart.customerName && (
                  <span className="font-bold text-neutral-600">
                    {cart.customerName}
                  </span>
                )}
                <span className="text-sm font-semibold text-neutral-500">
                  {cart.age} — من {cart.source === "checkout" ? "إتمام الطلب" : "السلة"}
                </span>
                {cart.status === "contacted" && (
                  <span className="bg-paper px-2 py-0.5 text-xs font-black">
                    اتبعت لها تذكير
                  </span>
                )}
                <span className="ms-auto font-black text-brand">
                  {formatPrice(cart.subtotal)}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-neutral-600">
                {cart.lines
                  .map(
                    (line) =>
                      `${line.title}${
                        [line.color, line.size].filter(Boolean).length
                          ? ` (${[line.color, line.size].filter(Boolean).join(" / ")})`
                          : ""
                      }${line.quantity > 1 ? ` × ${line.quantity}` : ""}`
                  )
                  .join("، ")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {cart.whatsappUrl && <WhatsAppButton url={cart.whatsappUrl} />}
                {cart.status === "pending" && (
                  <GhostButton
                    disabled={busyId === cart.id}
                    onClick={() => act("savedCart", cart.id, "contacted")}
                  >
                    بعتّ التذكير
                  </GhostButton>
                )}
                <GhostButton
                  disabled={busyId === cart.id}
                  onClick={() => act("savedCart", cart.id, "recovered")}
                >
                  اشترت خلاص
                </GhostButton>
                <GhostButton
                  disabled={busyId === cart.id}
                  onClick={() => act("savedCart", cart.id, "dismissed")}
                >
                  تجاهل
                </GhostButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle count={queue.counts.restockReady}>
        تنبيهات رجوع مقاس جاهزة للإرسال
      </SectionTitle>
      {queue.restockWaitingCount > 0 && (
        <p className="mt-2 text-sm font-semibold text-neutral-500">
          وفيه {queue.restockWaitingCount} عميلة مستنية مقاسات لسه مرجعتش،
          هيظهروا هنا أول ما ترجع.
        </p>
      )}
      {queue.restockReady.length === 0 ? (
        <EmptyNote>
          مفيش تنبيهات جاهزة دلوقتي. لما مقاس مطلوب يرجع للمخزون هيظهر هنا.
        </EmptyNote>
      ) : (
        <ul className="mt-3 space-y-3">
          {queue.restockReady.map((alert) => (
            <li
              key={alert.id}
              className="border-2 border-ink bg-white p-4 shadow-hard"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-black" dir="ltr">
                  {alert.phone}
                </span>
                <span className="font-bold">
                  {alert.productName}
                  {[alert.color, alert.size ? `مقاس ${alert.size}` : null]
                    .filter(Boolean)
                    .length
                    ? ` (${[alert.color, alert.size ? `مقاس ${alert.size}` : null]
                        .filter(Boolean)
                        .join(" / ")})`
                    : ""}
                </span>
                <span className="text-sm font-semibold text-neutral-500">
                  طلبته {alert.age} — المتاح دلوقتي {alert.stock}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <WhatsAppButton url={alert.whatsappUrl} />
                <GhostButton
                  disabled={busyId === alert.id}
                  onClick={() => act("stockAlert", alert.id, "sent")}
                >
                  بعتّ التنبيه
                </GhostButton>
                <GhostButton
                  disabled={busyId === alert.id}
                  onClick={() => act("stockAlert", alert.id, "dismissed")}
                >
                  تجاهل
                </GhostButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle count={queue.counts.priceDrops}>
        نزول سعر في المفضلة
      </SectionTitle>
      {queue.priceDrops.length === 0 ? (
        <EmptyNote>
          مفيش نزول سعر يستاهل تنبيه دلوقتي. لما قطعة في مفضلة عميلة سعرها
          ينزل هتظهر هنا.
        </EmptyNote>
      ) : (
        <ul className="mt-3 space-y-3">
          {queue.priceDrops.map((drop) => (
            <li
              key={drop.favoriteId}
              className="border-2 border-ink bg-white p-4 shadow-hard"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {drop.phone ? (
                  <span className="font-black" dir="ltr">
                    {drop.phone}
                  </span>
                ) : (
                  <span className="font-bold text-neutral-500">
                    من غير رقم — هتشوف «نزل سعره» في مفضلتها
                  </span>
                )}
                <span className="font-bold">{drop.productName}</span>
                <span className="text-sm font-semibold text-neutral-500">
                  حفظتها {drop.age} بـ {formatPrice(drop.priceAtAdd)} وبقت{" "}
                  {formatPrice(drop.currentPrice)}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {drop.whatsappUrl && <WhatsAppButton url={drop.whatsappUrl} />}
                <GhostButton
                  disabled={busyId === drop.favoriteId}
                  onClick={() => act("priceDrop", drop.favoriteId, "sent")}
                >
                  بعتّ التنبيه
                </GhostButton>
                <GhostButton
                  disabled={busyId === drop.favoriteId}
                  onClick={() => act("priceDrop", drop.favoriteId, "dismissed")}
                >
                  تجاهل
                </GhostButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default RecoveryManager;
