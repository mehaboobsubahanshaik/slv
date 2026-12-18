import { Suspense } from "react";
import type { Metadata } from "next";
import { ShowroomExperience } from "@/components/showroom/ShowroomExperience";

export const metadata: Metadata = {
  title: "3D Showroom",
  description: "Walk through the SLV virtual showroom: Mobile World, Accessories World, Gadget World, the Repair Centre and Offers.",
};

export default function ShowroomPage() {
  return (
    <Suspense fallback={<div className="h-svh bg-ink-950" />}>
      <ShowroomExperience />
    </Suspense>
  );
}
