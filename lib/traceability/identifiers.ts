import type { ProjectBrief, Requirement } from "@/types/brief";

export interface RequirementCodeAllocation {
  readonly codeMap: Record<string, string>;
  readonly nextNumber: number;
}

/**
 * Formats a monotonic positive integer into BriefReady's stable
 * human-readable requirement identifier (e.g., 1 -> REQ-001).
 */
export function formatRequirementCode(num: number): string {
  const safe = Number.isInteger(num) && num > 0 ? num : 1;
  return `REQ-${String(safe).padStart(3, "0")}`;
}

/**
 * Allocates stable, monotonic `REQ-###` identifiers across analyzed requirements
 * and any user-added proposals while never reassigning existing IDs or reusing
 * numbers released within the same active session.
 */
export function allocateRequirementCodes(
  requirements: readonly Requirement[],
  brief?: ProjectBrief | null,
  existingMap: Readonly<Record<string, string>> = {},
  startingNextNumber = 1
): RequirementCodeAllocation {
  const nextMap: Record<string, string> = { ...existingMap };
  let cursor = Math.max(1, startingNextNumber);

  for (const existingCode of Object.values(nextMap)) {
    const m = /^REQ-(\d+)$/.exec(existingCode);
    if (m?.[1]) {
      const parsed = Number(m[1]);
      if (Number.isFinite(parsed) && parsed >= cursor) {
        cursor = parsed + 1;
      }
    }
  }

  for (const req of requirements) {
    if (!nextMap[req.id]) {
      nextMap[req.id] = formatRequirementCode(cursor);
      cursor += 1;
    }
  }

  for (const addition of brief?.scopeOfWork.userProposedAdditions ?? []) {
    if (!nextMap[addition.id]) {
      nextMap[addition.id] = formatRequirementCode(cursor);
      cursor += 1;
    }
  }

  return {
    codeMap: nextMap,
    nextNumber: cursor,
  };
}

/**
 * Allocates the next unused human-readable requirement code for a newly added item
 * within an active session without reusing previously removed identifiers.
 */
export function allocateNextRequirementCode(
  itemId: string,
  existingMap: Readonly<Record<string, string>>,
  nextNumber: number
): RequirementCodeAllocation {
  if (existingMap[itemId]) {
    return {
      codeMap: { ...existingMap },
      nextNumber: Math.max(1, nextNumber),
    };
  }

  const assignedNum = Math.max(1, nextNumber);
  return {
    codeMap: {
      ...existingMap,
      [itemId]: formatRequirementCode(assignedNum),
    },
    nextNumber: assignedNum + 1,
  };
}
