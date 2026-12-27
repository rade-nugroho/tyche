// Who did what on this server, a line each, so that it can be told later. People are named by their id only: once
// someone is deleted, nothing here leads to them.
import { appendFileSync, existsSync, readFileSync, renameSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.ts";

const file = resolve(import.meta.dirname, `../../.local/${config.network}-activity.jsonl`);
const LARGEST = 1_000_000;

/** `about` must hold no password, code, token or signature. */
export function record(who: string, did: string, about: object = {}) {
  try {
    // Two files at most, so that nobody can fill the disk.
    if (existsSync(file) && statSync(file).size > LARGEST) renameSync(file, `${file}.old`);
    appendFileSync(file, `${JSON.stringify({ at: new Date(Date.now()).toISOString(), who, did, ...about })}\n`, { mode: 0o600 });
  } catch (error) {
    console.error("activity:", (error as Error).message); // what was done is done
  }
}

export interface Line { at: string; who: string; did: string; failed?: true; rejected?: true; id?: string; role?: string; call?: string }
/** Everything that is still written down, newest first. */
export function written(): Line[] {
  const lines = [`${file}.old`, file].filter(existsSync).flatMap((one) => readFileSync(one, "utf8").split("\n"));
  return lines.reverse().flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return []; // the empty end, or a line that a full disk cut off
    }
  });
}
