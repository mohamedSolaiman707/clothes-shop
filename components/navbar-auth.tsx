"use client";

import Link from "next/link";
import { UserButton, useUser } from "@clerk/nextjs";
import { Button } from "./ui/button";

// Perf phase 2: personal auth state is a client island. The server
// navbar/layout no longer calls currentUser(), so home/shop/product
// shells can be ISR-cached and shared; Clerk resolves this small
// area after paint with reserved space (no CLS).
export default function NavbarAuth() {
  const { isLoaded, isSignedIn, user } = useUser();
  const isAdmin = user?.publicMetadata?.isAdmin === true;
  if (!isLoaded) {
    return <div className="ms-2 flex min-h-11 items-center md:min-w-[11rem]" aria-hidden />;
  }
  if (isSignedIn) {
    return (
      <div className="ms-2 flex min-h-11 items-center gap-3 md:min-w-[11rem] md:justify-end">
        {isAdmin && <Link href="/admin" className="hidden text-sm font-bold transition hover:text-brand-dark md:block">لوحة التحكم</Link>}
        <Link href="/my-orders" className="hidden text-sm font-bold transition hover:text-brand-dark md:block">طلباتي</Link>
        <Link href="/profile" className="hidden text-sm font-bold transition hover:text-brand-dark md:block">بياناتي</Link>
        <div className="max-md:hidden"><UserButton appearance={{ elements: { avatarBox: { height: 35, width: 35 } } }} /></div>
      </div>
    );
  }
  return (
    <div className="ms-2 flex min-h-11 items-center gap-2 md:min-w-[11rem] md:justify-end">
      <Button className="hidden rounded-sm text-sm font-bold md:inline-flex lg:max-xl:px-2.5 lg:max-xl:text-sm whitespace-nowrap" asChild><Link href="/sign-up">إنشاء حساب</Link></Button>
      <Button className="hidden rounded-sm text-sm font-bold md:inline-flex lg:max-xl:px-2.5 lg:max-xl:text-sm whitespace-nowrap" asChild><Link href="/sign-in">تسجيل الدخول</Link></Button>
    </div>
  );
}
