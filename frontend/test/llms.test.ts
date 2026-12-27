import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

test("llms.txt has the shape of llmstxt.org, and every file it names exists", () => {
  const text = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
  assert.match(text, /^# .+\n\n> .+\n/);
  const links = [...text.matchAll(/^- \[[^\]]+\]\((\S+)\): \S/gm)].map(([, url]) => url);
  assert.equal(links.length, text.match(/\]\(/g)!.length);
  for (const url of links) {
    const file = url === "/docs" ? "frontend/docs.html" : url.replace("https://raw.githubusercontent.com/rade-nugroho/tyche/main/", "");
    assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), url);
  }
});
