import type {
  AmbiguityFlag,
  ClarificationQuestion,
  ContradictionFlag,
  ImpactArea,
  QuestionPriority,
  RawAiClarificationQuestionCandidate,
  Requirement,
  RequirementCategory,
} from "@/types/brief";

const PRIORITY_RANK: Record<QuestionPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "is",
  "are",
  "will",
  "what",
  "which",
  "who",
  "how",
  "for",
  "to",
  "and",
  "or",
  "of",
  "in",
  "you",
  "your",
  "project",
  "should",
  "do",
  "does",
  "be",
  "any",
  "can",
  "please",
]);

function normalizeTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
  );
}

function inferQuestionTopicBucket(questionText: string): string | null {
  const lower = questionText.toLowerCase();
  if (/\b(budget|cost|price|pricing|fee|ceiling|afford)\b/.test(lower)) return "budget";
  if (
    /\b(launch\s+date|delivery\s+date|deadline|target\s+date|milestone\s+delivery|timeline|mean\s+by\s+['"]?asap)\b/.test(
      lower
    ) &&
    !/conflict|contradict/.test(lower)
  ) {
    return "deadline";
  }
  if (/\b(app\s+store|play\s+store|apple\s+developer|google\s+play\s+console)\b/.test(lower)) {
    return "app_store";
  }
  if (/\b(hosting|domain|cloud\s+provider|infrastructure)\b/.test(lower)) return "hosting";
  if (/\b(payment|payments|gateway|checkout|stripe|razorpay|upi)\b/.test(lower)) {
    return "payments";
  }
  if (/\b(copy|photography|images|product\s+data|media|content\s+creation)\b/.test(lower)) {
    return "content";
  }
  if (/\b(acceptance|sign-?off|definition\s+of\s+done)\b/.test(lower)) return "acceptance";
  if (/\b(revisions?|feedback\s+rounds?)\b/.test(lower)) return "revisions";
  if (/\b(pages?\s+and\s+screens|specific\s+pages|besides\s+the)\b/.test(lower)) {
    return "pages_screens";
  }
  return null;
}

function isDuplicateQuestion(
  existing: readonly RawAiClarificationQuestionCandidate[],
  candidateQuestion: string
): boolean {
  const candidateBucket = inferQuestionTopicBucket(candidateQuestion);
  return existing.some((item) => {
    if (candidateBucket && inferQuestionTopicBucket(item.question) === candidateBucket) {
      return true;
    }
    return isSimilarQuestion(item.question, candidateQuestion);
  });
}

function isSimilarQuestion(a: string, b: string): boolean {
  const ta = normalizeTokens(a);
  const tb = normalizeTokens(b);
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  for (const w of ta) {
    if (tb.has(w)) shared += 1;
  }
  const minLen = Math.min(ta.size, tb.size);
  return shared / minLen >= 0.65;
}

function defaultPriorityForCategory(category: RequirementCategory): {
  priority: QuestionPriority;
  impactArea: ImpactArea;
} {
  switch (category) {
    case "objective":
    case "project_type":
    case "deadline":
    case "functional":
    case "pages_screens":
      return { priority: "high", impactArea: "scope" };
    case "budget":
      return { priority: "high", impactArea: "cost" };
    case "hosting_deployment":
    case "content_ownership":
    case "client_responsibility":
      return { priority: "medium", impactArea: "client_responsibility" };
    case "technical":
    case "non_functional":
      return { priority: "medium", impactArea: "feasibility" };
    case "design":
    case "revisions":
    case "acceptance_criteria":
    case "deliverable":
    case "developer_responsibility":
      return { priority: "low", impactArea: "scope" };
  }
}

function questionForMissingRequirement(req: Requirement): RawAiClarificationQuestionCandidate | null {
  if (req.status !== "missing") return null;

  const defaults = defaultPriorityForCategory(req.category);
  const lowerTitle = req.title.toLowerCase();

  let question = `Could you clarify ${req.title.toLowerCase()}?`;
  if (lowerTitle.includes("budget")) {
    question = "What budget range or commercial ceiling is allocated for this project?";
  } else if (lowerTitle.includes("deadline") || req.category === "deadline") {
    question = "What is your target launch or milestone delivery date?";
  } else if (req.category === "hosting_deployment") {
    question =
      "Who will own and pay for the domain, hosting provider, and administrative accounts?";
  } else if (req.category === "content_ownership") {
    question =
      "Who will supply the final page text, images, and product or project data prior to kickoff?";
  } else if (req.category === "acceptance_criteria") {
    question =
      "What specific acceptance criteria or sign-off checks will confirm project completion?";
  } else if (req.category === "revisions") {
    question =
      "How many design and feedback revision rounds should be included within the scoped budget?";
  } else if (lowerTitle.includes("payment")) {
    question =
      "Are online card/UPI payments required in this release, or will orders be handled offline/by inquiry?";
  } else if (lowerTitle.includes("platform")) {
    question = "Which target platforms (iOS, Android, or cross-platform) are required at launch?";
  }

  return {
    priority: defaults.priority,
    impactArea: defaults.impactArea,
    category: req.category,
    question,
    rationale: req.clarificationReason,
  };
}

function findRelatedRequirementIds(
  category: RequirementCategory,
  questionText: string,
  requirements: readonly Requirement[]
): string[] {
  const qTokens = normalizeTokens(questionText);
  const matched: string[] = [];

  for (const req of requirements) {
    if (req.category === category) {
      matched.push(req.id);
      continue;
    }

    const rTokens = normalizeTokens(`${req.title} ${req.description}`);
    for (const token of qTokens) {
      if (rTokens.has(token)) {
        matched.push(req.id);
        break;
      }
    }
  }

  return matched.slice(0, 4);
}

/**
 * Generates up to 7 prioritized, non-redundant client clarification questions grounded
 * in verified contradictions, ambiguities, context missing decisions, and AI candidates.
 */
export function buildPrioritizedClarificationQuestions(
  aiCandidates: readonly RawAiClarificationQuestionCandidate[],
  requirements: readonly Requirement[],
  ambiguities: readonly AmbiguityFlag[],
  contradictions: readonly ContradictionFlag[],
  projectType: string
): { questions: ClarificationQuestion[]; clientMessage: string } {
  const pool: RawAiClarificationQuestionCandidate[] = [];

  for (const conflict of contradictions) {
    pool.push({
      priority: "high",
      impactArea: "timeline",
      category: "deadline",
      question: `Regarding "${conflict.summary}": which constraint applies as the final agreed commitment?`,
      rationale: conflict.explanation,
    });
  }

  pool.push(...aiCandidates);

  for (const req of requirements) {
    const generated = questionForMissingRequirement(req);
    if (generated) {
      pool.push(generated);
    }
  }

  for (const amb of ambiguities) {
    pool.push({
      priority: amb.term.toUpperCase() === "ASAP" ? "high" : "low",
      impactArea: amb.term.toUpperCase() === "ASAP" ? "timeline" : "scope",
      category: amb.term.toUpperCase() === "ASAP" ? "deadline" : "design",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    });
  }

  const paymentsExcluded = requirements.some(
    (req) =>
      req.title.startsWith("Explicit exclusion:") &&
      `${req.title} ${req.description}`.toLowerCase().includes("payment")
  );

  const unique: RawAiClarificationQuestionCandidate[] = [];
  const sortedPool = [...pool].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
  );

  for (const candidate of sortedPool) {
    const cleaned = candidate.question.trim();
    if (!cleaned) continue;
    if (
      paymentsExcluded &&
      /which\s+payment\s+gateway|integrate.*payment/i.test(cleaned)
    ) {
      continue;
    }
    if (!isDuplicateQuestion(unique, cleaned)) {
      unique.push({ ...candidate, question: cleaned });
    }
  }

  const questions: ClarificationQuestion[] = unique.slice(0, 7).map((item, idx) => ({
    id: `q-${idx + 1}`,
    priority: item.priority,
    impactArea: item.impactArea,
    category: item.category,
    question: item.question,
    rationale: item.rationale.trim(),
    relatedRequirementIds: findRelatedRequirementIds(
      item.category,
      item.question,
      requirements
    ),
  }));

  const clientMessage =
    questions.length === 0
      ? "Thank you for sharing your project details. We are reviewing the extracted requirements and will follow up once verification is complete."
      : [
          `Hi team, thank you for sharing the details for your ${projectType.toLowerCase()}.`,
          "",
          "Before finalizing scope, timeline, and deliverables, could you please clarify a few key points:",
          "",
          ...questions.map((q, index) => `${index + 1}. ${q.question}`),
          "",
          "Once confirmed, we will finalize the project brief and lock confirmed deliverables.",
        ].join("\n");

  return { questions, clientMessage };
}
