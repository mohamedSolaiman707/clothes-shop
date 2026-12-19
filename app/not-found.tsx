import Link from "next/link";
import Footer from "@/components/footer";
import NavBar from "@/components/navbar";

// Hardening (Group B): Arabic 404 with recovery CTAs (home / shop /
// search) instead of a bare «404 |» line.
export default function NotFound() {
  return (
    <div data-theme="zoma" className="min-h-screen w-full bg-paper text-ink">
      <NavBar />
      <main className="mx-auto flex min-h-[55vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-8 text-center sm:py-16">
        <p className="text-[44px] font-black leading-none sm:text-7xl" dir="ltr">
          404<span className="text-brand-dark">.</span>
        </p>
        <h1 className="mt-4 text-xl font-black sm:text-2xl">الصفحة دي مش موجودة</h1>
        <p className="mt-3 max-w-md text-sm font-bold leading-relaxed text-neutral-600 sm:text-base">
          يمكن اللينك اتغيّر أو المنتج اتشال من المتجر. دوّر على اللي
          عايزه أو شوف أحدث القطع.
        </p>
        <div className="mt-6 flex flex-wrap sm:mt-8 justify-center gap-3">
          <Link
            href="/shop"
            className="flex min-h-11 items-center rounded-full bg-brand sm:min-h-12 px-6 font-black text-white shadow-hard transition hover:bg-ink hover:text-paper"
          >
            تسوّق من المتجر
          </Link>
          <form action="/shop" method="get" role="search" className="flex max-w-full">
            <label htmlFor="not-found-search" className="sr-only">
              ابحث في المتجر
            </label>
            <input
              id="not-found-search"
              name="q"
              type="search"
              placeholder="دوّر بالعامية… تيشيرت اسود"
              className="min-h-12 w-44 border border-[#BFE3D2] sm:w-52 bg-white px-3 font-bold outline-none focus:shadow-hard"
            />
            <button
              type="submit"
              className="min-h-12 border border-s-0 border-[#BFE3D2] bg-brand px-4 font-black text-paper"
            >
              ابحث
            </button>
          </form>
          <Link
            href="/"
            className="flex min-h-11 items-center rounded-full border border-[#BFE3D2] bg-white sm:min-h-12 px-6 font-black shadow-hard transition hover:bg-paper"
          >
            الصفحة الرئيسية
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
