import { describe, expect, it } from "vitest";
import { inviteSuggestionsKey, workspaceMembersKey } from "@/lib/query-keys";

/**
 * These keys exist because the workspace was missing from them. Two workspaces
 * sharing one cache entry meant switching workspaces by client-side navigation
 * served the previous one's members and NAME — including the name the
 * delete dialog asks you to retype, which it then rejected because the server
 * checked the real one. Only a full reload cleared it.
 */
describe("workspace-scoped query keys", () => {
  it("gives two workspaces different member keys", () => {
    expect(workspaceMembersKey("mahis-desk")).not.toEqual(workspaceMembersKey("maheswaris-desk"));
  });

  it("gives two workspaces different suggestion keys for identical typing", () => {
    // Suggestions are filtered against the active workspace's members and
    // pending invites, so the same text means different results.
    expect(inviteSuggestionsKey("mahis-desk", "ali")).not.toEqual(inviteSuggestionsKey("maheswaris-desk", "ali"));
  });

  it("is stable for the same inputs, so a refetch reuses its own entry", () => {
    expect(workspaceMembersKey("mahis-desk")).toEqual(workspaceMembersKey("mahis-desk"));
  });

  it("puts the workspace ahead of the variable parts, so invalidating by prefix hits one workspace only", () => {
    expect(inviteSuggestionsKey("mahis-desk", "ali").slice(0, 2)).toEqual(["inviteSuggestions", "mahis-desk"]);
    expect(workspaceMembersKey("mahis-desk")).toEqual(["workspaceMembers", "mahis-desk"]);
  });
});
