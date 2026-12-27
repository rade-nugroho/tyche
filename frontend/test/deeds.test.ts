import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deed, detail, nameOf, presence, type User } from "../src/deeds.ts";

const id = "878e9443-5823-4971-b90f-7d56af6a7b70", at = "2026-12-27T05:47:28.469Z", now = Date.parse(at);
const ada: User = { id, name: "ada@example.com", role: "viewer", isPending: false, isYou: false, sessions: 1, seen: at, signedIn: at };

test("everything that the server writes down has words", () => {
  const read = (file: string) => readFileSync(new URL(`../../backend/src/${file}.ts`, import.meta.url), "utf8");
  const account = read("account"), open = account.match(/export const OPEN = \[([^\]]+)/)![1];
  const orders = [...(read("server") + account).matchAll(/^ {2}(?:async )?"POST (\/api\/[^"]+)"/gm)].map(([, path]) => path).filter((path) => !open.includes(`"POST ${path}"`));
  const others = [...account.matchAll(/record\([^"]+"([^"]+)"/g)].map(([, words]) => words);
  assert.ok(orders.length > 10 && others.length === 2);
  for (const did of [...orders, ...others]) assert.notEqual(deed({ at, who: id, did }), did);
});

test("a rejection is told apart from a request, and people have names", () => {
  assert.notEqual(deed({ at, who: id, did: "/api/request", rejected: true }), deed({ at, who: id, did: "/api/request" }));
  assert.equal(detail({ at, who: "account", did: "/api/team/role", id, role: "admin" }, [ada]), "ada@example.com, now admin");
  assert.equal(nameOf(id, []), "Someone who was removed");
  assert.match(nameOf("203.0.113.7", [ada]), /203\.0\.113\.7/);
  assert.match(nameOf("2001:db8:1:2", [ada]), /2001:db8:1:2/);
});

test("someone is active only while a page of theirs is in use", () => {
  assert.equal(presence(ada, now + 60_000)[0], "Active now");
  assert.equal(presence(ada, now + 600_000)[0], "Signed in");
  assert.equal(presence({ ...ada, sessions: 0 }, now)[0], "Signed out");
  assert.equal(presence({ ...ada, isPending: true }, now)[0], "Invited");
  assert.equal(presence({ ...ada, role: null }, now)[0], "No access");
});
