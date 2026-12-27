"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useCallback, type FormEvent, type KeyboardEvent } from "react";
import { apiFetch } from "@/lib/api";

export default function SearchBox({ defaultValue = "" }: { defaultValue?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const blurRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const HISTORY_KEY = "shopkart:search-history";
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(HISTORY_KEY);
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) setHistory(list.filter((s) => typeof s === "string").slice(0, 6));
      } catch {
        setHistory([]);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const fetchSuggestions = useCallback(async (q: string) => {
    if (q.trim().length < 2) { setSuggestions([]); setOpen(false); return; }
    setLoading(true);
    try {
      const res = await apiFetch(`/api/search/suggest?q=${encodeURIComponent(q)}`);
      const json = await res.json().catch(() => null);
      const items: string[] = json?.data?.suggestions ?? [];
      setSuggestions(items.slice(0, 8));
      setOpen(items.length > 0);
      setActiveIndex(-1);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(value), 250);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [value, fetchSuggestions]);

  function saveHistory(term: string) {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...history.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setHistory(next);
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function clearHistory() {
    setHistory([]);
    try {
      window.localStorage.removeItem(HISTORY_KEY);
    } catch {
      // ignore storage errors
    }
  }

  function navigate(term: string) {
    if (!term.trim()) return;
    saveHistory(term);
    setOpen(false);
    setSuggestions([]);
    router.push(`/search?q=${encodeURIComponent(term.trim())}`);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      navigate(suggestions[activeIndex]);
    } else {
      navigate(value);
    }
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div className="relative order-3 w-full md:order-none md:flex-1 md:max-w-2xl">
      <form onSubmit={handleSubmit} role="search" autoComplete="off">
        <div className="flex">
          <input
            ref={inputRef}
            type="search"
            name="q"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKey}
            onFocus={() => { if (suggestions.length > 0 || value.trim().length < 2) setOpen(true); }}
            onBlur={() => { blurRef.current = setTimeout(() => { setOpen(false); setActiveIndex(-1); }, 150); }}
            placeholder="Search products, brands and categories..."
            aria-label="Search products"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls="search-suggestions"
            aria-activedescendant={activeIndex >= 0 ? `suggestion-${activeIndex}` : undefined}
            role="combobox"
            className="w-full rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:bg-white"
          />
          <button
            type="submit"
            className="rounded-r-lg bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Search
          </button>
        </div>
      </form>

      {open && value.trim().length < 2 && history.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Recent searches</span>
            <button
              type="button"
              onMouseDown={(e) => { e.preventDefault(); clearHistory(); }}
              className="text-xs text-slate-400 hover:text-orange-600"
            >
              Clear
            </button>
          </div>
          <ul aria-label="Recent searches">
            {history.map((term) => (
              <li key={term}>
                <button
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); if (blurRef.current) clearTimeout(blurRef.current); navigate(term); }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  <span className="text-slate-400" aria-hidden="true">↺</span>
                  {term}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(open || loading) && value.trim().length >= 2 && (
        <ul
          id="search-suggestions"
          ref={listRef}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          {loading && (
            <li className="px-4 py-2.5 text-xs text-slate-400">Searching...</li>
          )}
          {!loading && suggestions.map((s, i) => (
            <li
              key={s}
              id={`suggestion-${i}`}
              role="option"
              aria-selected={i === activeIndex}
              onMouseDown={(e) => { e.preventDefault(); if (blurRef.current) clearTimeout(blurRef.current); navigate(s); }}
              onMouseEnter={() => setActiveIndex(i)}
              className={`flex cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm ${
                i === activeIndex ? "bg-orange-50 text-orange-700" : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.5" />
                <path strokeLinecap="round" d="m13 13 3.5 3.5" />
              </svg>
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
