"use client";

import Link from "next/link";
import Wordmark from "./wordmark";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE_DISPLAY,
  INSTAGRAM_HANDLE,
  STORE_NAME_LATIN,
  STORE_TAGLINE,
  WHATSAPP_NUMBER,
} from "@/lib/brand";
import { Banknote, Clock, Instagram, Mail, MapPin, MessageCircle, RefreshCcw, Tag, Truck } from "lucide-react";
import { isKidsLikeTheme, themeCopy } from "@/lib/kids-theme";
import { ZomaLetters } from "@/components/zoma-brand";
import {
  ZOMA_ADDRESS,
  ZOMA_HOURS,
  ZOMA_PHONE_DISPLAY,
  ZOMA_WHATSAPP_NUMBER,
} from "@/lib/zoma-preset";
import { useStoreTheme } from "@/components/store-theme-context";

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
  { label: "سياسة الخصوصية", href: "/privacy" },
  { label: "الشروط والأحكام", href: "/terms" },
  { label: "من نحن", href: "/about" },
  { label: "تواصل معنا", href: "/contact" },
];

// Hardening: footer renders on every page (incl. client pages), so
// these stay honest generics — the precise coverage/exchange window
// live on the server-rendered home, /shipping and /returns pages.
const notes = [
  { icon: Truck, label: "شحن داخل مصر" },
  { icon: Banknote, label: "الدفع عند الاستلام" },
  { icon: RefreshCcw, label: "استبدال مقاس سهل" },
];

const columnTitle = (text: string) => (
  <p className="font-extrabold text-[15px] md:text-base">
    {text}
    <span className="mt-1 block h-1 w-8 bg-brand md:mt-1.5 md:w-10" />
  </p>
);

