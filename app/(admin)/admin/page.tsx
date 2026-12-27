import Link from "next/link";
import { Suspense } from "react";
import TitleHeader from "../_components/title-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPrice } from "@/lib/format";
import {
  ANALYTICS_PERIODS,
  metricDelta,
  parsePeriod,
  type MetricDelta,
} from "@/lib/analytics";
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

function DeltaBadge({
  delta,
  goodWhenUp,
  unit,
  periodLabel,
}: {
  delta: MetricDelta | null;
  goodWhenUp: boolean;
  unit: "%" | "نقطة";
  periodLabel: string;
}) {
  if (!delta) return null;
  if (delta.isNew) {
    return (
      <span className="text-xs font-bold text-emerald-700">
        جديد {periodLabel}
      </span>
    );
  }
  const good =
    delta.direction === "flat"
      ? null
      : (delta.direction === "up") === goodWhenUp;
  const arrow =
    delta.direction === "up" ? "▲" : delta.direction === "down" ? "▼" : "—";
  const shown =
    unit === "نقطة"
      ? `${Math.abs(delta.change).toFixed(0)} نقطة`
      : `${Math.abs(delta.change).toFixed(0)}%`;
  return (
    <span
      className={`text-xs font-bold ${
        good === null
          ? "text-muted-foreground"
          : good
            ? "text-emerald-700"
            : "text-red-700"
      }`}
    >
      {arrow} {shown} {periodLabel}
    </span>
  );
}

function Kpi({
  title,
  value,
  hint,
  href,
  delta,
  goodWhenUp = true,
  deltaUnit = "%",
  periodLabel = "",
}: {
  title: string;
  value: string;
  hint?: string;
  href?: string;
  delta?: MetricDelta | null;
  goodWhenUp?: boolean;
  deltaUnit?: "%" | "نقطة";
  periodLabel?: string;
}) {
  const card = (
    <Card
      className={
        href
          ? "h-full transition hover:border-[#35B26F] hover:shadow-md"
          : "h-full"
      }
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
          {title}
          {href ? (
            <span aria-hidden className="text-[#35B26F]">
              ←
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="ps-6 pb-4">
        <div className="text-2xl font-bold">{value}</div>
        {delta ? (
          <p className="mt-1">
            <DeltaBadge
              delta={delta}
              goodWhenUp={goodWhenUp}
              unit={deltaUnit}
              periodLabel={periodLabel}
            />
          </p>
        ) : null}
        {hint ? (
          <p className="text-xs text-muted-foreground mt-1">{hint}</p>
        ) : null}
      </CardContent>
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {card}
    </Link>
  ) : (
    card
  );
}

function Section({
  title,
  children,
  id,
}: {
  title: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <Card className="mt-4" id={id}>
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
            <Kpi
              title="المخزون الذكي — اطلب دلوقتي"
              value={`${smart.urgentCount} منتج`}
              hint="هيخلص قبل ما التوريد يوصل — دوس للتفاصيل والطلبية"
              href="/admin/smart-admin"
            />
          )}
          {smart.missingCopy.length > 0 && (
            <Kpi
              title="منتجات ناقصها وصف"
              value={`${smart.missingCopy.length} منتج`}
              hint="الوصف جاهز للمراجعة والاعتماد بضغطة"
              href="/admin/smart-admin"
            />
          )}
        </div>
  );
}

