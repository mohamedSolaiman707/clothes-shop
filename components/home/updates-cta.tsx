import Link from "next/link";
import { MessageCircle } from "lucide-react";
import {
  UPDATES_BADGE,
  UPDATES_HEADLINE,
  UPDATES_TEXT,
  WHATSAPP_NUMBER,
} from "@/lib/brand";
import Reveal from "@/components/reveal";

// Homepage-wow phase: closing "new drops" CTA band. Links to WhatsApp
// only when the client has set a real number in lib/brand.ts; until then
// it links to /contact — never an invented number.
const UpdatesCta = () => {
  const hasWhatsApp = WHATSAPP_NUMBER.trim().length > 0;
  const href = hasWhatsApp
    ? `https://wa.me/${WHATSAPP_NUMBER.replace(/[^\d]/g, "")}`
    : "/contact";

  return (
    <section className="border-y-2 border-ink bg-brand text-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 py-6 text-center lg:gap-5 lg:py-16">
        <Reveal className="flex flex-col items-center gap-4 lg:gap-5">
          <span className="rotate-2 border-2 border-ink bg-ink px-3 py-1 text-xs font-black lg:text-sm text-paper shadow-hard">
            {UPDATES_BADGE}
          </span>
          <h2 className="max-w-2xl text-[22px] font-extrabold leading-tight lg:text-4xl">
            {UPDATES_HEADLINE}
          </h2>
          <p className="max-w-xl text-sm font-semibold leading-relaxed text-white/90 lg:text-base">
            {UPDATES_TEXT}
          </p>
          <Link
            href={href}
            {...(hasWhatsApp
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className="flex min-h-11 items-center gap-2 border-2 border-ink bg-ink px-6 py-2.5 text-[15px] font-extrabold text-paper shadow-hard lg:px-7 lg:py-3 lg:text-base transition-all duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5"
          >
            <MessageCircle size={20} strokeWidth={2.4} />
            {hasWhatsApp ? "كلمنا واتساب" : "تواصل معنا"}
          </Link>
        </Reveal>
      </div>
    </section>
  );
};

export default UpdatesCta;
