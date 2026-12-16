import Link from "next/link";

import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  STORE_NAME,
  WHATSAPP_NUMBER,
} from "@/lib/brand";

export const metadata = buildMetadata({
  title: "سياسة الخصوصية",
  description:
    "سياسة الخصوصية في زيّ — البيانات اللي بنجمعها وليه، موافقة واتساب، بيانات المقاس، ومدة الاحتفاظ وحقوقك.",
  path: "/privacy",
});

// Hardening phase: honest Arabic privacy page describing what the
// store actually collects and why — no boilerplate promises the
// system does not keep. Contact details come from lib/brand.ts.
const PrivacyPage = () => {
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">
            سياسة الخصوصية
          </h1>
          <p className="text-gray-700 leading-8 mt-6">
            في {STORE_NAME} بنجمع أقل قدر من البيانات اللازم لتشغيل المتجر
            وتوصيل طلبك، ومش بنبيع بياناتك لأي طرف تالت. الصفحة دي بتشرح
            بصراحة بنجمع إيه وليه وبتقدر تتحكم فيه إزاي.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">
            البيانات اللي بنجمعها
          </h2>
          <ul className="list-disc list-inside text-gray-700 leading-8">
            <li>
              بيانات الطلب: الاسم ورقم الموبايل والمحافظة والعنوان، عشان
              نأكد الطلب ونوصّله. الدفع عند الاستلام، فمش بنجمع ولا بنخزّن
              أي بيانات بطاقات دفع.
            </li>
            <li>
              بيانات الحساب لو سجّلت دخولك: البريد الإلكتروني وبيانات
              التوصيل المحفوظة والمفضلة، عشان طلبك الجاي يبقى أسرع.
            </li>
            <li>
              بيانات المقاس الاختيارية (زي الطول والوزن أو مقاسك المعتاد)
              لو اخترت تحفظها بنفسك لترشيح المقاس المناسب — الحفظ اختياري
              تمامًا، ومش بيحصل إلا لو علّمت على خيار الحفظ، وتقدر تعدّلها
              أو تمسحها نهائيًا في أي وقت من «بياناتي».
            </li>
            <li>
              بيانات تقنية محدودة لحماية المتجر من الإساءة (زي عدّ محاولات
              الطلب والبحث عن طلب)، وتتخزّن بصورة مشفّرة (hash) مش بصورتها
              الأصلية.
            </li>
          </ul>

          <h2 className="text-xl font-semibold mt-8 mb-2">
            رسائل واتساب والتنبيهات
          </h2>
          <p className="text-gray-700 leading-8">
            مش بنبعت رسائل تسويقية على واتساب من غير موافقتك الصريحة.
            التذكير بسلة الشراء، وتنبيه نزول السعر لقطعة في مفضلتك، وتنبيه
            رجوع مقاس خلص — كلها اختيارات بتفعّلها بنفسك، وتقدر توقفها في
            أي وقت. رسائل تأكيد الطلب ومتابعة التوصيل والاستبدال جزء من
            تنفيذ طلبك نفسه.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">
            مشاركة البيانات
          </h2>
          <p className="text-gray-700 leading-8">
            بنشارك بيانات التوصيل اللازمة فقط (الاسم والهاتف والعنوان) مع
            شركة الشحن اللي هتوصّل طلبك. ومبنستخدمش بياناتك في إعلانات
            لأطراف تالتة.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">
            مدة الاحتفاظ وحقوقك
          </h2>
          <p className="text-gray-700 leading-8">
            بنحتفظ بسجل الطلبات للمدة اللازمة للمحاسبة وخدمة ما بعد البيع
            والالتزامات القانونية. بيانات المقاس والمفضلة وبيانات التوصيل
            المحفوظة بتتمسح لما تمسحها بنفسك من حسابك. وتقدر في أي وقت
            تطلب معرفة البيانات المحفوظة عنك أو تصحيحها أو حذفها بالتواصل
            معانا.
          </p>

          <h2 className="text-xl font-semibold mt-8 mb-2">التواصل</h2>
          <p className="text-gray-700 leading-8">
            لأي سؤال عن الخصوصية كلمنا واتساب على{" "}
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
            >
              {CONTACT_PHONE_DISPLAY}
            </a>{" "}
            أو بالبريد على{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              dir="ltr"
              className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
            >
              {CONTACT_EMAIL}
            </a>
            . وشوف كمان{" "}
            <Link
              href="/terms"
              className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
            >
              الشروط والأحكام
            </Link>
            .
          </p>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default PrivacyPage;