function BarRow({
  label,
  value,
  ratio,
}: {
  label: React.ReactNode;
  value: string;
  ratio: number;
}) {
  return (
    <li className="relative overflow-hidden rounded">
      <span
        aria-hidden
        className="absolute inset-y-0 start-0 rounded bg-[#35B26F]/15"
        style={{ width: `${Math.max(3, Math.min(100, ratio * 100))}%` }}
      />
      <span className="relative flex justify-between gap-2 px-2 py-1.5">
        <span className="min-w-0">{label}</span>
        <span className="text-muted-foreground whitespace-nowrap">{value}</span>
      </span>
    </li>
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
  const prev = data.previousMetrics;
  const periodLabel =
    period === "today"
      ? "عن امبارح"
      : period === "7d"
        ? "عن الـ7 أيام اللي قبلهم"
        : period === "30d"
          ? "عن الـ30 يوم اللي قبلهم"
          : "";
  const maxGross = Math.max(1, ...data.chart.map((d) => d.gross));
  const chartAvg =
    data.chart.length > 0
      ? data.chart.reduce((sum, d) => sum + d.gross, 0) / data.chart.length
      : 0;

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
          href="/admin/orders"
          delta={prev ? metricDelta(m.collected, prev.collected) : null}
          periodLabel={periodLabel}
        />
        <Kpi
          title="دفع عند الاستلام لسه ما اتحصلش"
          value={formatPrice(data.outstanding.total)}
          hint={`${data.outstanding.count} طلب لسه ما اتسجلش تحصيله — كل الطلبات المفتوحة`}
          href="/admin/orders?unpaid=1"
        />
        <Kpi
          title="إجمالي قيمة الطلبات"
          value={formatPrice(m.grossOrdered)}
          hint="من غير الملغي والمرتجع، شامل الشحن"
          href="/admin/orders"
          delta={prev ? metricDelta(m.grossOrdered, prev.grossOrdered) : null}
          periodLabel={periodLabel}
        />
        <Kpi
          title="عدد الطلبات"
          value={String(m.orderCount)}
          href="/admin/orders"
          delta={prev ? metricDelta(m.orderCount, prev.orderCount) : null}
          periodLabel={periodLabel}
        />
        <Kpi
          title="متوسط قيمة الطلب"
          value={m.aov === null ? "—" : formatPrice(m.aov)}
          href="/admin/orders"
          delta={prev ? metricDelta(m.aov, prev.aov) : null}
          periodLabel={periodLabel}
        />
        <Kpi
          title="نسبة التأكيد"
          value={pct(m.confirmationRate)}
          hint="طلبات خرجت من «بانتظار التأكيد»"
          href="/admin/orders?status=pending_confirmation"
          delta={
            prev
              ? metricDelta(m.confirmationRate, prev.confirmationRate, "points")
              : null
          }
          deltaUnit="نقطة"
          periodLabel={periodLabel}
        />
        <Kpi
          title="نسبة الاستلام"
          value={pct(m.deliveryRate)}
          hint="من اللي اتشحن، كام اتسلّم"
          href="/admin/orders?status=shipped"
          delta={
            prev ? metricDelta(m.deliveryRate, prev.deliveryRate, "points") : null
          }
          deltaUnit="نقطة"
          periodLabel={periodLabel}
        />
        <Kpi
          title="نسبة الإلغاء والمرتجع"
          value={pct(m.cancelReturnRate)}
          href="/admin/orders?status=cancelled"
          delta={
            prev
              ? metricDelta(m.cancelReturnRate, prev.cancelReturnRate, "points")
              : null
          }
          deltaUnit="نقطة"
          goodWhenUp={false}
          periodLabel={periodLabel}
        />
        <Kpi
          title="يحتاج متابعة"
          value={String(alerts.totalCount)}
          hint="تنبيهات تحت في الصفحة — دوس تنزل لها"
          href="#follow-up"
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
          <div>
            <p className="mb-2 text-xs text-muted-foreground">
              متوسط اليوم: {formatPrice(Math.round(chartAvg))} — الخط
              المتقطع. دوس أو قف على أي عمود لتشوف قيمته.
            </p>
            <div className="relative" dir="ltr">
              <div className="flex items-end gap-1 h-36">
                {data.chart.map((day) => (
                  <button
                    key={day.dateKey}
                    type="button"
                    className="group relative flex-1 flex flex-col items-center justify-end h-full outline-none"
                    aria-label={`${day.dateKey} — ${day.orders} طلب — ${formatPrice(day.gross)}`}
                  >
                    <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded bg-[#23404D] px-2 py-1 text-[11px] font-bold text-white group-hover:block group-focus:block">
                      {day.dateKey} · {day.orders} طلب ·{" "}
                      {formatPrice(day.gross)}
                    </span>
                    <span
                      className="block w-full max-w-8 rounded-t bg-[#35B26F] transition group-hover:bg-[#23404D] group-focus:bg-[#23404D]"
                      style={{
                        height: `${Math.max(2, (day.gross / maxGross) * 100)}%`,
                      }}
                    />
                  </button>
                ))}
              </div>
              {chartAvg > 0 ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-[#23404D]/60"
                  style={{
                    bottom: `${Math.min(100, (chartAvg / maxGross) * 100)}%`,
                  }}
                />
              ) : null}
              <div className="flex gap-1">
                {data.chart.map((day) => (
                  <span
                    key={day.dateKey}
                    className="flex-1 text-center text-[10px] text-muted-foreground mt-1"
                  >
                    {day.dateKey.slice(8)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </Section>

      <Section title="يحتاج متابعة" id="follow-up">
        {alerts.totalCount === 0 ? (
          <Empty text="كله تمام — مفيش حاجة محتاجة متابعة دلوقتي ✅" />
        ) : (
          <div className="space-y-4 text-sm">
            {alerts.pendingOld.count > 0 && (
              <div>
                <Link
                  href="/admin/orders?status=pending_confirmation"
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
                  href="/admin/orders?status=shipped"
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
            <ul className="space-y-1 text-sm">
              {data.topProducts.map((p) => (
                <BarRow
                  key={p.productId}
                  ratio={p.quantity / Math.max(1, data.topProducts[0].quantity)}
                  label={
                    <Link
                      href={`/admin/products/${p.productId}`}
                      className="hover:underline"
                    >
                      {p.name}
                    </Link>
                  }
                  value={`${p.quantity} قطعة — ${formatPrice(p.revenue)}`}
                />
              ))}
            </ul>
          )}
        </Section>

        <Section title="أكتر محافظات طلبًا">
          {data.topGovernorates.length === 0 ? (
            <Empty text="لا توجد طلبات في الفترة دي لسه." />
          ) : (
            <ul className="space-y-1 text-sm">
              {data.topGovernorates.map((g) => (
                <BarRow
                  key={g.governorate}
                  ratio={g.orders / Math.max(1, data.topGovernorates[0].orders)}
                  label={g.governorate}
                  value={`${g.orders} طلب — ${formatPrice(g.gross)}`}
                />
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
            <ul className="space-y-1 text-sm">
              {Object.entries(m.statusCounts).map(([status, count]) => (
                <BarRow
                  key={status}
                  ratio={count / Math.max(1, m.orderCount)}
                  label={
                    <Link
                      href={`/admin/orders?status=${status}`}
                      className="hover:underline"
                    >
                      {FULFILLMENT_STATUS_LABELS[
                        status as keyof typeof FULFILLMENT_STATUS_LABELS
                      ] ?? status}
                    </Link>
                  }
                  value={`${count} طلب`}
                />
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
