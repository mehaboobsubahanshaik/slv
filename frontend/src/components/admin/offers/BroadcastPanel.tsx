"use client";

import { useState, type FormEvent } from "react";
import { Megaphone } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { api } from "@/lib/api";
import { ConfirmDialog, Notice, useAction, type Schemas } from "../shared";

export function BroadcastPanel() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const { busy, run } = useAction();

  const review = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return setError("Enter a title of at least 3 characters.");
    if (body.trim().length < 3) return setError("Write the offer message.");
    setError(null);
    setConfirm(true);
  };
  const send = async () => {
    const res = await run(() => api<Schemas["Message"]>("/api/admin/offers/broadcast", { body: { title: title.trim(), body: body.trim() } }));
    setConfirm(false);
    if (res) {
      setResult(res.message);
      setTitle("");
      setBody("");
    }
  };

  return (
    <div className="card max-w-2xl p-4 sm:p-6">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
        <Megaphone className="size-5 text-gold-300" /> Tell customers about an offer
      </h2>
      <p className="mt-1.5 text-sm text-ink-300">
        Sends a notification only to customers who chose to receive offers from the shop. Customers who did not opt in are never contacted.
      </p>
      <form onSubmit={review} className="mt-4 space-y-3" noValidate>
        <Field label="Title" htmlFor="bc-title" required>
          <input id="bc-title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </Field>
        <Field label="Message" htmlFor="bc-body" required hint={`${body.length}/1000`}>
          <textarea id="bc-body" className="field min-h-28" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} />
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        {result && <Notice tone="good">{result}</Notice>}
        <button className="btn btn-gold" disabled={busy}>
          Review and send…
        </button>
      </form>
      <ConfirmDialog open={confirm} title="Send this offer to customers?" confirmLabel="Send now" busy={busy} onConfirm={send} onClose={() => setConfirm(false)}>
        <p>Every customer who opted in to offers will receive:</p>
        <div className="rounded-xl border border-white/10 bg-white/4 p-3">
          <p className="font-semibold text-white">{title}</p>
          <p className="mt-1 whitespace-pre-wrap">{body}</p>
        </div>
        <p className="font-semibold text-gold-200">A sent notification cannot be recalled or edited.</p>
      </ConfirmDialog>
    </div>
  );
}
