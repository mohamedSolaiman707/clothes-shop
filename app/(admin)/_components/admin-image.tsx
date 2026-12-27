"use client";
import Image from "next/image";
import React, { useEffect, useState } from "react";

// Media-cleanup phase: admin image that never shows a broken
// alt-text tile. Stored image values can point at dead objects
// (deleted S3 file, old manual URL) even after resolveImageUrl
// fixes site-local paths — when the load fails, the parent is
// told via onFail (so a picker tile can remove itself entirely)
// and `fallback` renders instead of the broken image.

export default function AdminImage({
  src,
  alt,
  className,
  sizes,
  fallback = null,
  onFail,
  width,
  height,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  fallback?: React.ReactNode;
  onFail?: (src: string) => void;
  width?: number;
  height?: number;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) return <>{fallback}</>;
  return (
    <Image
      src={src}
      alt={alt}
      {...(width && height ? { width, height } : { fill: true })}
      sizes={sizes}
      className={className}
      onError={() => {
        setFailed(true);
        onFail?.(src);
      }}
    />
  );
}
