import Image from "next/image";
import Link from "next/link";
import { auth, currentUser } from "@clerk/nextjs/server";
import { MessageCircle, UserRound } from "lucide-react";

import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import { ClerkSignOutButton } from "@/components/clerk-islands";
import ProfileForm from "./_components/profile-form";
import AccountLinks from "./_components/account-links";
import FitProfileSection from "@/components/fit/fit-profile-section";
import { CONTACT_PHONE_DISPLAY, WHATSAPP_NUMBER } from "@/lib/brand";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// SEO phase: account pages are never indexed.
export const metadata = { title: "حسابي", robots: { index: false, follow: false } };

// Account-tab phase (Mo 2026-12-20): «حسابي» is the comprehensive
// home for everything user-related — profile identity, orders,
// favorites, device-order tracking, saved address («بياناتي» below),
// fit profile, help/policies/contact and sign-out. The drawer no
// longer carries an account section. Guests get the same hub with a
// sign-in/up card; their device orders and favorites still work.
const ProfilePage = async () => {
  let userId: string | null = null;
  let displayName = "";
  let email = "";
  let avatarUrl = "";
  try {
    userId = (await auth())?.userId ?? null;
    if (userId) {
      const user = await currentUser().catch(() => null);
      displayName =
        [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
        user?.username ||
        "";
      email = user?.primaryEmailAddress?.emailAddress ?? "";
      avatarUrl = user?.imageUrl ?? "";
    }
  } catch {
    userId = null;
  }

  const ordersCount = userId
    ? await db.order.count({ where: { userId } }).catch(() => 0)
    : 0;

  return (
    <div>
      <div className="mx-auto min-h-screen max-w-3xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <h1 className="text-[24px] font-extrabold lg:text-[32px]">
          حسابي
          <span className="mt-1.5 block h-1 w-12 bg-brand lg:mt-2 lg:h-1.5 lg:w-16" />
        </h1>

        {userId ? (
          <section
            aria-label="بيانات الحساب"
            className="mt-4 flex items-center gap-3 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-4 py-3.5 shadow-[0_6px_18px_rgba(35,64,77,0.06)]"
          >
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt=""
                width={52}
                height={52}
                sizes="52px"
                className="h-[52px] w-[52px] shrink-0 rounded-full border-2 border-[#BFE3D2] object-cover"
              />
            ) : (
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#D9F2E3] text-[#178A50]">
                <UserRound className="h-6 w-6" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-extrabold leading-tight text-[#23404D]">
                {displayName || "أهلًا بيكي في ZOMA"}
              </p>
              {email ? (
                <p dir="ltr" className="truncate text-right text-[13px] font-semibold text-neutral-500">
                  {email}
                </p>
              ) : null}
              <p className="mt-0.5 text-[13px] font-bold text-[#178A50]">
                {ordersCount > 0
                  ? `عندك ${ordersCount} ${ordersCount === 1 ? "طلب" : "طلبات"} على حسابك`
                  : "لسه مفيش طلبات على حسابك"}
              </p>
            </div>
          </section>
        ) : (
          <section
            aria-label="تسجيل الدخول"
            className="mt-4 flex flex-col items-center gap-2.5 rounded-[1.5rem] border border-[#BFE3D2] bg-white px-5 py-6 text-center shadow-[0_6px_18px_rgba(35,64,77,0.06)]"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D9F2E3] text-[#178A50]">
              <UserRound className="h-6 w-6" aria-hidden />
            </span>
            <h2 className="text-[17px] font-extrabold">أهلًا بيكي في ZOMA</h2>
            <p className="max-w-md text-sm font-semibold leading-relaxed text-neutral-600">
              سجّلي دخولك عشان طلباتك وبيانات توصيلك تتحفظ على حسابك وتوصلي
              لها من أي جهاز. ومن غير حساب، طلباتك على الجهاز ده ومفضلتك
              شغالين عادي تحت.
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2.5">
              <Button
                asChild
                className="h-11 rounded-full bg-brand px-7 font-extrabold text-white hover:bg-brand-dark"
              >
                <Link href="/sign-in">تسجيل الدخول</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border border-[#BFE3D2] bg-white px-7 font-extrabold"
              >
                <Link href="/sign-up">إنشاء حساب</Link>
              </Button>
            </div>
          </section>
        )}

        <AccountLinks />

        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#35B26F] px-6 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(53,178,111,0.30)] transition hover:bg-[#178A50]"
        >
          <MessageCircle className="h-5 w-5" aria-hidden />
          كلمينا واتساب
          <span dir="ltr">{CONTACT_PHONE_DISPLAY}</span>
        </a>

        <div id="saved-address" className="scroll-mt-20">
          {userId ? (
            <ProfileForm />
          ) : (
            <section className="mt-5 rounded-[1.5rem] border border-[#BFE3D2] bg-white p-4 sm:mt-8 sm:p-6">
              <h2 className="text-[16px] font-extrabold">بيانات التوصيل</h2>
              <p className="mt-1.5 text-sm font-semibold leading-relaxed text-neutral-600">
                كزائرة، بياناتك بتتحفظ على جهازك بعد أول طلب وتلاقيها جاهزة
                في إتمام الطلب. وبحسابك بتتحفظ مرة واحدة وتوصلي لها من أي
                جهاز.
              </p>
            </section>
          )}
        </div>

        {/* Fit Engine phase: saved fit profile — editable/deletable
            for signed-in (account) and guests (this device) alike. */}
        <FitProfileSection />

        {userId ? (
          <div className="mt-6">
            <ClerkSignOutButton />
          </div>
        ) : null}
      </div>
      <Footer />
    </div>
  );
};

export default ProfilePage;
