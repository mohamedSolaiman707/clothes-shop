import Link from "next/link";
import { Suspense } from "react";
import TitleHeader from "../_components/title-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPrice } from "@/lib/format";
import { ANALYTICS_PERIODS, parsePeriod } from "@/lib/analytics";
import {
  getAdminAlerts,
  getDashboardData,
  LOW_STOCK_THRESHOLD,
  PENDING_ALERT_HOURS,
  SHIPPED_ALERT_DAYS,
} from "@/lib/analytics-server";
import { FULFILLMENT_STATUS_LABELS } from "@/lib/order-status";
import { getSmartAdminDataServer } from "@/lib/smart-admin-server";

// Admin analytics phase: the owner dashboard — every number from
// real orders only (definitions in lib/analytics.ts), honest empty
// states, period recomputed server-side via ?period=. Replaces the
// old template cards + monthly graph that counted every order ever
// as "sales" including cancelled ones.

export const dynamic = "force-dynamic";

const pct = (rate: number | null) =>
  rate === null ? "—" : `${Math.round(rate * 100)}%`;

function Kpi({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="ps-6 pb-4">
        <div className="text-2xl font-bold">{value}</div>
        {hint ? (
          <p className="text-xs text-muted-foreground mt-1">{hint}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const Empty = ({ text }: { text: string }) => (
  <p className="text-sm text-muted-foreground py-4 text-center">{text}</p>
);

async function SmartCards() {
  const smart = await getSmartAdminDataServer().catch(() => null);
  if (!smart || (smart.urgentCount === 0 && smart.missingCopy.length === 0)) {
    return null;
  }
  return (
      
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 mt-4">
          {smart.urgentCount > 0 && (
            <Link href="/admin/smart-admin" className="block">
              <Kpi
                title="المخزون الذكي — اطلب دلوقتي"
                value={`${smart.urgentCount} منتج`}
                hint="هيخلص قبل ما التوريد يوصل — دوس للتفاصيل والطلبية"
              />
            </Link>
          )}
          {smart.missingCopy.length > 0 && (
            <Link href="/admin/smart-admin" className="block">
              <Kpi
                title="منتجات ناقصها وصف"
                value={`${smart.missingCopy.length} منتج`}
                hint="الوصف جاهز للمراجعة والاعتماد بضغطة"
              />
            </Link>
          )}
        </div>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const period = parsePeriod((await searchParams).period);
  // Admin-speed: smart-admin cards stream in behind Suspense so the
  // KPI grid never waits on the forecast query.
  const [data, alerts] = await Promise.all([
    getDashboardData(period),
    getAdminAlerts(),
  ]);
  const m = data.metrics;
  const maxGross = Math.max(1, ...data.chart.map((d) => d.gross));

  return (
    <div className="p-4 mt-2 w-full max-w-6xl mx-auto">
      <TitleHeader
        title="لوحة التحكم"
        description="نظرة عامة على متجرك — أرقام حقيقية من طلباتك"
      />

      <div className="flex flex-wrap gap-2 mb-4">
        {ANALYTICS_PERIODS.map((p) => (
          <Link
            key={p.key}
            href={`/admin?period=${p.key}`}
            className={`inline-flex min-h-11 items-center px-4 py-1.5 rounded-full text-sm border ${
              period === p.key
                ? "bg-[#23404D] text-white border-[#23404D]"
                : "bg-white hover:bg-neutral-100"
            }`}
          >
            {p.label}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Kpi
          title="المحصّل فعليًا"
          value={formatPrice(m.collected)}
          hint="طلبات اتسجل تحصيلها بس"
        />
        <Kpi
          title="إجمالي قيمة الطلبات"
          value={formatPrice(m.grossOrdered)}
          hint="من غير الملغي والمرتجع، شامل الشحن"
        />
        <Kpi title="عدد الطلبات" value={String(m.orderCount)} />
        <Kpi
          title="متوسط قيمة الطلب"
          value={m.aov === null ? "—" : formatPrice(m.aov)}
        />
        <Kpi
          title="نسبة التأكيد"
          value={pct(m.confirmationRate)}
          hint="طلبات خرجت من «بانتظار التأكيد»"
        />
        <Kpi
          title="نسبة الاستلام"
          value={pct(m.deliveryRate)}
          hint="من اللي اتشحن، كام اتسلّم"
        />
        <Kpi title="نسبة الإلغاء والمرتجع" value={pct(m.cancelReturnRate)} />
        <Kpi
          title="يحتاج متابعة"
          value={String(alerts.totalCount)}
          hint="تنبيهات تحت في الصفحة"
        />
      </div>

      <Suspense fallback={null}>
        <SmartCards />
      </Suspense>

      <Section
        title={`المبيعات اليومية${data.chartCappedTo30 ? " (آخر 30 يوم)" : ""}`}
      >
        {data.chart.every((d) => d.orders === 0) ? (
          <Empty text="لا توجد طلبات في الفترة دي لسه." />
        ) : (
          <div className="flex items-end gap-1 h-36" dir="ltr">
            {data.chart.map((day) => (
              <div
                key={day.dateKey}
                className="flex-1 flex flex-col items-center justify-end h-full"
                title={`${day.dateKey} — ${day.orders} طلب — ${formatPrice(day.gross)}`}
              >
                <div
                  className="w-full max-w-8 bg-[#35B26F] rounded-t"
                  style={{
                    height: `${Math.max(2, (day.gross / maxGross) * 100)}%`,
                  }}
                />
                <span className="text-[10px] text-muted-foreground mt-1">
                  {day.dateKey.slice(8)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="يحتاج متابعة">
        {alerts.totalCount === 0 ? (
          <Empty text="كله تمام — مفيش حاجة محتاجة متابعة دلوقتي ✅" />
        ) : (
          <div className="space-y-4 text-sm">
            {alerts.pendingOld.count > 0 && (
              <div>
                <Link
                  href="/admin/orders"
                  className="font-bold text-amber-700 hover:underline"
                >
                  ⏳ {alerts.pendingOld.count} طلب بانتظار التأكيد من أكتر من{" "}
                  {PENDING_ALERT_HOURS} ساعة
                </Link>
                <ul className="mt-1 space-y-1 text-muted-foreground">
                  {alerts.pendingOld.orders.map((o) => (
                    <li key={o.id}>
                      {o.orderNumber} — {o.customerName || "عميل"} —{" "}
                      {formatPrice(o.total)} —{" "}
                      {new Date(o.createdAt).toLocaleDateString("ar-EG")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {alerts.shippedOld.count > 0 && (
              <div>
                <Link
                  href="/admin/orders"
                  className="font-bold text-violet-700 hover:underline"
                >
                  🚚 {alerts.shippedOld.count} طلب اتشحن ولسه متسلّمش من أكتر
                  من {SHIPPED_ALERT_DAYS} أيام
                </Link>
                <ul className="mt-1 space-y-1 text-muted-foreground">
                  {alerts.shippedOld.orders.map((o) => (
                    <li key={o.id}>
                      {o.orderNumber} — {o.customerName || "عميل"} —{" "}
                      {formatPrice(o.total)} — من{" "}
                      {new Date(o.since).toLocaleDateString("ar-EG")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {alerts.lowStock.count > 0 && (
              <div>
                <p className="font-bold text-red-700">
                  📦 {alerts.lowStock.count} مقاس مخزونه {LOW_STOCK_THRESHOLD}{" "}
                  أو أقل
                </p>
                <ul className="mt-1 space-y-1 text-muted-foreground">
                  {alerts.lowStock.variants.map((v) => (
                    <li key={v.id}>
                      <Link
                        href={`/admin/products/${v.productId}`}
                        className="hover:underline"
                      >
                        {v.productTitle}
                      </Link>{" "}
                      — {v.color} / {v.sizeName} — باقي {v.stock}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {alerts.featuredOutOfStock.count > 0 && (
              <div>
                <p className="font-bold text-red-700">
                  ⭐ {alerts.featuredOutOfStock.count} منتج مميز مخزونه خلصان
                  ولسه معروض كمميز
                </p>
                <ul className="mt-1 space-y-1 text-muted-foreground">
                  {alerts.featuredOutOfStock.products.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="hover:underline"
                      >
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="أكتر منتجات مبيعًا">
          {data.topProducts.length === 0 ? (
            <Empty text="لا توجد مبيعات في الفترة دي لسه." />
          ) : (
            <ul className="space-y-2 text-sm">
              {data.topProducts.map((p) => (
                <li key={p.productId} className="flex justify-between gap-2">
                  <Link
                    href={`/admin/products/${p.productId}`}
                    className="hover:underline"
                  >
                    {p.name}
                  </Link>
                  <span className="text-muted-foreground whitespace-nowrap">
                    {p.quantity} قطعة — {formatPrice(p.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="أكتر محافظات طلبًا">
          {data.topGovernorates.length === 0 ? (
            <Empty text="لا توجد طلبات في الفترة دي لسه." />
          ) : (
            <ul className="space-y-2 text-sm">
              {data.topGovernorates.map((g) => (
                <li key={g.governorate} className="flex justify-between gap-2">
                  <span>{g.governorate}</span>
                  <span className="text-muted-foreground whitespace-nowrap">
                    {g.orders} طلب — {formatPrice(g.gross)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="أداء كوبونات الخصم">
          {data.coupons.length === 0 ? (
            <Empty text="مفيش كوبونات اتستخدمت في الفترة دي." />
          ) : (
            <ul className="space-y-2 text-sm">
              {data.coupons.map((c) => (
                <li key={c.code} className="flex justify-between gap-2">
                  <Link href="/admin/coupons" className="hover:underline font-mono">
                    {c.code}
                  </Link>
                  <span className="text-muted-foreground whitespace-nowrap">
                    {c.uses} استخدام — خصم {formatPrice(c.discountGiven)} —
                    مبيعات {formatPrice(c.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="الطلبات حسب الحالة">
          {m.orderCount === 0 ? (
            <Empty text="لا توجد طلبات في الفترة دي لسه." />
          ) : (
            <ul className="space-y-2 text-sm">
              {Object.entries(m.statusCounts).map(([status, count]) => (
                <li key={status} className="flex justify-between gap-2">
                  <span>
                    {FULFILLMENT_STATUS_LABELS[
                      status as keyof typeof FULFILLMENT_STATUS_LABELS
                    ] ?? status}
                  </span>
                  <span className="text-muted-foreground">{count} طلب</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
