"use client";

import Link from "next/link";
import { useEffect } from "react";

import { ZomaWordmark } from "@/components/zoma-brand";

// ZOMA error boundary: soft pastel, rounded, mother-friendly — never
// the old black/orange street styling and never a dead English page.
// Cart/favorites storage is sanitized on every rehydrate, so stale
// lines should land here never; if anything else fails, recovery
// actions always work.
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[STOREFRONT_ERROR]", {
      name: error?.name ?? "Error",
      ...(error?.digest ? { digest: error.digest } : {}),
    });
  }, [error]);
  return (
    <main data-theme="zoma" className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-8 text-center sm:py-16">
      <div className="w-full rounded-[2rem] border border-[#BFE3D2] bg-[#FFF8EE] px-5 py-8 shadow sm:px-6 sm:py-12-[0_18px_45px_rgba(39,65,86,0.08)]">
        <div className="flex justify-center">
          <ZomaWordmark variant="full" logoClassName="h-20 w-auto sm:h-32" />
        </div>
        <p className="mt-5 text-2xl font-extrabold sm:mt-6 sm:text-4xl text-[#274156] lg:text-5xl">
          حصلت مشكلة<span className="text-[#2FA37C]">.</span>
        </p>
        <p className="mx-auto mt-4 max-w-md text-sm font-bold sm:text-base leading-relaxed text-[#5B7183]">
          الصفحة دي معرفتش تتحمّل دلوقتي في متجر ZOMA. جرّبي تاني، أو
          كمّلي تسوّق من المتجر — سلتك زي ما هي.
        </p>
        <div className="mt-6 flex flex-wrap sm:mt-8 justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="flex min-h-11 items-center sm:min-h-12 rounded-full bg-[#2FA37C] px-6 font-extrabold text-white transition hover:bg-[#1F7A5C]"
          >
            حاولي مرة أخرى
          </button>
          <Link
            href="/shop"
            className="flex min-h-11 items-center sm:min-h-12 rounded-full border border-[#BFE3D2] bg-white px-6 font-extrabold text-[#274156] transition hover:bg-[#E3F2E9]"
          >
            روحي للمتجر
          </Link>
          <Link
            href="/"
            className="flex min-h-11 items-center sm:min-h-12 rounded-full border border-[#F3C6D3] bg-[#FDE8EF] px-6 font-extrabold text-[#274156] transition hover:bg-white"
          >
            الصفحة الرئيسية
          </Link>
        </div>
      </div>
    </main>
  );
}
