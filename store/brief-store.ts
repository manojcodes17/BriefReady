import { create } from "zustand";
import { buildClientClarificationMessage } from "@/lib/classification/questions";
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

export type EditableBriefListKey =
  | "objectives"
  | "confirmedRequirements"
  | "acceptanceCriteria"
  | "itemsToBeConfirmed"
  | "clientResponsibilities"
  | "developerResponsibilities";

export interface BriefStoreState {
  rawRequest: string;
  analysisStatus: AnalysisLifecycleStatus;
  analysisResult: AnalysisResult | null;
  editedBrief: ProjectBrief | null;
  selectedRequirementId: string | null;
  selectedEvidence: EvidenceQuote | null;
  statusFilter: RequirementStatus | "all";
  categoryFilter: string;
  checklistProgress: Record<string, boolean>;
  hasManualEdits: boolean;
  isPreviewFixture: boolean;
  clientMessageDraft: string;
  includedQuestionIds: string[];
  isClientMessageEdited: boolean;
  error: AnalysisError | null;
}

export interface BriefStoreActions {
  setRawRequest: (text: string) => void;
  startAnalysis: () => void;
  setAnalysisSuccess: (result: AnalysisResult) => void;
  loadPreviewFixture: (result: AnalysisResult) => void;
  setAnalysisError: (error: AnalysisError) => void;
  selectRequirement: (requirementId: string | null) => void;
  selectEvidenceQuote: (
    requirementId: string,
    evidence: EvidenceQuote | null
  ) => void;
  setStatusFilter: (filter: RequirementStatus | "all") => void;
  setCategoryFilter: (category: string) => void;
  updateBriefSection: (section: EditableBriefSectionKey, value: string) => void;
  updateBriefListItem: (
    listKey: EditableBriefListKey,
    itemId: string,
    nextText: string,
    nextNote?: string
  ) => void;
  removeBriefListItem: (listKey: EditableBriefListKey, itemId: string) => void;
  addUserProposedAddition: (text: string, note?: string) => void;
  removeUserProposedAddition: (id: string) => void;
  toggleDeliverable: (deliverableId: string) => void;
  updateClientMessage: (message: string) => void;
  toggleQuestionInMessage: (questionId: string) => void;
  rebuildClientMessageFromSelected: () => void;
  resetClientMessage: () => void;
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
  categoryFilter: "all",
  checklistProgress: {},
  hasManualEdits: false,
  isPreviewFixture: false,
  clientMessageDraft: "",
  includedQuestionIds: [],
  isClientMessageEdited: false,
  error: null,
};

function cloneBrief(brief: ProjectBrief): ProjectBrief {
  return structuredClone(brief);
}

/**
 * Ensures manually edited or removed items from `confirmedRequirements` never stay
 * under verified `confirmedScope` with `client_stated` attribution.
 */
function syncScopeLockWithConfirmedRequirements(
  updated: ProjectBrief,
  originalBrief?: ProjectBrief
): void {
  const baselineConfirmedScope =
    originalBrief?.scopeOfWork.confirmedScope ?? updated.scopeOfWork.confirmedScope;
  const baselinePendingApproval = (
    originalBrief?.scopeOfWork.pendingClientApproval ??
    updated.scopeOfWork.pendingClientApproval
  ).filter((item) => !item.id.startsWith("edited-scope-"));

  const activeByReqId = new Map<string, BriefListItem>();
  for (const item of updated.confirmedRequirements) {
    for (const reqId of item.linkedRequirementIds) {
      activeByReqId.set(reqId, item);
    }
  }

  const nextConfirmedScope: BriefListItem[] = [];
  const editedPendingItems: BriefListItem[] = [];
  const seenEditedItemIds = new Set<string>();

  for (const scopeItem of baselineConfirmedScope) {
    if (scopeItem.linkedRequirementIds.length === 0) {
      nextConfirmedScope.push(scopeItem);
      continue;
    }

    const linkedEntries = scopeItem.linkedRequirementIds
      .map((reqId) => activeByReqId.get(reqId))
      .filter((entry): entry is BriefListItem => entry !== undefined);

    if (linkedEntries.length === 0) {
      continue;
    }

    const editedMatch = linkedEntries.find(
      (entry) => entry.isEdited || entry.sourceType === "user_edited"
    );

    if (!editedMatch) {
      nextConfirmedScope.push(scopeItem);
    } else if (!seenEditedItemIds.has(editedMatch.id)) {
      seenEditedItemIds.add(editedMatch.id);
      editedPendingItems.push({
        id: `edited-scope-${editedMatch.id}`,
        text: editedMatch.text,
        originalGeneratedText: editedMatch.originalGeneratedText,
        sourceType: "user_edited",
        isEdited: true,
        linkedRequirementIds: [...editedMatch.linkedRequirementIds],
        note: editedMatch.note
          ? `${editedMatch.note} — Modified in brief; requires client confirmation before locking scope.`
          : "Modified in brief — requires client confirmation before locking scope.",
      });
    }
  }

  updated.scopeOfWork.confirmedScope = nextConfirmedScope;
  updated.scopeOfWork.pendingClientApproval = [
    ...baselinePendingApproval,
    ...editedPendingItems,
  ];
}

