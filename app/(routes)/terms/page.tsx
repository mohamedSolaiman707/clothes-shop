import Link from "next/link";

import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import { getExchangeDaysServer } from "@/lib/store-settings-server";
import { exchangeDaysLabel } from "@/lib/hardening";
import {
  CONTACT_PHONE_DISPLAY,
  STORE_NAME,
  WHATSAPP_NUMBER,
} from "@/lib/brand";

export const metadata = buildMetadata({
  title: "الشروط والأحكام",
  description:
    "شروط الشراء من ZOMA — الطلب والتأكيد، الدفع عند الاستلام، الشحن، الاستبدال والاسترجاع.",
  path: "/terms",
});

export const dynamic = "force-dynamic";

// Hardening phase: honest Arabic terms matching how the store
// actually works (COD only, phone confirmation, exchange window from
// the admin setting). Contact details come from lib/brand.ts.
const TermsPage = async () => {
  const exchangeDays = await getExchangeDaysServer();

  return (
    <div>
      <Container>
        <div className="px-4 py-6 sm:px-6 sm:py-10 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-[#23404D] lg:text-3xl">
            الشروط والأحكام
          </h1>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8 mt-6">
            باستخدامك متجر {STORE_NAME} وإتمام طلبك، فأنت موافق على الشروط
            دي. كتبناها بلغة بسيطة عشان تبقى واضحة قبل ما تطلب.
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">
            الطلب والتأكيد
          </h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            الطلب بيتم من المتجر أونلاين، وفرع ZOMA في طنطا (شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله) متاح للزيارة يوميًا 9 صباحًا–11 مساءً.
            بعد تأكيد الطلب بنتصل بيك على رقم الموبايل اللي سجلته لتأكيد
            الطلب قبل الشحن، والطلب اللي مش بيتم تأكيده هاتفيًا ممكن يتلغي
            وترجع القطع للمخزون. الأسعار ورسوم الشحن اللي بتظهر في ملخص
            الطلب قبل التأكيد هي اللي هتدفعها، وأي كود خصم بيتم التحقق منه
            عند إتمام الطلب.
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">الدفع</h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            الدفع عند الاستلام نقدًا للمندوب. الدفع أونلاين غير متاح حاليًا،
            وهنعلن عنه في المتجر لو بقى متاح. في حالة الاسترجاع المستحق، رد
            المبلغ بيكون بتحويل (محفظة إلكترونية أو تحويل بنكي) أو ترتيب
            نقدي نتفق عليه معاك، بعد استلام المرتجع وفحصه.
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">الشحن والتوصيل</h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            التوصيل داخل مصر للمحافظات المتاحة في صفحة إتمام الطلب، ورسوم
            الشحن بتختلف حسب المحافظة وبتظهر بوضوح قبل تأكيد الطلب. التفاصيل
            في{" "}
            <Link
              href="/shipping"
              className="font-semibold text-[#23404D] underline decoration-2 underline-offset-4 hover:text-brand"
            >
              سياسة الشحن
            </Link>
            .
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">
            الاستبدال والاسترجاع
          </h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            تقدر تستبدل المقاس أو تسترجع القطعة خلال{" "}
            {exchangeDaysLabel(exchangeDays)} من الاستلام بشرط بقائها
            بحالتها الأصلية وغير مستعملة وبكامل ملصقاتها، مع استثناءات
            صحية للملابس الداخلية وملابس السباحة. التفاصيل والخطوات في{" "}
            <Link
              href="/returns"
              className="font-semibold text-[#23404D] underline decoration-2 underline-offset-4 hover:text-brand"
            >
              سياسة الاسترجاع والاستبدال
            </Link>
            .
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">
            المنتجات والأسعار
          </h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            بنحرص إن صور المنتجات وأسعارها ومقاساتها تكون دقيقة، لكن ألوان
            الشاشة ممكن تختلف بدرجة بسيطة عن الطبيعة. لو حصل خطأ واضح في
            سعر منتج، هنبلغك قبل الشحن وتقدر تلغي الطلب بدون أي تكلفة.
          </p>

          <h2 className="mb-2 mt-6 text-lg font-extrabold sm:mt-8 sm:text-xl">
            الخصوصية والتواصل
          </h2>
          <p className="text-sm leading-7 text-[#526B76] sm:text-base sm:leading-8">
            تعاملنا مع بياناتك موضّح في{" "}
            <Link
              href="/privacy"
              className="font-semibold text-[#23404D] underline decoration-2 underline-offset-4 hover:text-brand"
            >
              سياسة الخصوصية
            </Link>
            . ولأي استفسار كلمنا واتساب على{" "}
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="font-semibold text-[#23404D] underline decoration-2 underline-offset-4 hover:text-brand"
            >
              {CONTACT_PHONE_DISPLAY}
            </a>{" "}
            .
          </p>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default TermsPage;
