import { create } from "zustand";
import { buildClientClarificationMessage } from "@/lib/classification/questions";
import {
  allocateNextRequirementCode,
  allocateRequirementCodes,
} from "@/lib/traceability/identifiers";
import type {
  AnalysisError,
  AnalysisResult,
  BriefListItem,
  EvidenceQuote,
  ProjectBrief,
  RequirementStatus,
} from "@/types/brief";
import type { RequirementChangeEntry } from "@/types/traceability";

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
  requirementCodeMap: Record<string, string>;
  nextRequirementNumber: number;
  requirementChangeHistory: RequirementChangeEntry[];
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
  requirementCodeMap: {},
  nextRequirementNumber: 1,
  requirementChangeHistory: [],
  error: null,
};

function getQuotesForRequirementIds(
  analysis: AnalysisResult | null,
  reqIds: readonly string[]
): string[] {
  if (!analysis || reqIds.length === 0) return [];
  const quotes: string[] = [];
  for (const req of analysis.requirements) {
    if (reqIds.includes(req.id) && req.status !== "missing") {
      for (const ev of req.evidence) {
        quotes.push(ev.quote);
      }
    }
  }
  return quotes;
}

function recordListChangeEntries(
  existing: readonly RequirementChangeEntry[],
  params: {
    analysis: AnalysisResult | null;
    codeMap: Readonly<Record<string, string>>;
    listKey: string;
    itemId: string;
    linkedReqIds: readonly string[];
    originalValue: string;
    modifiedValue: string;
    modificationType: RequirementChangeEntry["modificationType"];
    pendingApproval: boolean;
  }
): RequirementChangeEntry[] {
  const reqIds = params.linkedReqIds.length > 0 ? params.linkedReqIds : [params.itemId];
  const timestamp = new Date().toISOString();
  const nextEntries = reqIds.map((reqId, idx) => ({
    id: `chg-${Date.now()}-${existing.length + idx + 1}`,
    requirementId: reqId,
    requirementCode: params.codeMap[reqId] ?? reqId,
    section: params.listKey,
    originalValue: params.originalValue,
    modifiedValue: params.modifiedValue,
    modificationType: params.modificationType,
    pendingApproval: params.pendingApproval,
    preservedEvidenceQuotes: getQuotesForRequirementIds(params.analysis, [reqId]),
    changedAt: timestamp,
  }));
  return [...existing, ...nextEntries];
}

