import Link from "next/link";
import Logo from "./Logo";

const policyLinks = [
  { label: "سياسة الشحن", href: "/shipping" },
  { label: "الاسترجاع والاستبدال", href: "/returns" },
  { label: "من نحن", href: "/about" },
  { label: "تواصل معنا", href: "/contact" },
];

const Footer = () => {
  return (
    <footer className="bg-white border-t">
      <div className="mx-auto py-6 flex flex-col items-center justify-center gap-4">
        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {policyLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-gray-700 hover:underline underline-offset-4"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center justify-center gap-2">
          <Logo />
          <p className="text-center text-md text-black font-serif">
            © 2023{" "}
            <a
              className="underline"
              target="_blank"
              href="https://github.com/kemalkujovic"
            >
              Kemal
            </a>
            ، جميع الحقوق محفوظة.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