// Design phase: full ink-black footer with a big wordmark.
// Quick-fixes phase: organized link columns + a real contact block
// (brand.ts constants) instead of the empty black area.
const Footer = () => {
  // ZOMA-ready: slogan + giant wordmark follow the identity — ZOMA
  // by default, the generic kids fallback only when explicitly set.
  // Client-safe: theme comes from routes-layout context. An async
  // server Footer imported into client pages (cart/favorites/
  // checkout) crashed those pages at the error boundary.
  const theme = useStoreTheme();
  const isKids = isKidsLikeTheme(theme);
  const isZoma = theme === "zoma";
  const whatsappNumber = isZoma ? ZOMA_WHATSAPP_NUMBER : WHATSAPP_NUMBER;
  const phoneDisplay = isZoma ? ZOMA_PHONE_DISPLAY : CONTACT_PHONE_DISPLAY;
  return (
    <footer className="bg-ink text-paper border-t-2 border-ink mt-0">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5 md:py-10 md:gap-8 lg:py-12">
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:gap-8 lg:grid-cols-4">
          <div className="col-span-2 flex flex-col items-start gap-2 md:col-span-1 md:gap-3">
            <Wordmark light theme={theme} className="text-2xl md:text-4xl" />
            {!isZoma && (
              <p className="text-sm font-semibold text-paper/70">{isKids ? themeCopy(theme).tagline : STORE_TAGLINE}</p>
            )}
            <div className="mt-0.5 flex flex-row flex-wrap gap-x-4 gap-y-1.5 md:mt-1 md:flex-col md:gap-2">
              {(isZoma
                ? [
                    { icon: Tag, label: "الأسعار واضحة على كل قطعة" },
                    { icon: Banknote, label: "الدفع عند الاستلام" },
                    { icon: RefreshCcw, label: "استبدال مقاس سهل" },
                  ]
                : notes
              ).map(({ icon: Icon, label }) => (
                <span key={label} className="flex items-center gap-1.5 font-bold text-xs md:gap-2 md:text-sm">
                  <Icon size={18} className="text-brand" />
                  {label}
                </span>
              ))}
            </div>
          </div>

          <nav className="flex flex-col items-start gap-0.5 md:gap-2.5">
            {columnTitle("تسوّق")}
            {shopLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="py-2 text-sm font-bold leading-6 text-paper/85 transition hover:text-brand md:py-0 md:text-sm md:leading-normal"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <nav className="flex flex-col items-start gap-0.5 md:gap-2.5">
            {columnTitle("المساعدة")}
            {policyLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="py-2 text-sm font-bold leading-6 text-paper/85 transition hover:text-brand md:py-0 md:text-sm md:leading-normal"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="col-span-2 flex flex-col items-start gap-0.5 md:col-span-1 md:gap-2.5">
            {columnTitle("تواصل معنا")}
            <a
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 py-2 text-sm font-bold leading-6 text-paper/85 transition hover:text-brand md:py-0 md:text-sm md:leading-normal"
            >
              <MessageCircle size={18} className="text-brand" />
              <bdi>واتساب:{" "}<span dir="ltr" className="ms-1">{phoneDisplay}</span></bdi>
            </a>
            {!isZoma && CONTACT_EMAIL && (
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="flex items-center gap-2 py-2 text-sm font-bold leading-6 text-paper/85 transition hover:text-brand md:py-0 md:text-sm md:leading-normal"
            >
              <Mail size={18} className="text-brand" />
              <span dir="ltr">{CONTACT_EMAIL}</span>
            </a>
            )}
            {isZoma && (
              <>
                <p className="flex items-start gap-2 py-2 text-sm font-bold leading-6 text-paper/85 md:py-0 md:leading-normal">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-brand" />
                  {ZOMA_ADDRESS}
                </p>
                <p className="flex items-center gap-2 py-2 text-sm font-bold leading-6 text-paper/85 md:py-0 md:leading-normal">
                  <Clock size={18} className="text-brand" />
                  {ZOMA_HOURS}
                </p>
              </>
            )}
            {/* Shown only once the client confirms a real handle in
                lib/brand.ts — never invent one. */}
            {INSTAGRAM_HANDLE ? (
              <a
                href={`https://instagram.com/${INSTAGRAM_HANDLE.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 py-2 text-sm font-bold leading-6 text-paper/85 transition hover:text-brand md:py-0 md:text-sm md:leading-normal"
              >
                <Instagram size={18} className="text-brand" />
                <span dir="ltr">{INSTAGRAM_HANDLE}</span>
              </a>
            ) : null}
          </div>
        </div>

        <p className="border-t border-paper/20 pt-3 text-xs font-semibold text-paper/60 md:pt-5 md:text-sm">
          {isZoma
            ? `© ${new Date().getFullYear()} ZOMA — جميع الحقوق محفوظة`
            : `© ${new Date().getFullYear()} ${themeCopy(theme).storeName} — جميع الحقوق محفوظة`}
        </p>
      </div>

      {/* Homepage-wow phase: giant outlined wordmark closing the page. */}
      {isZoma ? (
        <div
          aria-hidden="true"
          className="select-none overflow-visible px-4 pb-6 pt-2 text-center leading-none"
        >
          <ZomaLetters className="text-[16vw] leading-[1.05] opacity-80 md:text-[11vw] lg:text-[9rem]" />
        </div>
      ) : isKids ? (
        <div
          aria-hidden="true"
          className="select-none overflow-visible px-4 pb-6 pt-2 text-center"
        >
          <span className="block text-[10vw] font-extrabold leading-[1.15] tracking-tight text-[#F8C8D8] opacity-70 md:text-[7vw] lg:text-[6rem]">
            حضن الأم
          </span>
        </div>
      ) : (
        <div
          dir="ltr"
          aria-hidden="true"
          className="select-none overflow-visible px-4 pb-6 pt-2 text-center"
        >
          <span className="text-outline-paper block text-[13vw] font-black leading-[1.05] md:text-[20vw] tracking-tight opacity-40 lg:text-[15rem]">
            {STORE_NAME_LATIN}
          </span>
        </div>
      )}
    </footer>
  );
};

export default Footer;
