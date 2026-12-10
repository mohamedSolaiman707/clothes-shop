import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: `تواصل معنا | ${siteConfig.name}`,
  description: "طرق التواصل معنا لخدمة العملاء",
};

// Placeholder contact details — the client replaces them with real ones.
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
              <span dir="ltr">01x xxxx xxxx</span>
              <span className="text-gray-500"> (رقم تجريبي — يستبدله العميل)</span>
            </p>
            <p>
              <span className="font-semibold">البريد الإلكتروني: </span>
              <span dir="ltr">support@example.com</span>
              <span className="text-gray-500"> (بريد تجريبي — يستبدله العميل)</span>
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
