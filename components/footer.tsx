"use client";

import Link from "next/link";
import Wordmark from "./wordmark";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  INSTAGRAM_HANDLE,
  STORE_TAGLINE,
  WHATSAPP_NUMBER,
} from "@/lib/brand";
import {
  Banknote,
  Clock,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  RefreshCcw,
  Tag,
  Truck,
} from "lucide-react";
import { isKidsLikeTheme, themeCopy } from "@/lib/kids-theme";
import {
  ZOMA_ADDRESS,
  ZOMA_HOURS,
  ZOMA_PHONE_DISPLAY,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";
import { useStoreTheme } from "@/components/store-theme-context";

// Concept 1 (Mo picked): compact dark-teal footer. Mobile is two
// link columns (تسوّق | المساعدة, 4 + 4) under a small logo, then a
// compact contact block, one trust row and the copyright/legal row —
// no giant wordmark. Desktop balances brand / shop / help / contact
// across four columns. Real ZOMA facts only: Tanta branch, WhatsApp
// and hours come from lib/zoma-preset.ts; no payment/social icons or
// claims are invented (Instagram/email render only if ever confirmed
// in lib/brand.ts).

const shopLinks = [
  { label: "الرئيسية", href: "/" },
  { label: "المتجر", href: "/shop" },
  { label: "المميزة", href: "/featured" },
  { label: "طلباتي", href: "/my-orders" },
];

const helpLinks = [
  { label: "تتبع طلبك", href: "/track" },
  { label: "سياسة الشحن", href: "/shipping" },
  { label: "الاسترجاع والاستبدال", href: "/returns" },
  { label: "تواصل معنا", href: "/contact" },
];

// Legal/about links live in the copyright row so the two link
// columns stay balanced at 4 + 4 on mobile.
const legalLinks = [
  { label: "من نحن", href: "/about" },
  { label: "سياسة الخصوصية", href: "/privacy" },
  { label: "الشروط والأحكام", href: "/terms" },
];

// Honest generics only — precise coverage/exchange window live on
// /shipping and /returns.
const trustNotes = [
  { icon: Tag, label: "أسعار واضحة" },
  { icon: Banknote, label: "الدفع عند الاستلام" },
  { icon: RefreshCcw, label: "استبدال مقاس سهل" },
];

const genericNotes = [
  { icon: Truck, label: "شحن داخل مصر" },
  { icon: Banknote, label: "الدفع عند الاستلام" },
  { icon: RefreshCcw, label: "استبدال مقاس سهل" },
];

const columnTitle = (text: string) => (
  <p className="text-sm font-extrabold text-paper md:text-[15px]">
    {text}
    <span className="mt-1 block h-[3px] w-7 rounded-full bg-[#F59E0B]" />
  </p>
);

const linkClass =
  "flex min-h-10 items-center text-sm font-bold text-paper/85 transition hover:text-white md:min-h-9";

const Footer = () => {
  // Client-safe: theme comes from routes-layout context. An async
  // server Footer imported into client pages (cart/favorites/
  // checkout) crashed those pages at the error boundary.
  const theme = useStoreTheme();
  const isKids = isKidsLikeTheme(theme);
  const isZoma = theme === "zoma";
  const whatsappNumber = isZoma ? ZOMA_WHATSAPP_NUMBER : WHATSAPP_NUMBER;
  const phoneDisplay = isZoma ? ZOMA_PHONE_DISPLAY : CONTACT_PHONE_DISPLAY;
  const notes = isZoma ? trustNotes : genericNotes;

  return (
    <footer data-site-footer className="mt-0 bg-[#0E3A3B] text-paper">
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 md:py-8 lg:px-8">
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-[1.25fr_0.8fr_0.8fr_1.15fr] md:gap-8">
          {/* Brand: small full logo (tagline inside the SVG) */}
          <div className="col-span-2 flex flex-col items-start gap-1.5 md:col-span-1 md:gap-2.5">
            <Wordmark light theme={theme} className="text-2xl md:text-4xl" />
            {isZoma ? (
              <p className="hidden max-w-[17rem] text-[13px] font-semibold leading-5 text-paper/70 sm:block">
                كل احتياجاتك انتي والبيبي في مكان واحد، من حديثي الولادة لحد 3 سنين.
              </p>
            ) : (
              <p className="text-[13px] font-semibold text-paper/70">
                {isKids ? `حضن الأم — ${themeCopy(theme).tagline}` : STORE_TAGLINE}
              </p>
            )}
          </div>

          <nav aria-label="تسوّق" className="flex flex-col items-start">
            {columnTitle("تسوّق")}
            <div className="mt-1 flex flex-col items-start">
              {shopLinks.map((link) => (
                <Link key={link.href} href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              ))}
            </div>
          </nav>

          <nav aria-label="المساعدة" className="flex flex-col items-start">
            {columnTitle("المساعدة")}
            <div className="mt-1 flex flex-col items-start">
              {helpLinks.map((link) => (
                <Link key={link.href} href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              ))}
            </div>
          </nav>

          {/* Compact contact: WhatsApp pill + branch/hours lines */}
          <div className="col-span-2 flex flex-col items-start gap-2 md:col-span-1 md:gap-2.5">
            {columnTitle("تواصل معنا")}
            <a
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-3.5 text-sm font-extrabold text-paper ring-1 ring-white/15 transition hover:bg-white/15"
            >
              <MessageCircle size={18} className="shrink-0 text-[#7ED3B2]" />
              <bdi>
                واتساب:{" "}
                <span dir="ltr" className="ms-1">
                  {phoneDisplay}
                </span>
              </bdi>
            </a>
            {isZoma && (
              <div className="flex flex-col gap-1">
                <p className="flex items-start gap-2 text-[13px] font-semibold leading-5 text-paper/80">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-[#7ED3B2]" />
                  {ZOMA_ADDRESS}
                </p>
                <p className="flex items-center gap-2 text-[13px] font-semibold leading-5 text-paper/80">
                  <Clock size={16} className="shrink-0 text-[#7ED3B2]" />
                  {ZOMA_HOURS}
                </p>
              </div>
            )}
            {!isZoma && CONTACT_EMAIL && (
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="flex min-h-10 items-center gap-2 text-sm font-bold text-paper/85 transition hover:text-white"
              >
                <Mail size={16} className="shrink-0 text-[#7ED3B2]" />
                <span dir="ltr">{CONTACT_EMAIL}</span>
              </a>
            )}
            {/* Only once a real handle is confirmed in lib/brand.ts. */}
            {INSTAGRAM_HANDLE ? (
              <a
                href={`https://instagram.com/${INSTAGRAM_HANDLE.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-10 items-center gap-2 text-sm font-bold text-paper/85 transition hover:text-white"
              >
                <Instagram size={16} className="shrink-0 text-[#7ED3B2]" />
                <span dir="ltr">{INSTAGRAM_HANDLE}</span>
              </a>
            ) : null}
          </div>
        </div>

        {/* Trust row: real, already-operating promises only */}
        <ul className="mt-4 grid grid-cols-3 gap-1.5 border-y border-white/10 py-2.5 md:mt-6 md:py-3">
          {notes.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center justify-center gap-1.5 text-center text-[11px] font-extrabold leading-4 text-paper/90 sm:text-xs md:text-sm"
            >
              <Icon size={16} className="shrink-0 text-[#7ED3B2]" />
              {label}
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-2 md:pt-3">
          <p className="text-xs font-semibold text-paper/60 md:text-[13px]">
            {isZoma
              ? `© ${new Date().getFullYear()} ZOMA — جميع الحقوق محفوظة`
              : `© ${new Date().getFullYear()} ${themeCopy(theme).storeName} — جميع الحقوق محفوظة`}
          </p>
          <nav aria-label="روابط قانونية" className="flex items-center gap-4">
            {legalLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex min-h-10 items-center text-xs font-bold text-paper/70 transition hover:text-white md:min-h-9"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
