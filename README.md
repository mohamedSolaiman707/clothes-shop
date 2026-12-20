# ZOMA — متجر أطفال وبيبي

متجر ZOMA لملابس ومستلزمات الأطفال والبيبي (عربي RTL بالكامل) + لوحة تحكم أدمن في مشروع واحد. الرابط الحالي: https://zoma-eg.vercel.app البيع أونلاين فقط، والدفع **عند الاستلام (COD)** — لا توجد بوابة
دفع إلكتروني مفعّلة حاليًا.

## الستاك

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **MongoDB** عبر **Prisma 5** (`prisma/schema.prisma`)
- **Tailwind CSS 3** + shadcn/ui + MUI (أيقونات/بادجات فقط)
- **Clerk** للمصادقة (الأدمن = `publicMetadata.isAdmin = true` من
  Clerk Dashboard أو Backend API فقط)
- **AWS S3** لصور المنتجات والبانرات
- **FASHN** (اختياري، مدفوع): توليد صور موديل من لوحة الأدمن — اللوحة
  مقفولة افتراضيًا وتتفعّل من إعدادات الأدمن عند الحاجة فقط

## التشغيل محليًا

```bash
npm install
npx prisma generate
npx prisma db push   # يزامن مخطط MongoDB (إضافات فقط عادةً)
npm run dev          # http://localhost:3000
```

أوامر أخرى:

```bash
npm run build        # بناء إنتاج
npm run start        # تشغيل بناء الإنتاج
npm run lint
npx tsc --noEmit     # فحص الأنواع
```

اختبارات الوحدات (Node، بدون قاعدة بيانات):

```bash
node scripts/test-hardening.mjs
node scripts/test-fit-engine.mjs
node scripts/test-complete-look.mjs
node scripts/test-smart-home-search.mjs
node scripts/test-smart-recovery.mjs
node scripts/test-smart-admin.mjs
node scripts/test-review-fixes.mjs
```

## متغيرات البيئة (الأسماء فقط — القيم لا تُكتب في الريبو أبدًا)

| المتغير | مطلوب؟ | الغرض |
|---|---|---|
| `DATABASE_URL` | نعم | اتصال MongoDB (Prisma) — أضف `connection_limit=5` لباراميترات الرابط على Vercel حتى لا تستنزف نسخ الدوال اتصالات Atlas (التفاصيل في `.env.example`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | نعم | مفتاح Clerk العام |
| `CLERK_SECRET_KEY` | نعم | مفتاح Clerk السري (سيرفر فقط) |
| `AWS_S3_ACCESS_KEY_ID` | نعم | رفع الصور إلى S3 (سيرفر فقط) |
| `AWS_S3_SECRET_ACCESS_KEY` | نعم | سر S3 (سيرفر فقط) |
| `AWS_S3_BUCKET_NAME` | نعم | اسم باكت S3 |
| `AWS_S3_REGION` | نعم | منطقة S3 |
| `FRONTEND_STORE_URL` | للإنتاج | أصل الموقع العام — القيمة الحالية `https://zoma-eg.vercel.app` (canonical/OG/sitemap/robots وروابط التتبع والاسترداد) |
| `NEXT_PUBLIC_API_URL` | اختياري | بديل قديم لأصل الموقع |
| `ORDER_TRACKING_SECRET` | اختياري | توقيع روابط تتبع/استرداد الطلبات (بدونه يُستخدم `CLERK_SECRET_KEY`) |
| `FASHN_API_KEY` | اختياري مدفوع | توليد صور الموديل بالذكاء الاصطناعي (سيرفر فقط) |
| `AI_MODEL_DAILY_IMAGE_CAP` | اختياري | حد صور التوليد اليومي |
| `ADMIN_LOW_STOCK_THRESHOLD` | اختياري | تنبيهات مخزون الأدمن |
| `ADMIN_PENDING_ALERT_HOURS` | اختياري | تنبيهات الطلبات المعلّقة |
| `ADMIN_SHIPPED_ALERT_DAYS` | اختياري | تنبيهات الطلبات المشحونة |

> ملاحظة ترحيل: أسماء `NEXT_PUBLIC_AWS_S3_*` القديمة ما زالت مدعومة
> كبديل مهمل (deprecated fallback) في `lib/s3.ts` — استخدم
> `AWS_S3_*` بدون `NEXT_PUBLIC_` حتى لا تصل الأسرار للمتصفح.

## قواعد مهمة

- الأسعار والإجماليات تُعاد حسابها في السيرفر من قاعدة البيانات —
  لا يُوثق بأي سعر قادم من المتصفح.
- الأسرار في متغيرات بيئة السيرفر فقط، ولا تُطبع ولا تُرسل للفرونت.
- حذف منتج له طلبات/تقييمات = أرشفة (`archivedAt`) لا حذف نهائي.
- الشحن: محافظة بلا سعر مُدخل لا تستقبل طلبات (لا شحن مجاني ضمني).

## النشر

Vercel: Project → Settings → Environment Variables → Production: اضبط `FRONTEND_STORE_URL=https://zoma-eg.vercel.app` و`NEXT_PUBLIC_API_URL=https://zoma-eg.vercel.app` ثم Redeploy. Clerk Dashboard: غيّر Application name إلى `ZOMA` وارفع `public/logo.png` كـ Logo (الكود يفرض اللوجو في كروت الدخول، لكن الاسم واللوجو في الصفحات المستضافة والإيميلات من الداشبورد). بعدها `npm run build`. بعد أي تغيير في `prisma/schema.prisma` شغّل
`npx prisma db push` على قاعدة الإنتاج قبل/مع النشر.

## النسخ الاحتياطي

- قاعدة البيانات: نسخ MongoDB الاحتياطي من مزوّد الاستضافة
  (Atlas backup أو `mongodump` دوري).
- الصور: تفعيل S3 Versioning على الباكت.
