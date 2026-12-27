// What the server wrote down about its users, in words for the Admin page.
export type User = { id: string; name: string | null; role: string | null; isPending: boolean; isYou: boolean; sessions: number; seen: string | null; signedIn: string | null };
export type Line = { at: string; who: string; did: string; failed?: true; rejected?: true; id?: string; role?: string; call?: string };

const DEEDS: Record<string, string> = {
  "signed in": "Signed in",
  "used up the free tries at a password or a link": "Tried five wrong passwords or links",
  "/api/account/sign-out": "Signed out",
  "/api/account/password": "Changed the password",
  "/api/account/wallet/link": "Connected a wallet for signing in",
  "/api/account/wallet/unlink": "Disconnected the wallet",
  "/api/setup": "Created the treasury",
  "/api/request": "Asked the owner to sign",
  "/api/owner": "Sent what the owner signed",
  "/api/agent-key": "Made a new key for the agent",
  "/api/purse": "Created the agent's purse",
  "/api/pay": "Let the agent pay a web service",
  "/api/team/invite": "Invited someone",
  "/api/team/link": "Made a new link",
  "/api/team/role": "Changed a role",
  "/api/team/remove": "Removed someone",
  "/api/demo/spend": "Spent test money in the demo",
  "/api/attack": "Tried the attack of the demo",
};
export const deed = ({ did, rejected }: Line) => (rejected ? "Rejected a request" : DEEDS[did] ?? did);

const isPerson = (who: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(who);
export const nameOf = (who: string, users: User[]): string => users.find(({ id }) => id === who)?.name
  ?? (who === "owner key" ? "The owner's signer app" : who === "owner's signature" ? "The owner's signature" : who === "account" ? "The account"
    : isPerson(who) ? "Someone who was removed" : /[.:]/.test(who) ? `Not signed in, from ${who}` : "Not signed in, from a known browser");

/** What a line is about: the change in plain words, or whose access it was. */
export const detail = ({ call, id, role }: Line, users: User[]) => call ?? (id && `${nameOf(id, users)}${role ? `, now ${role}` : ""}`);

export function presence({ role, isPending, sessions, seen }: User, now = Date.now()): [words: string, look: "success" | "neutral" | "warning"] {
  if (!role) return ["No access", "warning"];
  if (isPending) return ["Invited", "warning"];
  // The dashboard asks every 2 seconds, unless nobody touched it for a minute.
  return !sessions ? ["Signed out", "neutral"] : seen && now - Date.parse(seen) < 120_000 ? ["Active now", "success"] : ["Signed in", "neutral"];
}
