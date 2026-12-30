import { MovieEditor } from "./timeline-movie";
import { Transcript } from "./timeline-transcript";
import { Colour } from "./timeline-colour";
import { Review } from "./timeline-review";
import "./timeline.css";

export default function Timeline({ slug }: { slug: string }) {
  switch (slug) {
    case "colour-grading":
      return <Colour />;
    case "review":
      return <Review />;
    case "transcript-editor":
      return <Transcript />;
    default:
      return <MovieEditor short={slug === "short-form"} />;
  }
}
