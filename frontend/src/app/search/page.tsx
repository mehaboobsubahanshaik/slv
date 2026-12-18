import { Suspense } from "react";
import type { Metadata } from "next";
import { Catalogue, CatalogueFallback } from "@/components/shop/Catalogue";
import { SearchBox } from "@/components/shop/SearchBox";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <Suspense fallback={<CatalogueFallback />}>
      <Catalogue departmentTabs eyebrow="Search" title="Search the shop">
        <SearchBox />
      </Catalogue>
    </Suspense>
  );
}
