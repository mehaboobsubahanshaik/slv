import Link from "next/link";
import { PageShell } from "@/components/ui/Page";

export default function NotFound() {
  return (
    <PageShell narrow>
      <div className="card px-6 py-14 text-center">
        <p className="font-display text-6xl font-extrabold text-gold-gradient">404</p>
        <h1 className="mt-3 font-display text-2xl font-bold text-white">We could not find that page</h1>
        <p className="mt-2 text-sm text-ink-300">The link may be old, or the page may have moved.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/" className="btn btn-gold">
            Back to home
          </Link>
          <Link href="/showroom" className="btn btn-outline">
            Enter 3D showroom
          </Link>
          <Link href="/products" className="btn btn-ghost">
            Browse the shop
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
