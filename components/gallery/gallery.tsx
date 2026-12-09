"use client";

import NextImage from "next/image";
import { Tab } from "@headlessui/react";

import GalleryTab from "./gallery-tab";

interface GalleryProps {
  images: string[];
}

// Design phase: streetwear gallery — 3:4 frame with a thick ink border,
// hover zoom on the main image, and a thumbnail rail underneath.
const Gallery: React.FC<GalleryProps> = ({ images = [] }) => {
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";
  return (
    <Tab.Group as="div" className="flex flex-col gap-4">
      <Tab.Panels className="w-full">
        {images.map((image, index) => (
          <Tab.Panel key={index}>
            <div className="group aspect-[3/4] relative w-full overflow-hidden border-2 border-ink bg-white">
              <NextImage
                fill
                src={`${baseUrl}${image}`}
                alt="Image"
                className="object-cover object-center opacity-0 duration-500 transition-all group-hover:scale-110"
                onLoad={(
                  event: React.SyntheticEvent<HTMLImageElement, Event>
                ) => event.currentTarget.classList.remove("opacity-0")}
              />
            </div>
          </Tab.Panel>
        ))}
      </Tab.Panels>
      {images.length > 1 && (
        <Tab.List className="flex gap-3 flex-wrap">
          {images.map((image, index) => (
            <GalleryTab image={image} key={index} />
          ))}
        </Tab.List>
      )}
    </Tab.Group>
  );
};

export default Gallery;
