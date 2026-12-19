"use client";

import Link from "next/link";

import { ZomaDemoBanner, ZomaWordmark } from "@/components/zoma-brand";

// ZOMA-ready: branded Arabic error boundary with recovery actions —
// never a dead English stack page, and never another brand's name.
// reset() retries the segment; home/shop links always work. The cart
// is sanitized on load, so a stale cart line lands here never.
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
      <ZomaWordmark mascotClassName="h-14 w-14" lettersClassName="text-4xl" />
      <p className="mt-6 text-4xl font-black lg:text-6xl">
        حصلت مشكلة<span className="text-brand-dark">.</span>
      </p>
      <p className="mt-4 max-w-md text-base font-bold leading-relaxed text-neutral-600">
        الصفحة دي معرفتش تتحمّل دلوقتي في متجر ZOMA. جرّبي تاني، أو
        كمّلي تسوّق من المتجر — سلتك زي ما هي.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="flex min-h-12 items-center border-2 border-ink bg-brand px-6 font-black text-white shadow-hard transition hover:bg-ink hover:text-paper"
        >
          حاولي مرة أخرى
        </button>
        <Link
          href="/shop"
          className="flex min-h-12 items-center border-2 border-ink bg-white px-6 font-black shadow-hard transition hover:bg-paper"
        >
          روحي للمتجر
        </Link>
        <Link
          href="/"
          className="flex min-h-12 items-center border-2 border-ink bg-white px-6 font-black shadow-hard transition hover:bg-paper"
        >
          الصفحة الرئيسية
        </Link>
      </div>
      <div className="mt-10 w-full max-w-md overflow-hidden rounded-full">
        <ZomaDemoBanner />
      </div>
    </main>
  );
}
