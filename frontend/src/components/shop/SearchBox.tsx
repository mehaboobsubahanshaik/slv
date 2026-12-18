"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

export function SearchBox() {
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(params.get("q") ?? "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.replace(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
  };
  return (
    <form onSubmit={submit} className="mb-6 flex max-w-xl gap-2" role="search">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
        <input
          className="field !pl-10"
          type="search"
          placeholder="Search by product, brand or model"
          aria-label="Search products"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
      </div>
      <button className="btn btn-gold">Search</button>
    </form>
  );
}
