import { describe, expect, it } from "vitest";
import { getServerAiConfig } from "@/lib/security/config";

describe("security boundaries (client isolation)", () => {
  it("prevents reading server AI configuration in browser/jsdom environments", () => {
    expect(() => getServerAiConfig()).toThrow(
      "Server AI configuration cannot be accessed from client code."
    );
  });
});
