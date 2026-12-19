import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  WHATSAPP_NUMBER,
} from "@/lib/brand";
import { getStoreThemeServer } from "@/lib/store-settings-server";
import {
  ZOMA_ADDRESS,
  ZOMA_DEMO_BANNER,
  ZOMA_HOURS,
  ZOMA_PHONE_DISPLAY,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";

export async function generateMetadata() {
  const theme = await getStoreThemeServer();
  if (theme === "zoma") {
    return buildMetadata({
      title: "تواصل معنا",
      description:
        "تصور مقترح لمتجر ZOMA — فرع طنطا، شارع الأشرف، مول إعمار الدلتا، واتساب 01014724372، يوميًا 9 صباحًا–11 مساءً.",
      path: "/contact",
    });
  }
  return buildMetadata({
    title: "تواصل معنا",
    description:
      "تواصل مع فريق زيّ لخدمة العملاء — واتساب وبريد إلكتروني للاستفسار عن الطلبات والمقاسات والاستبدال.",
    path: "/contact",
  });
}

export const dynamic = "force-dynamic";

const ContactPage = async () => {
  const theme = await getStoreThemeServer();
  const isZoma = theme === "zoma";
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">تواصل معنا</h1>
          {isZoma ? (
            <>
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
            </>
          ) : (
            <>
              <p className="text-gray-700 leading-8 mt-6">
                فريق خدمة العملاء جاهز للرد على استفساراتك عن الطلبات والمقاسات
                والاستبدال والاسترجاع، يوميًا من الساعة 10 صباحًا حتى 10 مساءً.
              </p>
              <div className="mt-8 space-y-4 text-gray-700 leading-8">
                <p>
                  <span className="font-semibold">واتساب / هاتف: </span>
                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    dir="ltr"
                    className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
                  >
                    {CONTACT_PHONE_DISPLAY}
                  </a>
                </p>
                <p>
                  <span className="font-semibold">البريد الإلكتروني: </span>
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    dir="ltr"
                    className="font-semibold text-gray-900 underline decoration-2 underline-offset-4 hover:text-brand"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </p>
                <p>
                  <span className="font-semibold">مواعيد العمل: </span>
                  يوميًا من 10 صباحًا إلى 10 مساءً، عدا الجمعة من 2 ظهرًا إلى 10 مساءً.
                </p>
              </div>
            </>
          )}
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default ContactPage;
