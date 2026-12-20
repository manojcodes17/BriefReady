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
  "clarify",
  "open",
  "question",
  "assumed",
  "confirmed",
  "requirement",
  "requirements",
  "stated",
  "potential",
  "conflict",
  "conflicts",
  "specific",
  "exact",
  "final",
  "expected",
  "agreed",
  "target",
  "preferred",
  "instead",
  "regarding",
  "define",
  "phase",
  "figure",
  "figures",
  "provided",
  "criteria",
  "scope",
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

function inferConflictImpactAndCategory(conflict: ContradictionFlag): {
  priority: QuestionPriority;
  impactArea: ImpactArea;
  category: RequirementCategory;
} {
  const combined = `${conflict.summary} ${conflict.explanation} ${conflict.statements
    .map((s) => s.evidence.quote)
    .join(" ")}`.toLowerCase();

  if (/\b(?:budget|cost|price|pricing|fee|ceiling|₹|\$|usd|inr|eur|gbp)\b/.test(combined)) {
    return {
      priority: "high",
      impactArea: "cost",
      category: "budget",
    };
  }

  if (
    /\b(?:deadline|timeline|delivery|launch|date|days?|weeks?|months?|schedule)\b/.test(
      combined
    )
  ) {
    return {
      priority: "high",
      impactArea: "timeline",
      category: "deadline",
    };
  }

  return {
    priority: "high",
    impactArea: "scope",
    category: "functional",
  };
}

function buildAmbiguityQuestionCandidate(
  amb: AmbiguityFlag
): RawAiClarificationQuestionCandidate {
  const termLower = amb.term.toLowerCase();
  const questionLower = amb.suggestedQuestion.toLowerCase();

  if (termLower === "asap" || /\b(urgency|asap|target calendar date)\b/.test(questionLower)) {
    return {
      priority: "high",
      impactArea: "timeline",
      category: "deadline",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    };
  }

  if (
    termLower === "secure" ||
    /\b(security\s+controls?|authentication|role\s+access|audit\s+logs|compliance)\b/.test(
      `${termLower} ${questionLower}`
    )
  ) {
    return {
      priority: "high",
      impactArea: "security",
      category: "non_functional",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    };
  }

  if (
    termLower === "affordable" ||
    /\b(budget\s+range|budget\s+ceiling|allocated)\b/.test(`${termLower} ${questionLower}`)
  ) {
    return {
      priority: "medium",
      impactArea: "cost",
      category: "budget",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    };
  }

  if (
    termLower === "fast" ||
    termLower === "scalable" ||
    /\b(performance\s+targets|core\s+web\s+vitals|latency|concurrent|traffic)\b/.test(
      questionLower
    )
  ) {
    return {
      priority: "medium",
      impactArea: "feasibility",
      category: "non_functional",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    };
  }

  if (
    termLower === "high-quality" ||
    /\b(acceptance\s+criteria|testing\s+benchmarks|sign-?off)\b/.test(questionLower)
  ) {
    return {
      priority: "low",
      impactArea: "scope",
      category: "acceptance_criteria",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    };
  }

  if (termLower === "user-friendly" || termLower === "simple") {
    return {
      priority: "low",
      impactArea: "scope",
      category: "functional",
      question: amb.suggestedQuestion,
      rationale: amb.explanation,
    };
  }

  return {
    priority: "low",
    impactArea: "scope",
    category: "design",
    question: amb.suggestedQuestion,
    rationale: amb.explanation,
  };
}

