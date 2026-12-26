"use client";

import { useState } from "react";

export default function ProductGallery({
  images,
  name,
}: {
  images: Array<{ id: string; url: string; alt: string | null }>;
  name: string;
}) {
  const [active, setActive] = useState(0);
  if (images.length === 0) {
    return (
      <div className="card flex aspect-square items-center justify-center bg-slate-100 text-slate-400">
        No images available
      </div>
    );
  }
  return (
    <div>
      <div className="card aspect-square overflow-hidden bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={images[active].url}
          alt={images[active].alt ?? name}
          className="h-full w-full object-cover"
        />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Show image ${index + 1}`}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-100 sm:h-16 sm:w-16 ${
                index === active ? "border-orange-600" : "border-transparent"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={image.alt ?? `${name} thumbnail ${index + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
