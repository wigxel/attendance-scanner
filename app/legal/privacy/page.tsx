"use client";
import { formatDate } from "date-fns";
import "./../terms/legal.css";
import Privacy from "./privacy.mdx";

export default function PrivacyPage() {
  return (
    <section className="font-body mx-auto flex min-h-[calc(100svh-3.5rem)] max-w-[70ch] flex-col gap-6 px-6 pt-12 py-4">
      <hgroup className="flex flex-col gap-1">
        <h1 className="font-sans text-4xl font-bold tracking-tighter">
          Privacy for course applications
        </h1>
        <p className="text-muted-foreground text-sm">
          Last Updated: {formatDate(new Date(2026, 11, 6), "do MMM, yy")}
        </p>
      </hgroup>

      <article className="prose prose-sm text-pretty md:prose-base">
        <Privacy />
      </article>
    </section>
  );
}