function getBriefListRef(
  brief: ProjectBrief,
  listKey: EditableBriefListKey
): {
  items: BriefListItem[];
  setItems: (next: BriefListItem[]) => void;
} {
  switch (listKey) {
    case "objectives":
      return {
        items: brief.objectives,
        setItems: (next) => {
          brief.objectives = next;
        },
      };
    case "confirmedRequirements":
      return {
        items: brief.confirmedRequirements,
        setItems: (next) => {
          brief.confirmedRequirements = next;
        },
      };
    case "acceptanceCriteria":
      return {
        items: brief.acceptanceCriteria,
        setItems: (next) => {
          brief.acceptanceCriteria = next;
        },
      };
    case "itemsToBeConfirmed":
      return {
        items: brief.itemsToBeConfirmed,
        setItems: (next) => {
          brief.itemsToBeConfirmed = next;
        },
      };
    case "clientResponsibilities":
      return {
        items: brief.responsibilities.client,
        setItems: (next) => {
          brief.responsibilities.client = next;
        },
      };
    case "developerResponsibilities":
      return {
        items: brief.responsibilities.developer,
        setItems: (next) => {
          brief.responsibilities.developer = next;
        },
      };
  }
}

/**
 * In-memory Zustand store for the active BriefReady session.
 * Intentionally does NOT persist confidential client requests to localStorage,
 * sessionStorage, or any external store by default.
 */
