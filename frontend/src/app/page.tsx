import { Hero } from "@/components/home/Hero";
import { HomeSections } from "@/components/home/Sections";
import { Footer } from "@/components/layout/Footer";

export default function HomePage() {
  return (
    <>
      <main>
        <Hero />
        <HomeSections />
      </main>
      <Footer />
    </>
  );
}
