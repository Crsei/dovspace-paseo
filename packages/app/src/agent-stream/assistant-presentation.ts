import { createContext, type ComponentType } from "react";

// Presentation only: the timeline, receipts and provider history keep the original bytes.
export interface AssistantPresentationProps {
  text: string;
  phase: "streaming" | "complete";
}
export const AssistantPresentation =
  createContext<ComponentType<AssistantPresentationProps> | null>(null);
