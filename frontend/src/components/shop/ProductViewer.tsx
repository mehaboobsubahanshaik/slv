"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { Rotate3d } from "lucide-react";
import { brandBySlug } from "@/lib/brands";
import { DEPARTMENTS } from "@/lib/departments";
import { useQuality } from "@/lib/stores/quality";
import { ProductImage } from "./ProductImage";

const ProductViewerCanvas = dynamic(() => import("@/components/three/viewer/ProductViewerCanvas"), { ssr: false });

/** Illustrative 3D preview used when browsing products; falls back to the placeholder tile without WebGL. */
export function ProductViewer({
  name,
  department,
  brandSlug,
  categorySlug,
}: {
  name: string;
  department: string;
  brandSlug?: string | null;
  categorySlug?: string | null;
}) {
  const webgl = useQuality((s) => s.webgl);
  const prefer2d = useQuality((s) => s.prefer2d);
  const detect = useQuality((s) => s.detect);
  useEffect(() => detect(), [detect]);

  const gadget = DEPARTMENTS.find((d) => d.id === "gadgets")?.sections.find((s) => s.id === categorySlug);
  const kind = department === "mobiles" ? "phone" : gadget ? "gadget" : null;

  if (!kind || webgl !== true || prefer2d) {
    return <ProductImage alt={name} department={department} />;
  }
  return (
    <div className="relative size-full bg-[radial-gradient(90%_70%_at_50%_35%,rgba(226,184,87,0.16),transparent_65%)]">
      <ProductViewerCanvas kind={kind} color={brandBySlug(brandSlug ?? "")?.phone ?? "#8d86ad"} prop={gadget?.prop} />
      <p className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5 text-center text-[0.68rem] text-ink-300">
        <Rotate3d className="size-3.5 text-gold-300" /> Illustrative 3D model — drag to rotate. Not a photo of the actual product.
      </p>
    </div>
  );
}
