import { expect, it } from "vitest";
import { MusePrompt } from "./muse-prompt";

it("fills in the member's username, endpoint and host", () => {
  const text = new MusePrompt("asha", "https://api.example.com/mcp").text();
  expect(text).toContain("My SquadFit username: asha\nSquadFit MCP endpoint: https://api.example.com/mcp\n");
  expect(text).toContain('api_hosts ["api.example.com"]');
  expect(text).not.toMatch(/YOUR_|execute-api|undefined/);
});