function inferQuestionTopicBuckets(
  questionText: string,
  category?: RequirementCategory
): Set<string> {
  const lower = questionText.toLowerCase();
  const buckets = new Set<string>();

  // Conflict clarification prompts stay isolated strictly by domain
  if (
    /^regarding\s+"potential\s+conflict/i.test(lower) ||
    /^your\s+message\s+mentions\s+(?:two|different|both)\b/i.test(lower) ||
    /^(?:several\s+budget\s+figures|multiple\s+delivery\s+timelines)/i.test(lower)
  ) {
    if (
      category === "budget" ||
      /\b(budget|cost|price|pricing|fee|ceiling)\b|₹|\$/i.test(lower)
    ) {
      buckets.add("budget");
    } else if (
      category === "deadline" ||
      /\b(deadline|timeline|delivery|launch|date|days?|weeks?|months?)\b/i.test(lower)
    ) {
      buckets.add("deadline");
    }
    return buckets;
  }

  if (/\b(hosting|domain|cloud\s+provider|infrastructure|deployment\s+access)\b/.test(lower)) {
    buckets.add("hosting");
  }
  if (
    /\b(copy|copywriting|photography|images|product\s+data|product\s+details|text\s+content|content\s+writing|written\s+content|media|content\s+creation|supply\s+all\s+text)\b/.test(
      lower
    )
  ) {
    buckets.add("content");
  }
  if (/\b(app\s+store|play\s+store|apple\s+developer|google\s+play\s+console)\b/.test(lower)) {
    buckets.add("app_store");
  }
  if (/\b(payment|payments|gateway|checkout|stripe|razorpay|upi)\b/.test(lower)) {
    buckets.add("payments");
  }
  if (/\b(shipping|tax|gst|inventory\s+management)\b/.test(lower)) {
    buckets.add("shipping_inventory");
  }
  if (/\b(acceptance|sign-?off|definition\s+of\s+done)\b/.test(lower)) {
    buckets.add("acceptance");
  }
  if (/\b(revisions?|feedback\s+rounds?)\b/.test(lower)) {
    buckets.add("revisions");
  }
  if (
    /\b(security|authentication|audit\s+logs|role-?based|permissions?|rbac|compliance|encryption)\b/.test(
      lower
    )
  ) {
    if (/\b(user\s+roles|rbac|permissions?)\b/.test(lower) && !/\bsecurity\b/.test(lower)) {
      buckets.add("roles");
    } else {
      buckets.add("security");
    }
  }
  if (
    /\b(performance|page\s+load|load\s+time|core\s+web\s+vitals|api\s+latency|response\s+time|benchmarks?|fast)\b/.test(
      lower
    )
  ) {
    buckets.add("performance");
  }
  if (/\b(concurrent\s+session|user\s+traffic|catalog\s+size|scalab)\b/.test(lower)) {
    buckets.add("scalability");
  }
  if (/\b(user\s+journeys|usability|wcag|accessible|easy[- ]to[- ]use|minimal)\b/.test(lower)) {
    buckets.add("usability");
  }
  if (/\b(reference\s+(?:site|website)|similar\s+to)\b/.test(lower)) {
    buckets.add("reference_site");
  }
  if (
    /\b(design\s+(?:preferences?|direction|style|assets|system|expectations?)|brand(?:ing)?\s+(?:guidelines?|assets|kit|expectations?)|logo|visual\s+(?:design|identity|references?|examples?)|sample\s+interfaces?)\b/.test(
      lower
    )
  ) {
    buckets.add("design");
  }
  if (
    /\b(pages?\s+and\s+screens|specific\s+(?:names\s+and\s+purpose\s+of\s+(?:each\s+)?pages?|\w+\s+pages?)|specific\s+pages|named\s+pages|besides\s+the|(?:titles?|names?|contents?|purposes?|list|structure)\b.*\b(?:\w+\s+)?pages?)\b/.test(
      lower
    )
  ) {
    buckets.add("pages_screens");
  }
  if (
    /\b(launch\s+date|delivery\s+(?:date|timeline)|final\s+delivery|deadline|calendar\s+date|target\s+(?:calendar\s+|delivery\s+)?(?:date|timeframe)|milestone\s+delivery|timeline|replacing\s+['"]?asap|mean\s+by\s+['"]?asap)\b/.test(
      lower
    ) &&
    !/conflict|contradict/.test(lower)
  ) {
    buckets.add("deadline");
  }
  if (/\b(budget|cost|price|pricing|fee|ceiling|afford)\b/.test(lower)) {
    buckets.add("budget");
  }

  if (buckets.size === 0) {
    if (category === "pages_screens") buckets.add("pages_screens");
    if (category === "hosting_deployment") buckets.add("hosting");
    if (category === "content_ownership") buckets.add("content");
    if (category === "design") buckets.add("design");
    if (category === "acceptance_criteria") buckets.add("acceptance");
    if (category === "revisions") buckets.add("revisions");
  }

  return buckets;
}

function isDuplicateQuestion(
  existing: readonly RawAiClarificationQuestionCandidate[],
  candidate: RawAiClarificationQuestionCandidate
): boolean {
  const candidateBuckets = inferQuestionTopicBuckets(
    candidate.question,
    candidate.category
  );
  return existing.some((item) => {
    const itemBuckets = inferQuestionTopicBuckets(item.question, item.category);
    if (candidateBuckets.size > 0 && itemBuckets.size > 0) {
      for (const b of candidateBuckets) {
        if (itemBuckets.has(b)) return true;
      }
      return false;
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
    case "functional":
    case "pages_screens":
      return { priority: "high", impactArea: "scope" };
    case "deadline":
      return { priority: "high", impactArea: "timeline" };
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
  const isConflictOrBlocker =
    /\b(?:conflict(?:ing)?|contradict(?:ion|ory|s)?|competing|blocked?|deadline\s+date|budget\s+ceiling)\b|your\s+message\s+mentions\s+(?:two|different|both)\b/i.test(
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
      candidate.impactArea === "cost" ||
      /\b(?:budget|cost|pric(?:e|ing))\b/i.test(combined)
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

const SINGLE_ANSWER_CATEGORIES: ReadonlySet<RequirementCategory> = new Set([
  "budget",
  "deadline",
  "hosting_deployment",
  "content_ownership",
  "revisions",
  "acceptance_criteria",
  "design",
]);

function collectSettledSingleAnswerCategories(
  requirements: readonly Requirement[],
  contradictions: readonly ContradictionFlag[],
  ambiguities: readonly AmbiguityFlag[]
): Set<RequirementCategory> {
  const settled = new Set<RequirementCategory>();

  for (const category of SINGLE_ANSWER_CATEGORIES) {
    const hasConfirmed = requirements.some(
      (req) => req.category === category && req.status === "confirmed"
    );
    if (!hasConfirmed) continue;

    const hasOpenIssue = requirements.some(
      (req) =>
        req.category === category &&
        (req.status === "missing" || req.status === "unclear")
    );
    if (hasOpenIssue) continue;

    const hasConflict = contradictions.some(
      (c) => inferConflictImpactAndCategory(c).category === category
    );
    if (hasConflict) continue;

    const hasAmbiguity = ambiguities.some(
      (amb) => buildAmbiguityQuestionCandidate(amb).category === category
    );
    if (hasAmbiguity) continue;

    settled.add(category);
  }

  return settled;
}

function questionForMissingRequirement(
  req: Requirement
): RawAiClarificationQuestionCandidate | null {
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
  let rationale = req.clarificationReason;

  if (lowerTitle.includes("budget")) {
    question = "What budget range do you have allocated for this project?";
  } else if (lowerTitle.includes("deadline") || req.category === "deadline") {
    question = "What target launch or delivery date are you aiming for?";
  } else if (
    req.category === "hosting_deployment" &&
    !/\b(app\s+store|play\s+store)\b/i.test(lowerTitle)
  ) {
    question =
      "Who will own and pay for the domain and hosting account, provide deployment and admin access, select the hosting platform, and manage ongoing maintenance?";
    rationale =
      "Clarifies domain/hosting ownership, hosting cost responsibility, platform preference, deployment credentials, maintenance ownership, and admin access without assuming deployment duties.";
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
    rationale,
  };
}

function findRelatedRequirementIds(
  category: RequirementCategory,
  questionText: string,
  requirements: readonly Requirement[]
): string[] {
  const qTokens = normalizeTokens(questionText);
  const minOverlap = qTokens.size <= 2 ? 1 : 2;
  const matched: string[] = [];

  for (const req of requirements) {
    if (req.category === category) {
      matched.push(req.id);
      continue;
    }

    const rTokens = normalizeTokens(`${req.title} ${req.description}`);
    let overlapCount = 0;
    for (const token of qTokens) {
      if (rTokens.has(token)) {
        overlapCount += 1;
        if (overlapCount >= minOverlap) {
          matched.push(req.id);
          break;
        }
      }
    }
  }

  return matched.slice(0, 4);
}

function buildConflictQuestionText(
  conflict: ContradictionFlag,
  category: RequirementCategory
): string {
  const quotes = Array.from(
    new Set(
      conflict.statements
        .map((st) => st.evidence.quote.trim())
        .filter((quote) => quote.length > 0)
    )
  );

  if (category === "budget") {
    if (quotes.length >= 2 && quotes[0] && quotes[1]) {
      return `Your message mentions two budget figures ("${quotes[0]}" and "${quotes[1]}") — which budget range should we plan around?`;
    }
    if (quotes.length === 1 && quotes[0]) {
      return `Could you confirm which budget ceiling ("${quotes[0]}" or an updated range) applies to this project?`;
    }
    return "Your message references multiple budget figures — which budget range should we plan around?";
  }

  if (category === "deadline") {
    if (quotes.length >= 2 && quotes[0] && quotes[1]) {
      return `Your message mentions both "${quotes[0]}" and "${quotes[1]}" — which target date should we plan toward for final delivery?`;
    }
    if (quotes.length === 1 && quotes[0]) {
      return `Could you confirm which delivery timeline ("${quotes[0]}" or an updated date) applies to this release?`;
    }
    return "Multiple delivery timeframes were mentioned — which target date should we plan toward for final delivery?";
  }

  if (quotes.length >= 2 && quotes[0] && quotes[1]) {
    return `Your message mentions both "${quotes[0]}" and "${quotes[1]}" — should this capability remain in the initial project scope?`;
  }
  return `Could you confirm whether this conflicting requirement (${conflict.summary.replace(/^Potential conflict:\s*/i, "")}) should remain in scope?`;
}
/**
 * Deterministically builds a concise client-ready clarification message
 * from a prioritized subset of verified questions without auto-sending.
 */
export function buildClientClarificationMessage(
  projectType: string,
  questions: readonly ClarificationQuestion[]
): string {
  if (questions.length === 0) {
    return "Thank you for sharing your project details. All reviewed requirements appear clear at this stage, so no additional client clarification questions are currently required.";
  }

  return [
    `Hi team, thank you for sharing the details for your ${projectType.toLowerCase()}.`,
    "",
    "Before finalizing scope, timeline, and deliverables, could you please clarify a few key points:",
    "",
    ...questions.map((q, index) => `${index + 1}. ${q.question}`),
    "",
    "Once confirmed, we will finalize the project brief and lock confirmed deliverables.",
  ].join("\n");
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
  const isNonProject = projectType === "Non-project or unclear message";
  const pool: RawAiClarificationQuestionCandidate[] = [];

  for (const conflict of contradictions) {
    const conflictImpact = inferConflictImpactAndCategory(conflict);
    pool.push({
      priority: conflictImpact.priority,
      impactArea: conflictImpact.impactArea,
      category: conflictImpact.category,
      question: buildConflictQuestionText(conflict, conflictImpact.category),
      rationale: conflict.explanation,
    });
  }

  const settledSingleCategories = collectSettledSingleAnswerCategories(
    requirements,
    contradictions,
    ambiguities
  );

  for (const aiCandidate of aiCandidates) {
    if (
      isNonProject &&
      aiCandidate.category !== "objective" &&
      aiCandidate.category !== "project_type"
    ) {
      continue;
    }
    if (settledSingleCategories.has(aiCandidate.category)) {
      continue;
    }
    // Prefer our comprehensive Section 4.14 hosting/domain/access/maintenance missing question
    // when AI generates a narrower platform-only hosting question.
    const isNarrowHostingAiQuestion =
      aiCandidate.category === "hosting_deployment" &&
      !/\bdomain\b/i.test(aiCandidate.question) &&
      requirements.some(
        (req) => req.status === "missing" && req.category === "hosting_deployment"
      );
    if (isNarrowHostingAiQuestion) {
      continue;
    }
    pool.push(aiCandidate);
  }

  for (const amb of ambiguities) {
    pool.push(buildAmbiguityQuestionCandidate(amb));
  }

  for (const req of requirements) {
    const generated = questionForMissingRequirement(req);
    if (generated) {
      pool.push(generated);
    }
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

  const clientMessage = buildClientClarificationMessage(projectType, questions);

  return { questions, clientMessage };
}
