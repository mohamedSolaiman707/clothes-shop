import Container from "@/components/ui/container";
import Footer from "@/components/footer";
import { siteConfig } from "@/config/site";

export const metadata = {
  title: `من نحن | ${siteConfig.name}`,
  description: "تعرف على قصتنا ومتجرنا",
};

// Placeholder copy — the client replaces it with the real brand story.
const AboutPage = () => {
  return (
    <div>
      <Container>
        <div className="px-4 py-10 sm:px-6 lg:px-16 max-w-3xl">
          <h1 className="text-2xl font-bold text-gray-900 lg:text-3xl">من نحن</h1>
          <p className="text-gray-700 leading-8 mt-6">
            نحن متجر ملابس مصري يعمل أونلاين فقط، هدفنا أن نوصل لك ملابس
            عالية الجودة بأسعار مناسبة أينما كنت في مصر، مع تجربة شراء بسيطة
            وواضحة من أول ضغطة حتى استلام طلبك على باب البيت.
          </p>
          <p className="text-gray-700 leading-8 mt-4">
            نختار خامات مريحة وعملية، ونوضح المقاسات والأسعار ورسوم الشحن قبل
            إتمام الطلب بدون مفاجآت، ونوفر استبدالًا سهلًا للمقاس حتى تتسوق
            وأنت مطمئن.
          </p>
          <p className="text-gray-700 leading-8 mt-4">
            (نص تمهيدي — يستبدله العميل بقصة العلامة التجارية الحقيقية لاحقًا.)
          </p>
        </div>
      </Container>
      <Footer />
    </div>
  );
};

export default AboutPage;
