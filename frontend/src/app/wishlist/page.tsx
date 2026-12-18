import type { Metadata } from "next";
import { WishlistView } from "@/components/shop/WishlistView";
import { PageHeader, PageShell } from "@/components/ui/Page";

// Signed-in page: its content renders in the browser after the session loads,
// so it is not part of the instant-navigation check.
export const instant = false;

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Saved" title="Your wishlist" />
      <WishlistView />
    </PageShell>
  );
}
