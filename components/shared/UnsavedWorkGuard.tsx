"use client";

import { useEffect } from "react";
import { useBriefStore } from "@/store/brief-store";

/**
 * Prompts before browser reload or tab close when in-memory edits or checklist
 * progress would be discarded.
 */
export function UnsavedWorkGuard() {
  const hasUnsavedWork = useBriefStore((state) => {
    if (state.isPreviewFixture) return false;
    const hasCheckedDeliverables = Object.values(state.checklistProgress).some(
      Boolean
    );
    return (
      state.hasManualEdits ||
      state.isClientMessageEdited ||
      hasCheckedDeliverables
    );
  });

  useEffect(() => {
    if (!hasUnsavedWork) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedWork]);

  return null;
}