export const useBriefStore = create<BriefStore>((set, get) => ({
  ...initialState,

  setRawRequest: (text) => {
    set((state) => ({
      rawRequest: text,
      error: state.error?.code === "EMPTY_INPUT" || state.error?.code === "INVALID_INPUT" || state.error?.code === "INPUT_TOO_LONG" ? null : state.error,
      analysisStatus: state.analysisStatus === "error" && (state.error?.code === "EMPTY_INPUT" || state.error?.code === "INVALID_INPUT" || state.error?.code === "INPUT_TOO_LONG") ? "idle" : state.analysisStatus,
    }));
  },

  startAnalysis: () => {
    set({
      analysisStatus: "analyzing",
      analysisResult: null,
      editedBrief: null,
      checklistProgress: {},
      hasManualEdits: false,
      clientMessageDraft: "",
      includedQuestionIds: [],
      isClientMessageEdited: false,
      error: null,
      isPreviewFixture: false,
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
      categoryFilter: "all",
      checklistProgress,
      hasManualEdits: false,
      clientMessageDraft: result.clientMessage,
      includedQuestionIds: result.questions.map((q) => q.id),
      isClientMessageEdited: false,
      isPreviewFixture: false,
      error: null,
    });
  },

  loadPreviewFixture: (result) => {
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
      categoryFilter: "all",
      checklistProgress,
      hasManualEdits: false,
      clientMessageDraft: result.clientMessage,
      includedQuestionIds: result.questions.map((q) => q.id),
      isClientMessageEdited: false,
      isPreviewFixture: true,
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

  selectEvidenceQuote: (requirementId, evidence) => {
    set({
      selectedRequirementId: requirementId,
      selectedEvidence: evidence,
    });
  },

  setStatusFilter: (filter) => {
    set({ statusFilter: filter });
  },

  setCategoryFilter: (category) => {
    set({ categoryFilter: category });
  },

  updateBriefSection: (section, value) => {
    const current = get().editedBrief;
    const originalSectionSource =
      get().analysisResult?.brief[section].sourceType ?? "ai_suggested";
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
        : originalSectionSource,
    };

    set({
      editedBrief: updated,
      hasManualEdits: true,
    });
  },

  updateBriefListItem: (listKey, itemId, nextText, nextNote) => {
    const current = get().editedBrief;
    const originalBrief = get().analysisResult?.brief;
    if (!current) return;

    const trimmedText = nextText.trim();
    if (!trimmedText) return;

    const updated = cloneBrief(current);
    const targetList = getBriefListRef(updated, listKey);
    const originalItems = originalBrief
      ? getBriefListRef(originalBrief, listKey).items
      : [];

    const nextItems = targetList.items.map((item) => {
      if (item.id !== itemId) return item;
      const originalSource =
        originalItems.find((orig) => orig.id === itemId)?.sourceType ??
        item.sourceType;
      const textChanged = trimmedText !== item.originalGeneratedText;
      const cleanedNote = nextNote !== undefined ? nextNote.trim() : item.note;

      return {
        ...item,
        text: trimmedText,
        isEdited: textChanged,
        sourceType: textChanged ? ("user_edited" as const) : originalSource,
        ...(cleanedNote ? { note: cleanedNote } : { note: undefined }),
      };
    });

    targetList.setItems(
      nextItems.map((entry) => {
        if (entry.note !== undefined) return entry;
        const copy = { ...entry };
        delete copy.note;
        return copy;
      })
    );

    if (listKey === "confirmedRequirements") {
      syncScopeLockWithConfirmedRequirements(updated, originalBrief);
    }

    set({
      editedBrief: updated,
      hasManualEdits: true,
    });
  },

  removeBriefListItem: (listKey, itemId) => {
    const current = get().editedBrief;
    const originalBrief = get().analysisResult?.brief;
    if (!current) return;

    const updated = cloneBrief(current);
    const targetList = getBriefListRef(updated, listKey);
    targetList.setItems(targetList.items.filter((item) => item.id !== itemId));

    if (listKey === "confirmedRequirements") {
      syncScopeLockWithConfirmedRequirements(updated, originalBrief);
    }

    set({
      editedBrief: updated,
      hasManualEdits: true,
    });
  },

  addUserProposedAddition: (text, note) => {
    const current = get().editedBrief;
    const trimmed = text.trim();
    if (!current || !trimmed) return;

    const normalized = trimmed.toLowerCase();
    const alreadyExists = current.scopeOfWork.userProposedAdditions.some(
      (item) => item.text.trim().toLowerCase() === normalized
    );
    if (alreadyExists) return;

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

  removeUserProposedAddition: (id) => {
    const current = get().editedBrief;
    if (!current) return;

    const updated = cloneBrief(current);
    updated.scopeOfWork.userProposedAdditions =
      updated.scopeOfWork.userProposedAdditions.filter(
        (item) => item.id !== id
      );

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

  updateClientMessage: (message) => {
    const originalMessage = get().analysisResult?.clientMessage ?? "";
    set({
      clientMessageDraft: message,
      isClientMessageEdited: message !== originalMessage,
    });
  },

  toggleQuestionInMessage: (questionId) => {
    const analysis = get().analysisResult;
    if (!analysis) return;

    const currentIds = new Set(get().includedQuestionIds);
    if (currentIds.has(questionId)) {
      currentIds.delete(questionId);
    } else {
      currentIds.add(questionId);
    }

    const orderedSelected = analysis.questions.filter((q) =>
      currentIds.has(q.id)
    );
    const nextIds = orderedSelected.map((q) => q.id);

    if (!get().isClientMessageEdited) {
      const rebuilt = buildClientClarificationMessage(
        analysis.projectType,
        orderedSelected
      );
      set({
        includedQuestionIds: nextIds,
        clientMessageDraft: rebuilt,
      });
      return;
    }

    set({ includedQuestionIds: nextIds });
  },

  rebuildClientMessageFromSelected: () => {
    const analysis = get().analysisResult;
    if (!analysis) return;

    const selectedSet = new Set(get().includedQuestionIds);
    const selectedQuestions = analysis.questions.filter((q) =>
      selectedSet.has(q.id)
    );
    const rebuilt = buildClientClarificationMessage(
      analysis.projectType,
      selectedQuestions
    );
    set({
      clientMessageDraft: rebuilt,
      isClientMessageEdited: rebuilt !== analysis.clientMessage,
    });
  },

  resetClientMessage: () => {
    const analysis = get().analysisResult;
    if (!analysis) return;

    set({
      includedQuestionIds: analysis.questions.map((q) => q.id),
      clientMessageDraft: analysis.clientMessage,
      isClientMessageEdited: false,
    });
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
