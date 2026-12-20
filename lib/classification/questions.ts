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

function inferQuestionTopicBucket(
  questionText: string,
  category?: RequirementCategory
): string | null {
  const lower = questionText.toLowerCase();
  if (/\b(hosting|domain|cloud\s+provider|infrastructure|deployment\s+access)\b/.test(lower)) {
    return "hosting";
  }
  if (
    /\b(copy|copywriting|photography|images|product\s+data|product\s+details|text\s+content|content\s+writing|written\s+content|media|content\s+creation|supply\s+all\s+text)\b/.test(
      lower
    )
  ) {
    return "content";
  }
  if (/\b(app\s+store|play\s+store|apple\s+developer|google\s+play\s+console)\b/.test(lower)) {
    return "app_store";
  }
  if (/\b(payment|payments|gateway|checkout|stripe|razorpay|upi)\b/.test(lower)) {
    return "payments";
  }
  if (/\b(acceptance|sign-?off|definition\s+of\s+done)\b/.test(lower)) return "acceptance";
  if (/\b(revisions?|feedback\s+rounds?)\b/.test(lower)) return "revisions";
  if (
    /\b(design\s+(?:preferences?|direction|style|assets|system|expectations?)|brand(?:ing)?\s+(?:guidelines?|assets|kit|expectations?)|logo|visual\s+(?:design|identity|references?|examples?))\b/.test(
      lower
    )
  ) {
    return "design";
  }
  if (
    /\b(pages?\s+and\s+screens|specific\s+(?:names\s+and\s+purpose\s+of\s+(?:each\s+)?pages?|\w+\s+pages?)|specific\s+pages|named\s+pages|besides\s+the|(?:titles?|names?|contents?|purposes?|list|structure)\b.*\b(?:\w+\s+)?pages?)\b/.test(
      lower
    )
  ) {
    return "pages_screens";
  }
  if (
    /\b(launch\s+date|delivery\s+date|deadline|target\s+date|milestone\s+delivery|timeline|mean\s+by\s+['"]?asap)\b/.test(
      lower
    ) &&
    !/conflict|contradict/.test(lower)
  ) {
    return "deadline";
  }
  if (/\b(budget|cost|price|pricing|fee|ceiling|afford)\b/.test(lower)) return "budget";

  if (category === "pages_screens") return "pages_screens";
  if (category === "hosting_deployment") return "hosting";
  if (category === "content_ownership") return "content";
  if (category === "design") return "design";
  if (category === "acceptance_criteria") return "acceptance";
  if (category === "revisions") return "revisions";
  return null;
}

function isDuplicateQuestion(
  existing: readonly RawAiClarificationQuestionCandidate[],
  candidate: RawAiClarificationQuestionCandidate
): boolean {
  const candidateBucket = inferQuestionTopicBucket(
    candidate.question,
    candidate.category
  );
  return existing.some((item) => {
    const itemBucket = inferQuestionTopicBucket(item.question, item.category);
    if (candidateBucket && itemBucket === candidateBucket) {
      return true;
    }
    return isSimilarQuestion(item.question, candidate.question);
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

const OPTIONAL_OR_FUTURE_QUESTION_PATTERN =
  /\b(?:optional(?:ly)?|nice[- ]to[- ]have|future\s+(?:phase|release|version|enhancement|addition|roadmap)|later\s+(?:phase|release)|phase\s*[2-9]|post-?launch|if\s+(?:the\s+)?budget\s+permits|if\s+budget\s+allows|wishlist|stretch\s+goal|conditional(?:ly)?)\b/i;

function normalizePriorityForCandidate(
  candidate: RawAiClarificationQuestionCandidate,
  requirements: readonly Requirement[]
): RawAiClarificationQuestionCandidate {
  const combined = `${candidate.question} ${candidate.rationale}`;
  const isConflictOrBlocker = /\b(?:conflict|contradict|blocked?|deadline\s+date|budget\s+ceiling)\b/i.test(
    combined
  );
  if (isConflictOrBlocker) {
    return candidate;
  }

  const candidateTokens = normalizeTokens(combined);
  const matchesConditionalReq = requirements.some((req) => {
    if (!req.title.startsWith("Conditional:")) return false;
    const reqTokens = normalizeTokens(`${req.title} ${req.description}`);
    for (const token of candidateTokens) {
      if (reqTokens.has(token)) return true;
    }
    return false;
  });

  if (OPTIONAL_OR_FUTURE_QUESTION_PATTERN.test(combined) || matchesConditionalReq) {
    const cappedPriority: QuestionPriority =
      candidate.impactArea === "cost" || /\b(?:budget|cost|pric(?:e|ing))\b/i.test(combined)
        ? candidate.priority === "low"
          ? "low"
          : "medium"
        : "low";

    return {
      ...candidate,
      priority: cappedPriority,
    };
  }

  return candidate;
}

function questionForMissingRequirement(req: Requirement): RawAiClarificationQuestionCandidate | null {
  if (req.status !== "missing") return null;

  const defaults = defaultPriorityForCategory(req.category);
  const cleanedSubject = req.title
    .replace(/^(?:clarify|open\s+question|confirm|question)\s*:\s*/i, "")
    .replace(/\?+$/, "")
    .trim();
  const lowerTitle = cleanedSubject.toLowerCase();

  let question = /^(?:which|what|who|how|will|should|are|do|does|whether)\b/i.test(
    cleanedSubject
  )
    ? `${cleanedSubject.charAt(0).toUpperCase()}${cleanedSubject.slice(1)}?`
    : `Could you clarify ${lowerTitle}?`;
  let priority: QuestionPriority = defaults.priority;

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
  } else if (
    OPTIONAL_OR_FUTURE_QUESTION_PATTERN.test(`${req.title} ${req.description}`)
  ) {
    priority = defaults.impactArea === "cost" ? "medium" : "low";
  }

  return {
    priority,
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

  const normalizedPool = pool.map((candidate) =>
    normalizePriorityForCandidate(candidate, requirements)
  );

  const unique: RawAiClarificationQuestionCandidate[] = [];
  const sortedPool = [...normalizedPool].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
  );

  for (const candidate of sortedPool) {
    const cleaned = candidate.question.trim();
    if (!cleaned) continue;
    if (
      paymentsExcluded &&
      /\b(?:online\s+payment|payment\s+(?:gateway|integration|processing|method|methods|option|options)|which\s+payment|stripe|razorpay|upi|paypal|integrate.*payment)\b/i.test(
        cleaned
      )
    ) {
      continue;
    }
    if (!isDuplicateQuestion(unique, { ...candidate, question: cleaned })) {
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
