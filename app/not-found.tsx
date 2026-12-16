import Link from "next/link";
import Footer from "@/components/footer";
import NavBar from "@/components/navbar";

// Hardening (Group B): Arabic 404 with recovery CTAs (home / shop /
// search) instead of a bare «404 |» line.
export default function NotFound() {
  return (
    <>
      <NavBar />
      <main className="mx-auto flex min-h-[55vh] w-full max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-7xl font-black" dir="ltr">
          404<span className="text-brand-dark">.</span>
        </p>
        <h1 className="mt-4 text-2xl font-black">الصفحة دي مش موجودة</h1>
        <p className="mt-3 max-w-md text-base font-bold leading-relaxed text-neutral-600">
          يمكن اللينك اتغيّر أو المنتج اتشال من المتجر. دوّر على اللي
          عايزه أو شوف أحدث القطع.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/shop"
            className="flex min-h-12 items-center border-2 border-ink bg-brand px-6 font-black text-white shadow-hard transition hover:bg-ink hover:text-paper"
          >
            تسوّق من المتجر
          </Link>
          <form action="/shop" method="get" role="search" className="flex">
            <label htmlFor="not-found-search" className="sr-only">
              ابحث في المتجر
            </label>
            <input
              id="not-found-search"
              name="q"
              type="search"
              placeholder="دوّر بالعامية… تيشيرت اسود"
              className="min-h-12 w-52 border-2 border-ink bg-white px-3 font-bold outline-none focus:shadow-hard"
            />
            <button
              type="submit"
              className="min-h-12 border-2 border-s-0 border-ink bg-ink px-4 font-black text-paper"
            >
              ابحث
            </button>
          </form>
          <Link
            href="/"
            className="flex min-h-12 items-center border-2 border-ink bg-white px-6 font-black shadow-hard transition hover:bg-paper"
          >
            الصفحة الرئيسية
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
