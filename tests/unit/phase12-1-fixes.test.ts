// @vitest-environment node
import { describe, expect, it } from "vitest";
import { mapGeminiExtractionToAnalysisResult } from "@/lib/ai";
import { recognizeProjectContext } from "@/lib/classification";
import type { RawGeminiExtraction } from "@/types/brief";

const MODEL = "gemini-3.5-flash-lite";

function baseExtraction(
  overrides: Partial<RawGeminiExtraction> = {}
): RawGeminiExtraction {
  return {
    projectCategory: "Unclear",
    summaryNotice: "Extracted requirements.",
    candidateRequirements: [],
    conditionalRequirements: [],
    explicitExclusions: [],
    ambiguousWording: [],
    missingDecisions: [],
    potentialContradictions: [],
    clarificationQuestions: [],
    ...overrides,
  };
}

describe("Phase 12.1 project-type classification fixes", () => {
  it("1. classifies a Business website containing a Portfolio page as Business website (even if AI suggests Portfolio)", () => {
    const rawText =
      "We need a five-page business website (Home, About, Services, Portfolio, Contact) with an inquiry form and customer login.";

    expect(recognizeProjectContext(rawText).projectType).toBe("Business website");
    expect(recognizeProjectContext(rawText, "Portfolio").projectType).toBe(
      "Business website"
    );

    const mapped = mapGeminiExtractionToAnalysisResult(
      rawText,
      baseExtraction({
        projectCategory: "Portfolio",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Business website",
            description: "Build a five-page business website.",
            proposedStatus: "confirmed",
            supportingQuotes: ["five-page business website"],
          },
          {
            category: "functional",
            title: "Inquiry form",
            description: "Include an inquiry form.",
            proposedStatus: "confirmed",
            supportingQuotes: ["inquiry form"],
          },
        ],
      }),
      MODEL
    );

    expect(mapped.projectType).toBe("Business website");
    expect(mapped.brief.projectType).toBe("Business website");
    expect(mapped.contradictions).toHaveLength(0);
  });

  it("2. preserves genuine personal photography or creative Portfolio classification", () => {
    const variants = [
      "I am a freelance UX designer looking for a personal portfolio website to showcase my work and case studies.",
      "Need a minimal photography portfolio to display shoots and biography.",
      "Build my portfolio site with responsive image galleries and contact links.",
    ];

    for (const rawText of variants) {
      expect(recognizeProjectContext(rawText).projectType).toBe("Portfolio");
    }

    const mapped = mapGeminiExtractionToAnalysisResult(
      variants[0]!,
      baseExtraction({
        projectCategory: "Portfolio",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Portfolio website",
            description: "Personal portfolio website to showcase UX case studies.",
            proposedStatus: "confirmed",
            supportingQuotes: ["personal portfolio website"],
          },
        ],
      }),
      MODEL
    );

    expect(mapped.projectType).toBe("Portfolio");
    expect(mapped.brief.projectType).toBe("Portfolio");
  });

  it("3. classifies an E-commerce website containing a Portfolio or Gallery page cleanly as E-commerce website", () => {
    const rawText =
      "Launch an online e-commerce website featuring Home, Products, Portfolio, Gallery, and Contact pages with shopping cart.";

    expect(recognizeProjectContext(rawText).projectType).toBe("E-commerce website");
    expect(recognizeProjectContext(rawText, "Portfolio").projectType).toBe(
      "E-commerce website"
    );

    const ecommerceWithGalleryAndPortfolio =
      "We need an E-Commerce Store with SKU filtering, a Portfolio page for custom builds, and a Gallery section.";
    expect(
      recognizeProjectContext(ecommerceWithGalleryAndPortfolio, "Portfolio")
        .projectType
    ).toBe("E-commerce website");
  });

  it("4. avoids inventing a specific Business website or Portfolio type when evidence is insufficient", () => {
    const rawWithoutExplicitType =
      "We need five pages: Home, Services, Portfolio, Blog, and Contact with an appointment form and ₹30,000 budget.";

    const ctx = recognizeProjectContext(rawWithoutExplicitType, "Portfolio");
    expect(ctx.projectType).toBe("Unclear project type");
    expect(ctx.isNonProject).toBe(false);

    const bareGenericWebsite =
      "Can you build something with login, exports, and budget ₹25,000 by March?";
    expect(
      recognizeProjectContext(bareGenericWebsite, "Business website").projectType
    ).toBe("Unclear project type");

    const mapped = mapGeminiExtractionToAnalysisResult(
      rawWithoutExplicitType,
      baseExtraction({ projectCategory: "Portfolio" }),
      MODEL
    );
    expect(mapped.projectType).toBe("Unclear project type");
    expect(
      mapped.requirements.some(
        (r) => r.status === "missing" && r.category === "project_type"
      )
    ).toBe(true);
  });

  it("5. flags competing explicit project types as conflicting without silently choosing one", () => {
    const conflictingRaw =
      "We need a company website to list our consulting services. Actually we want a multi-vendor online store and e-commerce website instead of a company website.";

    const ctx = recognizeProjectContext(conflictingRaw);
    expect(ctx.projectType).toBe("Unclear project type");
    expect(ctx.hasConflictingTypes).toBe(true);

    const mapped = mapGeminiExtractionToAnalysisResult(
      conflictingRaw,
      baseExtraction({
        projectCategory: "Business website",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Company website",
            description: "Build a company website.",
            proposedStatus: "confirmed",
            supportingQuotes: ["company website"],
          },
        ],
      }),
      MODEL
    );

    expect(mapped.projectType).toBe("Unclear project type");
    expect(
      mapped.contradictions.some((c) => /competing\s+project\s+types/i.test(c.summary))
    ).toBe(true);
    // Conflicting project_type candidate must not stay confirmed
    const projectTypeReqs = mapped.requirements.filter(
      (r) => r.category === "project_type" && r.status === "confirmed"
    );
    expect(projectTypeReqs).toHaveLength(0);
  });

  it("6. handles varying capitalization, page syntax, and keeps verified requirement evidence aligned", () => {
    const samples = [
      {
        text: "LOOKING FOR A CORPORATE WEBSITE WITH PORTFOLIO SECTION, TEAM BIOS, AND CONTACT US PAGE.",
        expected: "Business website",
      },
      {
        text: "Need a Company Site — pages include: Home, Pricing, Portfolio, FAQ, Contact.",
        expected: "Business website",
      },
      {
        text: "Building an Agency Website with a Portfolio gallery and lead capture form.",
        expected: "Business website",
      },
      {
        text: "DESIGN PORTFOLIO WEBSITE for an architect showcasing residential projects.",
        expected: "Portfolio",
      },
    ] as const;

    for (const s of samples) {
      expect(recognizeProjectContext(s.text).projectType).toBe(s.expected);
    }

    // Reconciles generic text context when a verified project_type requirement proves an explicit category
    const verifiedReconciled = mapGeminiExtractionToAnalysisResult(
      "Create an agency website where Home, Work, Portfolio, and Contact tabs live under the main menu.",
      baseExtraction({
        projectCategory: "Portfolio",
        candidateRequirements: [
          {
            category: "project_type",
            title: "Business website",
            description: "Agency website build.",
            proposedStatus: "confirmed",
            supportingQuotes: ["agency website"],
          },
        ],
      }),
      MODEL
    );

    expect(verifiedReconciled.projectType).toBe("Business website");
    expect(verifiedReconciled.brief.projectType).toBe("Business website");
  });
});