function upsertSectionChangeEntries(
  existing: readonly RequirementChangeEntry[],
  params: {
    analysis: AnalysisResult | null;
    codeMap: Readonly<Record<string, string>>;
    section: string;
    linkedReqIds: readonly string[];
    originalValue: string;
    modifiedValue: string;
    modificationType: RequirementChangeEntry["modificationType"];
    pendingApproval: boolean;
  }
): RequirementChangeEntry[] {
  const targetId = params.linkedReqIds[0] ?? `section:${params.section}`;
  const reqCode = params.codeMap[targetId] ?? `SEC:${params.section}`;
  const sectionKey = `section:${params.section}`;
  const quotes = getQuotesForRequirementIds(params.analysis, params.linkedReqIds);
  const timestamp = new Date().toISOString();

  const last = existing[existing.length - 1];
  if (
    last &&
    last.section === sectionKey &&
    last.requirementId === targetId &&
    last.modificationType === params.modificationType
  ) {
    const updatedLast: RequirementChangeEntry = {
      ...last,
      modifiedValue: params.modifiedValue,
      pendingApproval: params.pendingApproval,
      changedAt: timestamp,
    };
    return [...existing.slice(0, -1), updatedLast];
  }

  return [
    ...existing,
    {
      id: `chg-${Date.now()}-${existing.length + 1}`,
      requirementId: targetId,
      requirementCode: reqCode,
      section: sectionKey,
      originalValue: params.originalValue,
      modifiedValue: params.modifiedValue,
      modificationType: params.modificationType,
      pendingApproval: params.pendingApproval,
      preservedEvidenceQuotes: quotes,
      changedAt: timestamp,
    },
  ];
}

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
      requirementCodeMap: {},
      nextRequirementNumber: 1,
      requirementChangeHistory: [],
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
    const { codeMap, nextNumber } = allocateRequirementCodes(
      result.requirements,
      result.brief
    );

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
      requirementCodeMap: codeMap,
      nextRequirementNumber: nextNumber,
      requirementChangeHistory: [],
      error: null,
    });
  },

  loadPreviewFixture: (result) => {
    const checklistProgress: Record<string, boolean> = {};
    for (const deliverable of result.deliverables) {
      checklistProgress[deliverable.id] = deliverable.completed;
    }
    const { codeMap, nextNumber } = allocateRequirementCodes(
      result.requirements,
      result.brief
    );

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
      requirementCodeMap: codeMap,
      nextRequirementNumber: nextNumber,
      requirementChangeHistory: [],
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
    const analysis = get().analysisResult;
    const originalSectionSource =
      analysis?.brief[section].sourceType ?? "ai_suggested";
    if (!current) return;

    const updated = cloneBrief(current);
    const target = updated[section];
    const baselineSectionValue =
      target.originalGeneratedValue ??
      analysis?.brief[section].originalGeneratedValue ??
      analysis?.brief[section].value ??
      target.value;
    const hasChangedFromGenerated = value !== baselineSectionValue;

    // Manually edited content must not inherit verified client_stated attribution
    // when its meaning or text has changed from the generated draft.
    updated[section] = {
      ...target,
      value,
      originalGeneratedValue: baselineSectionValue,
      isEdited: hasChangedFromGenerated,
      sourceType: hasChangedFromGenerated
        ? "user_edited"
        : originalSectionSource,
    };

    const nextHistory = upsertSectionChangeEntries(get().requirementChangeHistory, {
      analysis,
      codeMap: get().requirementCodeMap,
      section,
      linkedReqIds: target.linkedRequirementIds ?? [],
      originalValue: baselineSectionValue,
      modifiedValue: value,
      modificationType: hasChangedFromGenerated ? "edited" : "restored",
      pendingApproval: hasChangedFromGenerated,
    });

    set({
      editedBrief: updated,
      hasManualEdits: true,
      requirementChangeHistory: nextHistory,
    });
  },

  updateBriefListItem: (listKey, itemId, nextText, nextNote) => {
    const current = get().editedBrief;
    const analysis = get().analysisResult;
    const originalBrief = analysis?.brief;
    if (!current) return;

    const trimmedText = nextText.trim();
    if (!trimmedText) return;

    const updated = cloneBrief(current);
    const targetList = getBriefListRef(updated, listKey);
    const existingItem = targetList.items.find((i) => i.id === itemId);
    const originalItems = originalBrief
      ? getBriefListRef(originalBrief, listKey).items
      : [];

    const nextItems = targetList.items.map((item) => {
      if (item.id !== itemId) return item;
      const origMatch = originalItems.find((orig) => orig.id === itemId);
      const originalSource = origMatch?.sourceType ?? item.sourceType;
      const baselineText =
        item.originalGeneratedText ??
        origMatch?.originalGeneratedText ??
        origMatch?.text ??
        item.text;
      const textChanged = trimmedText !== baselineText;
      const cleanedNote = nextNote !== undefined ? nextNote.trim() : item.note;

      return {
        ...item,
        text: trimmedText,
        originalGeneratedText: baselineText,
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

    let nextHistory = get().requirementChangeHistory;
    if (existingItem && trimmedText !== existingItem.text) {
      const origMatch = originalItems.find((orig) => orig.id === itemId);
      const existingBaseline =
        existingItem.originalGeneratedText ??
        origMatch?.originalGeneratedText ??
        origMatch?.text ??
        existingItem.text;
      const textChanged = trimmedText !== existingBaseline;
      nextHistory = recordListChangeEntries(nextHistory, {
        analysis,
        codeMap: get().requirementCodeMap,
        listKey,
        itemId,
        linkedReqIds: existingItem.linkedRequirementIds,
        originalValue: existingBaseline,
        modifiedValue: trimmedText,
        modificationType: textChanged ? "edited" : "restored",
        pendingApproval: textChanged,
      });
    }

    set({
      editedBrief: updated,
      hasManualEdits: true,
      requirementChangeHistory: nextHistory,
    });
  },

  removeBriefListItem: (listKey, itemId) => {
    const current = get().editedBrief;
    const analysis = get().analysisResult;
    const originalBrief = analysis?.brief;
    if (!current) return;

    const updated = cloneBrief(current);
    const targetList = getBriefListRef(updated, listKey);
    const removedItem = targetList.items.find((i) => i.id === itemId);
    targetList.setItems(targetList.items.filter((item) => item.id !== itemId));

    if (listKey === "confirmedRequirements") {
      syncScopeLockWithConfirmedRequirements(updated, originalBrief);
    }

    const nextHistory = removedItem
      ? recordListChangeEntries(get().requirementChangeHistory, {
          analysis,
          codeMap: get().requirementCodeMap,
          listKey,
          itemId,
          linkedReqIds: removedItem.linkedRequirementIds,
          originalValue:
            removedItem.originalGeneratedText ?? removedItem.text,
          modifiedValue: "(Removed from draft brief)",
          modificationType: "removed",
          pendingApproval: true,
        })
      : get().requirementChangeHistory;

    set({
      editedBrief: updated,
      hasManualEdits: true,
      requirementChangeHistory: nextHistory,
    });
  },

  addUserProposedAddition: (text, note) => {
    const current = get().editedBrief;
    const analysis = get().analysisResult;
    const trimmed = text.trim();
    if (!current || !trimmed) return;

    const normalized = trimmed.toLowerCase();
    const alreadyExists = current.scopeOfWork.userProposedAdditions.some(
      (item) => item.text.trim().toLowerCase() === normalized
    );
    if (alreadyExists) return;

    const nextSeq = Math.max(1, get().nextRequirementNumber);
    const additionId = `user-addition-${nextSeq}`;
    const { codeMap, nextNumber } = allocateNextRequirementCode(
      additionId,
      get().requirementCodeMap,
      nextSeq
    );

    const updated = cloneBrief(current);
    const addition: BriefListItem = {
      id: additionId,
      text: trimmed,
      originalGeneratedText: trimmed,
      sourceType: "user_added",
      isEdited: false,
      linkedRequirementIds: [],
      ...(note?.trim() ? { note: note.trim() } : {}),
    };

    // User additions remain separate from client-confirmed scope.
    updated.scopeOfWork.userProposedAdditions.push(addition);

    const nextHistory = recordListChangeEntries(get().requirementChangeHistory, {
      analysis,
      codeMap,
      listKey: "userProposedAdditions",
      itemId: additionId,
      linkedReqIds: [additionId],
      originalValue: "(Not in original client request)",
      modifiedValue: note?.trim() ? `${trimmed} — ${note.trim()}` : trimmed,
      modificationType: "added",
      pendingApproval: true,
    });

    set({
      editedBrief: updated,
      hasManualEdits: true,
      requirementCodeMap: codeMap,
      nextRequirementNumber: nextNumber,
      requirementChangeHistory: nextHistory,
    });
  },

  removeUserProposedAddition: (id) => {
    const current = get().editedBrief;
    const analysis = get().analysisResult;
    if (!current) return;

    const updated = cloneBrief(current);
    const removed = updated.scopeOfWork.userProposedAdditions.find(
      (item) => item.id === id
    );
    updated.scopeOfWork.userProposedAdditions =
      updated.scopeOfWork.userProposedAdditions.filter(
        (item) => item.id !== id
      );

    // Monotonic nextRequirementNumber is intentionally preserved so removed REQ-### IDs are never reused within the session.
    const nextHistory = removed
      ? recordListChangeEntries(get().requirementChangeHistory, {
          analysis,
          codeMap: get().requirementCodeMap,
          listKey: "userProposedAdditions",
          itemId: id,
          linkedReqIds: [id],
          originalValue: removed.text,
          modifiedValue: "(Removed user-proposed addition)",
          modificationType: "removed",
          pendingApproval: true,
        })
      : get().requirementChangeHistory;

    set({
      editedBrief: updated,
      hasManualEdits: true,
      requirementChangeHistory: nextHistory,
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

    // Preserve monotonic session code counters while restoring original brief content and clearing active draft change history.
    const { codeMap, nextNumber } = allocateRequirementCodes(
      original.requirements,
      original.brief,
      get().requirementCodeMap,
      get().nextRequirementNumber
    );

    set({
      editedBrief: cloneBrief(original.brief),
      checklistProgress,
      hasManualEdits: false,
      requirementCodeMap: codeMap,
      nextRequirementNumber: nextNumber,
      requirementChangeHistory: [],
    });
  },

  clearWorkspace: () => {
    set({ ...initialState });
  },
}));
