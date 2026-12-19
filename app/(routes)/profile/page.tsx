import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { UserRound } from "lucide-react";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import ProfileForm from "./_components/profile-form";
import FitProfileSection from "@/components/fit/fit-profile-section";

export const dynamic = "force-dynamic";

// SEO phase: account pages are never indexed.
export const metadata = { title: "بياناتي", robots: { index: false, follow: false } };

// Saved-address phase: «بياناتي» — signed-in customers view/edit the
// saved delivery details that prefill checkout. Guests get a friendly
// Arabic sign-in prompt (same pattern as /my-orders); guest details
// still save locally on their device after an order.
const ProfilePage = async () => {
  let userId: string | null = null;
  try {
    userId = (await auth())?.userId ?? null;
  } catch {
    userId = null;
  }

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          بياناتي
          <span className="mt-1.5 block h-1 w-12 lg:mt-2 lg:h-1.5 lg:w-16 bg-brand" />
        </h1>

        {!userId ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-8 sm:mt-10 sm:gap-4 sm:rounded-[2rem] sm:px-6 sm:py-12 text-center shadow-hard">
            <UserRound className="h-11 w-11 sm:h-14 sm:w-14" />
            <h2 className="text-xl font-extrabold sm:text-2xl">
              سجّل دخولك عشان تحفظ بياناتك
            </h2>
            <p className="max-w-md text-sm font-semibold leading-relaxed text-neutral-600 sm:text-base">
              بحسابك، بيانات التوصيل بتتحفظ مرة واحدة وتلاقيها جاهزة في كل
              طلب ومن أي جهاز. وكزائر، بياناتك بتتحفظ على جهازك بعد أول طلب.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                asChild
                className="h-12 rounded-full bg-brand px-8 font-extrabold text-white shadow-hard-brand hover:bg-brand-dark"
              >
                <Link href="/sign-in">تسجيل الدخول</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full border border-[#BFE3D2] bg-white px-8 font-extrabold shadow-hard"
              >
                <Link href="/sign-up">إنشاء حساب</Link>
              </Button>
            </div>
          </div>
        ) : (
          <ProfileForm />
        )}

        {/* Fit Engine phase: saved fit profile — editable/deletable
            for signed-in (account) and guests (this device) alike. */}
        <FitProfileSection />
      </div>
      <Footer />
    </div>
  );
};

export default ProfilePage;
