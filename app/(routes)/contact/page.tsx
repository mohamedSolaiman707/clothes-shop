import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { buildMetadata } from "@/lib/seo";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  WHATSAPP_NUMBER,
} from "@/lib/brand";

export const metadata = buildMetadata({
  title: "تواصل معنا",
  description:
    "تواصل مع فريق زيّ لخدمة العملاء — واتساب وبريد إلكتروني للاستفسار عن الطلبات والمقاسات والاستبدال.",
  path: "/contact",
});

const ContactPage = () => {
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">تواصل معنا</h1>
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
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default ContactPage;
