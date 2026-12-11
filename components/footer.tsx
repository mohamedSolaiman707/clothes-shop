import Link from "next/link";
import Wordmark from "./wordmark";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  INSTAGRAM_HANDLE,
  STORE_NAME,
  STORE_NAME_LATIN,
  STORE_TAGLINE,
  WHATSAPP_NUMBER,
} from "@/lib/brand";
import { Banknote, Instagram, Mail, MessageCircle, RefreshCcw, Truck } from "lucide-react";

const shopLinks = [
  { label: "الرئيسية", href: "/" },
  { label: "المتجر", href: "/shop" },
  { label: "المميزة", href: "/featured" },
  { label: "طلباتي", href: "/my-orders" },
];

const policyLinks = [
  // Order-tracking phase: guest tracking entry point.
  { label: "تتبع طلبك", href: "/track" },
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

const columnTitle = (text: string) => (
  <p className="font-black text-lg">
    {text}
    <span className="mt-1.5 block h-1 w-10 bg-brand" />
  </p>
);

// Design phase: full ink-black footer with a big wordmark.
// Quick-fixes phase: organized link columns + a real contact block
// (brand.ts constants) instead of the empty black area.
const Footer = () => {
  return (
    <footer className="bg-ink text-paper border-t-2 border-ink mt-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8 lg:py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col items-start gap-3">
            <Wordmark light className="text-3xl sm:text-4xl" />
            <p className="font-bold text-paper/70">{STORE_TAGLINE}</p>
            <div className="mt-1 flex flex-col gap-2">
              {notes.map(({ icon: Icon, label }) => (
                <span key={label} className="flex items-center gap-2 font-bold text-sm">
                  <Icon size={18} className="text-brand" />
                  {label}
                </span>
              ))}
            </div>
          </div>

          <nav className="flex flex-col items-start gap-2.5">
            {columnTitle("تسوّق")}
            {shopLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="font-bold text-paper/85 hover:text-brand transition"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <nav className="flex flex-col items-start gap-2.5">
            {columnTitle("المساعدة")}
            {policyLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="font-bold text-paper/85 hover:text-brand transition"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex flex-col items-start gap-2.5">
            {columnTitle("تواصل معنا")}
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 font-bold text-paper/85 hover:text-brand transition"
            >
              <MessageCircle size={18} className="text-brand" />
              واتساب: <span dir="ltr">{CONTACT_PHONE_DISPLAY}</span>
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="flex items-center gap-2 font-bold text-paper/85 hover:text-brand transition"
            >
              <Mail size={18} className="text-brand" />
              <span dir="ltr">{CONTACT_EMAIL}</span>
            </a>
            {/* Shown only once the client confirms a real handle in
                lib/brand.ts — never invent one. */}
            {INSTAGRAM_HANDLE ? (
              <a
                href={`https://instagram.com/${INSTAGRAM_HANDLE.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 font-bold text-paper/85 hover:text-brand transition"
              >
                <Instagram size={18} className="text-brand" />
                <span dir="ltr">{INSTAGRAM_HANDLE}</span>
              </a>
            ) : null}
          </div>
        </div>

        <p className="border-t border-paper/20 pt-5 text-sm text-paper/60 font-semibold">
          {`© ${new Date().getFullYear()} ${STORE_NAME} — جميع الحقوق محفوظة`}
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
