"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { RequireAuth } from "@/components/ui/RequireAuth";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { useLists } from "@/lib/stores/lists";
import type { Wishlist } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { ProductCard, ProductGridSkeleton } from "./ProductCard";

function Inner() {
  const ids = useLists((s) => s.wishlistIds);
  const { data, error, loading, reload } = useApi<Wishlist>("/api/wishlist", { auth: true });
  // refetch when an item is removed from a card on this page
  const count = ids.length;
  useEffect(() => {
    if (data && data.product_ids.length !== count) reload();
  }, [count, data, reload]);

  if (error) return <ErrorState error={error} retry={reload} />;
  if (!loading && !data?.items.length) {
    return (
      <EmptyState
        icon={Heart}
        title="Your wishlist is empty"
        body="Tap the heart on any product to save it here."
        action={
          <Link href="/products" className="btn btn-gold">
            Browse the shop
          </Link>
        }
      />
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {loading ? <ProductGridSkeleton count={4} /> : data!.items.filter((p) => ids.includes(p.id)).map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}

export function WishlistView() {
  return (
    <RequireAuth>
      <Inner />
    </RequireAuth>
  );
}
