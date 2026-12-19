import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import {
  ZOMA_ADDRESS,
  ZOMA_DEMO_BANNER,
  ZOMA_HOURS,
  ZOMA_PHONE_DISPLAY,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";

export const metadata = buildMetadata({
  title: "تواصل معنا",
  description:
    "تصور مقترح لمتجر ZOMA — فرع طنطا، شارع الأشرف، مول إعمار الدلتا، الدور التاني فوق فتح الله، واتساب 01014724372، يوميًا 9 صباحًا–11 مساءً.",
  path: "/contact",
});

export const dynamic = "force-dynamic";

// ZOMA-ready: one consistent branch block everywhere — address,
// WhatsApp and hours from lib/zoma-preset.ts. No email row (none is
// confirmed for ZOMA) and no invented social links.
const ContactPage = async () => {
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">تواصل معنا</h1>
          <p className="mt-4 w-fit rounded-full bg-[#E3F2E9] px-3 py-1 text-sm font-extrabold text-brand-dark">
            {ZOMA_DEMO_BANNER}
          </p>
          <p className="text-gray-700 leading-8 mt-6">
            كل احتياجاتك انتي والبيبي في مكان واحد — من حديثي الولادة
            لحد 3 سنين. للاستفسار عن منتج أو مقاس، كلمي الفرع واتساب
            أو زورينا في طنطا.
          </p>
          <div className="mt-8 space-y-4 text-gray-700 leading-8">
            <p>
              <span className="font-semibold">واتساب / هاتف الفرع: </span>
              <a
                href={`https://wa.me/${ZOMA_WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
              >
                {ZOMA_PHONE_DISPLAY}
              </a>
            </p>
            <p>
              <span className="font-semibold">العنوان: </span>
              {ZOMA_ADDRESS}
            </p>
            <p>
              <span className="font-semibold">مواعيد العمل: </span>
              {ZOMA_HOURS}
            </p>
          </div>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default ContactPage;
