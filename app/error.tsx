"use client";

import Link from "next/link";

// Hardening (Group B): Arabic error boundary with recovery actions —
// never a dead English stack page. reset() retries the segment;
// home/shop/search links always work.
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-6xl font-black">
        حصلت مشكلة<span className="text-brand-dark">.</span>
      </p>
      <p className="mt-4 max-w-md text-base font-bold leading-relaxed text-neutral-600">
        الصفحة دي معرفتش تتحمّل دلوقتي. جرّب تاني، أو كمّل تسوّق من
        المتجر — سلتك وحسابك زي ما هما.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="flex min-h-12 items-center border-2 border-ink bg-brand px-6 font-black text-white shadow-hard transition hover:bg-ink hover:text-paper"
        >
          حاول مرة أخرى
        </button>
        <Link
          href="/shop"
          className="flex min-h-12 items-center border-2 border-ink bg-white px-6 font-black shadow-hard transition hover:bg-paper"
        >
          روح للمتجر
        </Link>
        <Link
          href="/"
          className="flex min-h-12 items-center border-2 border-ink bg-white px-6 font-black shadow-hard transition hover:bg-paper"
        >
          الصفحة الرئيسية
        </Link>
      </div>
    </main>
  );
}
