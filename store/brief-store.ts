import { create } from "zustand";
import type {
  AnalysisError,
  AnalysisResult,
  BriefListItem,
  EvidenceQuote,
  ProjectBrief,
  RequirementStatus,
} from "@/types/brief";

export type AnalysisLifecycleStatus =
  | "idle"
  | "analyzing"
  | "succeeded"
  | "error";

export type EditableBriefSectionKey =
  | "overview"
  | "timeline"
  | "budget"
  | "technologyAndPlatform"
  | "hostingAndDeployment"
  | "revisionExpectations";

export interface BriefStoreState {
  rawRequest: string;
  analysisStatus: AnalysisLifecycleStatus;
  analysisResult: AnalysisResult | null;
  editedBrief: ProjectBrief | null;
  selectedRequirementId: string | null;
  selectedEvidence: EvidenceQuote | null;
  statusFilter: RequirementStatus | "all";
  checklistProgress: Record<string, boolean>;
  hasManualEdits: boolean;
  error: AnalysisError | null;
}

export interface BriefStoreActions {
  setRawRequest: (text: string) => void;
  startAnalysis: () => void;
  setAnalysisSuccess: (result: AnalysisResult) => void;
  setAnalysisError: (error: AnalysisError) => void;
  selectRequirement: (requirementId: string | null) => void;
  setStatusFilter: (filter: RequirementStatus | "all") => void;
  updateBriefSection: (section: EditableBriefSectionKey, value: string) => void;
  addUserProposedAddition: (text: string, note?: string) => void;
  toggleDeliverable: (deliverableId: string) => void;
  resetBriefToGenerated: () => void;
  clearWorkspace: () => void;
}

export type BriefStore = BriefStoreState & BriefStoreActions;

const initialState: BriefStoreState = {
  rawRequest: "",
  analysisStatus: "idle",
  analysisResult: null,
  editedBrief: null,
  selectedRequirementId: null,
  selectedEvidence: null,
  statusFilter: "all",
  checklistProgress: {},
  hasManualEdits: false,
  error: null,
};

function cloneBrief(brief: ProjectBrief): ProjectBrief {
  return structuredClone(brief);
}

/**
 * In-memory Zustand store for the active BriefReady session.
 * Intentionally does NOT persist confidential client requests to localStorage,
 * sessionStorage, or any external store by default.
 */
export const useBriefStore = create<BriefStore>((set, get) => ({
  ...initialState,

  setRawRequest: (text) => {
    set({ rawRequest: text });
  },

  startAnalysis: () => {
    set({
      analysisStatus: "analyzing",
      error: null,
      selectedRequirementId: null,
      selectedEvidence: null,
    });
  },

  setAnalysisSuccess: (result) => {
    const checklistProgress: Record<string, boolean> = {};
    for (const deliverable of result.deliverables) {
      checklistProgress[deliverable.id] = deliverable.completed;
    }

    set({
      rawRequest: result.request.rawText,
      analysisStatus: "succeeded",
      analysisResult: result,
      editedBrief: cloneBrief(result.brief),
      selectedRequirementId: result.requirements[0]?.id ?? null,
      selectedEvidence:
        result.requirements[0] && result.requirements[0].status !== "missing"
          ? result.requirements[0].evidence[0]
          : null,
      statusFilter: "all",
      checklistProgress,
      hasManualEdits: false,
      error: null,
    });
  },

  setAnalysisError: (error) => {
    set({
      analysisStatus: "error",
      error,
    });
  },

  selectRequirement: (requirementId) => {
    const result = get().analysisResult;
    if (!requirementId || !result) {
      set({ selectedRequirementId: null, selectedEvidence: null });
      return;
    }

    const match = result.requirements.find((req) => req.id === requirementId);
    if (!match) {
      set({ selectedRequirementId: null, selectedEvidence: null });
      return;
    }

    set({
      selectedRequirementId: match.id,
      selectedEvidence:
        match.status === "missing" ? null : match.evidence[0],
    });
  },

  setStatusFilter: (filter) => {
    set({ statusFilter: filter });
  },

  updateBriefSection: (section, value) => {
    const current = get().editedBrief;
    if (!current) return;

    const updated = cloneBrief(current);
    const target = updated[section];
    const hasChangedFromGenerated = value !== target.originalGeneratedValue;

    // Manually edited content must not inherit verified client_stated attribution
    // when its meaning or text has changed from the generated draft.
    updated[section] = {
      ...target,
      value,
      isEdited: hasChangedFromGenerated,
      sourceType: hasChangedFromGenerated
        ? "user_edited"
        : target.sourceType === "user_edited"
          ? "client_stated"
          : target.sourceType,
    };

    set({
      editedBrief: updated,
      hasManualEdits: true,
    });
  },

  addUserProposedAddition: (text, note) => {
    const current = get().editedBrief;
    const trimmed = text.trim();
    if (!current || !trimmed) return;

    const updated = cloneBrief(current);
    const addition: BriefListItem = {
      id: `user-addition-${Date.now()}-${updated.scopeOfWork.userProposedAdditions.length + 1}`,
      text: trimmed,
      originalGeneratedText: trimmed,
      sourceType: "user_added",
      isEdited: false,
      linkedRequirementIds: [],
      ...(note?.trim() ? { note: note.trim() } : {}),
    };

    // User additions remain separate from client-confirmed scope.
    updated.scopeOfWork.userProposedAdditions.push(addition);

    set({
      editedBrief: updated,
      hasManualEdits: true,
    });
  },

  toggleDeliverable: (deliverableId) => {
    set((state) => ({
      checklistProgress: {
        ...state.checklistProgress,
        [deliverableId]: !state.checklistProgress[deliverableId],
      },
      hasManualEdits: true,
    }));
  },

  resetBriefToGenerated: () => {
    const original = get().analysisResult;
    if (!original) return;

    const checklistProgress: Record<string, boolean> = {};
    for (const deliverable of original.deliverables) {
      checklistProgress[deliverable.id] = deliverable.completed;
    }

    set({
      editedBrief: cloneBrief(original.brief),
      checklistProgress,
      hasManualEdits: false,
    });
  },

  clearWorkspace: () => {
    set({ ...initialState });
  },
}));
