"use client";

import Link from "next/link";
import { STORE_NAME, STORE_TAGLINE } from "@/lib/brand";

// Design phase: streetwear hero — keeps the existing bg3.png backdrop,
// adds a dark overlay, a huge heavy headline from the brand, and an
// accent call-to-action to the shop.
const Billboard = () => {
  const baseUrl =
    "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com/bg3.png";

  return (
    <div className="pt-6 sm:pt-8">
      <div
        style={{
          backgroundImage: `url(${baseUrl})`,
        }}
        className="relative aspect-[4/3] md:aspect-[2.4/1] overflow-hidden bg-cover bg-center border-2 border-ink shadow-hard-lg"
      >
        <div className="absolute inset-0 bg-ink/55" />
        <div className="relative h-full w-full flex flex-col justify-center items-center text-center gap-y-6 px-4">
          <span className="bg-brand text-white text-xs sm:text-sm font-black px-3 py-1 border-2 border-ink -rotate-2">
            تشكيلة جديدة
          </span>
          <h1 className="font-black text-paper text-3xl sm:text-5xl lg:text-6xl leading-tight drop-shadow-[4px_4px_0_rgba(10,10,10,0.9)]">
            {STORE_NAME}
          </h1>
          <p className="text-paper font-bold text-sm sm:text-lg">
            {STORE_TAGLINE}
          </p>
          <Link
            href="/shop"
            className="bg-brand text-white font-extrabold text-[15px] sm:text-base px-8 py-3 border-2 border-ink shadow-hard hover:bg-ink hover:text-paper transition"
          >
            تسوّق الآن
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Billboard;
