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
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="text-[26px] font-extrabold lg:text-[32px]">
          بياناتي
          <span className="mt-2 block h-1.5 w-16 bg-brand" />
        </h1>

        {!userId ? (
          <div className="mt-10 flex flex-col items-center gap-4 border-2 border-ink bg-white px-6 py-16 text-center shadow-hard">
            <UserRound className="h-14 w-14" />
            <h2 className="text-2xl font-extrabold">
              سجّل دخولك عشان تحفظ بياناتك
            </h2>
            <p className="max-w-md font-semibold text-neutral-600">
              بحسابك، بيانات التوصيل بتتحفظ مرة واحدة وتلاقيها جاهزة في كل
              طلب ومن أي جهاز. وكزائر، بياناتك بتتحفظ على جهازك بعد أول طلب.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                asChild
                className="h-12 border-2 border-ink bg-ink px-8 font-extrabold text-paper shadow-hard hover:bg-brand hover:text-white"
              >
                <Link href="/sign-in">تسجيل الدخول</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 border-2 border-ink px-8 font-extrabold shadow-hard"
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
