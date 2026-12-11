import NextImage from "next/image";
import { Tab } from "@headlessui/react";

import { cn } from "@/lib/utils";

interface GalleryTabProps {
  image: string;
  alt?: string;
}

// Design phase: square thumbnail with an ink border; the selected thumb
// gets an accent outline and a hard shadow. shrink-0 keeps thumbs at full
// size inside the scrollable mobile strip / desktop rail (gallery.tsx).
const GalleryTab: React.FC<GalleryTabProps> = ({ image, alt = "صورة المنتج" }) => {
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

  return (
    <Tab className="relative h-16 w-16 shrink-0 lg:h-20 lg:w-20 cursor-pointer overflow-hidden border-2 border-ink bg-white focus:outline-none">
      {({ selected }) => (
        <div>
          <span className="absolute h-full w-full inset-0 overflow-hidden">
            <NextImage
              fill
              src={`${baseUrl}${image}`}
              alt={alt}
              className="object-cover object-center"
              sizes="(max-width: 1024px) 64px, 80px"
            />
          </span>
          <span
            className={cn(
              "absolute inset-0",
              selected
                ? "ring-2 ring-inset ring-brand shadow-hard"
                : "ring-1 ring-inset ring-transparent"
            )}
          />
        </div>
      )}
    </Tab>
  );
};

export default GalleryTab;
