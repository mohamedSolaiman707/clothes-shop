import Link from "next/link";

type TitleHeaderProps = {
  title: string;
  url: string;
};

// Design phase: heavy section heading with an accent bar and a bold
// "view all" link (storefront homepage only — the admin has its own
// title-header component).
const TitleHeader = ({ title, url }: TitleHeaderProps) => {
  return (
    <div className="flex justify-between items-end px-4 py-6 mt-10">
      <h1 className="font-black text-3xl sm:text-4xl">
        {title}
        <span className="mt-2 block h-1.5 w-16 bg-brand" />
      </h1>
      <Link
        className="font-black text-base underline decoration-brand decoration-4 underline-offset-4 hover:text-brand"
        href={url}
      >
        عرض الكل
      </Link>
    </div>
  );
};

export default TitleHeader;
