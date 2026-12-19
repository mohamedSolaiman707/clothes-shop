import Link from "next/link";

type TitleHeaderProps = {
  title: string;
  url?: string;
  /** Homepage-wow phase: customizable "view all" label (default عرض الكل). */
  linkLabel?: string;
};

// Design phase: heavy section heading with an accent bar and a bold
// "view all" link (storefront homepage only — the admin has its own
// title-header component). Design-fix: the heading no longer carries its
// own padding/margins — the homepage section wrapper owns the rhythm.
const TitleHeader = ({ title, url, linkLabel = "عرض الكل" }: TitleHeaderProps) => {
  return (
    <div className="flex justify-between items-end">
      <h2 className="font-extrabold text-[20px] lg:text-3xl">
        {title}
        <span className="mt-1 block h-1 w-10 lg:mt-2 lg:h-1.5 lg:w-16 bg-brand" />
      </h2>
      {url && (
        <Link
          className="inline-flex min-h-11 items-center font-bold text-sm underline decoration-brand lg:text-base decoration-4 underline-offset-4 hover:text-brand"
          href={url}
        >
          {linkLabel}
        </Link>
      )}
    </div>
  );
};

export default TitleHeader;
