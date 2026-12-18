import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";

/** Standard page frame for every non-3D page: clears the fixed header, adds the footer. */
export function PageShell({ children, footer = true, narrow = false }: { children: ReactNode; footer?: boolean; narrow?: boolean }) {
  return (
    <>
      <main className="min-h-[70svh] pb-16 pt-[calc(var(--header-h)+1.5rem)] sm:pt-[calc(var(--header-h)+2.25rem)]">
        <div className={narrow ? "container-page max-w-3xl" : "container-page"}>{children}</div>
      </main>
      {footer && <Footer />}
    </>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1.5 font-display text-2xl font-extrabold leading-tight text-white sm:text-3xl lg:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-ink-300 sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-lg font-bold text-white">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
