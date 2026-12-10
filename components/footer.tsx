import Link from "next/link";
import Wordmark from "./wordmark";
import { STORE_NAME, STORE_NAME_LATIN, STORE_TAGLINE } from "@/lib/brand";
import { Truck, Banknote, RefreshCcw } from "lucide-react";

const policyLinks = [
  { label: "سياسة الشحن", href: "/shipping" },
  { label: "الاسترجاع والاستبدال", href: "/returns" },
  { label: "من نحن", href: "/about" },
  { label: "تواصل معنا", href: "/contact" },
];

const notes = [
  { icon: Truck, label: "شحن لكل المحافظات" },
  { icon: Banknote, label: "دفع كاش أو أونلاين" },
  { icon: RefreshCcw, label: "استبدال مقاس خلال 14 يوم" },
];

// Design phase: full ink-black footer with a big wordmark.
const Footer = () => {
  return (
    <footer className="bg-ink text-paper border-t-2 border-ink mt-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6 lg:py-12 lg:gap-8">
        <div className="flex flex-col items-start gap-3">
          <Wordmark light className="text-3xl sm:text-5xl" />
          <p className="font-bold text-paper/70">{STORE_TAGLINE}</p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-8 gap-y-3 border-y border-paper/20 py-5">
          {policyLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="font-bold hover:text-brand transition"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-wrap gap-x-8 gap-y-3">
          {notes.map(({ icon: Icon, label }) => (
            <span key={label} className="flex items-center gap-2 font-bold text-sm">
              <Icon size={18} className="text-brand" />
              {label}
            </span>
          ))}
        </div>

        <p className="text-sm text-paper/60 font-semibold">
          © {new Date().getFullYear()} {STORE_NAME}، جميع الحقوق محفوظة.
        </p>
      </div>

      {/* Homepage-wow phase: giant outlined wordmark closing the page. */}
      <div
        dir="ltr"
        aria-hidden="true"
        className="select-none overflow-hidden px-4 pb-2 text-center"
      >
        <span className="text-outline-paper block text-[20vw] font-black leading-[0.85] tracking-tight opacity-40 lg:text-[15rem]">
          {STORE_NAME_LATIN}
        </span>
      </div>
    </footer>
  );
};

export default Footer;
