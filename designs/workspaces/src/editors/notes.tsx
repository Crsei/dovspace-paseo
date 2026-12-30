import { lazy, Suspense } from "react";
import "./notes.css";

const Notebook = lazy(() => import("./notes-book"));
const Knowledge = lazy(() => import("./notes-knowledge"));
const Linked = lazy(() => import("./notes-linked"));

export default function Notes({ slug }: { slug: string }) {
  return (
    <Suspense fallback={<div className="ws-status">Opening notes…</div>}>
      {slug.startsWith("knowledge-pages") ? (
        <Knowledge start={slug.endsWith("-2") ? "roadmap" : slug.endsWith("-3") ? "guide" : "hq"} />
      ) : slug === "linked-notes" ? (
        <Linked />
      ) : (
        <Notebook compact={slug === "minimal-notebook"} />
      )}
    </Suspense>
  );
}
