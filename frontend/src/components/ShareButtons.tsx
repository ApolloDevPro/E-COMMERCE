"use client";

import { useState } from "react";

export default function ShareButtons({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // user cancelled share
    }
  }

  const encoded = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-medium text-slate-500">Share:</span>
      <button type="button" onClick={copyLink} className="rounded-full border border-slate-200 px-3 py-1 font-medium text-slate-700 hover:border-orange-300 hover:text-orange-600">
        {copied ? "Link copied!" : "Copy link"}
      </button>
      <a
        href={`https://wa.me/?text=${text}%20${encoded}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-full border border-slate-200 px-3 py-1 font-medium text-emerald-700 hover:border-emerald-300"
      >
        WhatsApp
      </a>
      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encoded}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-full border border-slate-200 px-3 py-1 font-medium text-blue-700 hover:border-blue-300"
      >
        Facebook
      </a>
      <a
        href={`https://twitter.com/intent/tweet?text=${text}&url=${encoded}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-full border border-slate-200 px-3 py-1 font-medium text-slate-800 hover:border-slate-400"
      >
        X
      </a>
    </div>
  );
}
