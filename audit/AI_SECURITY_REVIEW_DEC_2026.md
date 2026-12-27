# AI security review, December 2026

**Who did it:** AI reviewers, for the project. No outside firm and no professional auditor took part.

| Round | Code | Covered |
|---|---|---|
| 1, December 23–24 | up to `4ebc87d` | Treasury contract, its proofs, Circle's `stellar-cctp` source, the server (`backend/`) and the signer app (`signer/`) |
| 2, December 26 | `9e69b4e` | Treasury contract, purse contract, and how the proofs in `smart-contract/verify/` relate to them |

**The server and the signer app have changed a lot since round 1, and those changes are not covered.**

**Added on December 27, 2026:** the contracts have changed since round 2 as well.
[#34](https://github.com/rade-nugroho/tyche/pull/34) made the treasury refuse to unfreeze until the agent has
another key (4.1). These two rounds did not look at that change. It has tests, proofs and deliberate mistakes
of its own.

**Rules:** no finding without a proof of concept, Circle's real contracts instead of mocks, no function
judged on its own, and the history checked for what was intended. Each impact is stated with its bound
and its direction, so that it claims neither too much nor too little.

**Verdict:** no way found to move funds without the owner's key beyond the limits the owner set.

| Severity | Found | Open |
|---|---|---|
| Critical, High, Medium | 0 | 0 |
| Low | 1 | 0 |
| Informational | 7 | 4. The fifth, 4.1, was fixed on December 27, after the review |

These are the new findings of these two rounds. Other reviews of the project found more, up to High. The
[README](../README.md#findings) lists those, each marked as fixed.

Line numbers refer to `9e69b4e`.

---

## 1. Who can change what

The treasury's wasm exports 13 functions.

| Functions | Who must sign |
|---|---|
| `set_policy`, `set_destination`, `set_frozen`, `withdraw_all`, `record_return`, `set_agent`, `set_owner` | The owner: `require_auth()` runs `__check_auth`. `set_owner` also needs a signature by the new key |
| `bridge` | The agent, over `(treasury, Transfer)` |
| `freeze` | The agent, over `(treasury, valid_until)`, under another context string |
| `status`, `is_approved` | Nobody. They only read |
| `__constructor`, `__check_auth` | Run by the host: once at deployment, and to check the owner's signature |

The purse exports 6: `set_limits`, `set_payee` and `take_back` need the treasury's authorization, and
so the owner's key. `status` only reads. `__check_auth` accepts the agent's key for one plain USDC
transfer. The sixth is the constructor.

Neither contract has a function that changes state for a caller without one of these signatures.
Anyone may *submit* a call that was signed, but can't change what it says.

---

## 2. Finding L-1: `max_fee` could have a decimal that Circle drops

**Severity:** Low. **Status:** fixed in `3685d42` (`treasury/src/lib.rs:272`).

**Cause.** `bridge` required `amount` to be a multiple of 10, because Stellar USDC has 7 decimals and
CCTP carries 6. It did not require that of `max_fee`. Circle converts the fee with
`to_canonical_amount`, which cuts the seventh decimal off
(`stellar-cctp/contracts/token-messenger-minter-v2/src/deposit.rs:277`).

**Proof of concept,** with Circle's real `token_messenger_minter.wasm`: `max_fee = 200_005`, the bridge
succeeds, and Circle's message says `maxFee = 20_000`.

**Impact, with its bound.** Circle was offered up to 9 units (9 × 10⁻⁷ USDC) *less* per transfer than
the agent had signed, and never more. The limits were checked against the signed, larger value. So
there was no overpayment, no theft and no way past a limit, and a thief with the agent's key gained
nothing. The effect was that the signed fee and the offered fee differed.

**Likelihood.** Per the fix commit, the project's own server never signed such a fee, because it rounds
to the sixth decimal.

**Why not higher.** Nobody gains or loses anything measurable. Low is the most it can carry, and rules
that rate by impact alone would call it Informational.

**Fix.** `bridge` answers `InvalidAmount` to such a fee. `the_fee_circle_offers_is_the_signed_one`
checks it against Circle's wasm, the models and proofs have the rule, and `mutants.py` has the missing
check as one of its deliberate mistakes.

**Deployments,** fetched from testnet in round 2 and hashed:

| Treasury | SHA-256 of the wasm | Fixed |
|---|---|---|
| `CCTPQF7H…3AIM` | `de2deaa4…fa0eb7`, the same as a build of `9e69b4e` | Yes |
| `CCDOIHQB…TBDN` | `7b9031b0…83b6b8` | No, and it can't be upgraded |
| `CCXCXTDD…HO4Y` | `7b9031b0…83b6b8` | No, and it can't be upgraded |

---

## 3. Informational or known before, settled

| Observation | Now |
|---|---|
| Known before, Low in the README: `bridge` replaced an allowance that the owner had given Circle by hand | Fixed in `a27575b`: it refuses with `AllowanceInUse` |
| Known before, Medium in the README: the agent could make a withdrawal of the full balance fail by moving a little first | Fixed in `a27575b`: `withdraw_all` sends what is there when it lands |
| `/api/setup` took the first caller's owner key, and `/api/request` took calls from anyone who could reach the server. Neither could move money: the signer app checks who owns the treasury and shows what it signs from its own bytes | Closed to strangers. Both need a session, and the first sign up needs a one-time code from the server's log |
| `set_agent` takes no proof of the new key, unlike `set_owner`, so a mistyped key stops the agent | Kept on purpose: the owner can set another key |

---

## 4. Informational, open

None of these lets anyone take funds.

### 4.1 The purse does not limit how long a payment signature lives

The treasury refuses an agent signature that is valid for more than 720 ledgers, about an hour
(`treasury/src/lib.rs:265`). The purse has no such rule: the signer picks the expiry, within the
network's maximum. The project's server keeps it to five minutes at most, but a thief with the agent's
key need not.

**Shown with real signatures:** a payment signed before a freeze was refused while frozen, and accepted
400,000 ledgers (about 23 days) later, after the owner unfroze without changing the agent's key. After
`set_agent`, a second one was refused.

**Impact.** A thief who no longer has the key can still have payments ready. Each goes only to an
approved payee, counts toward the limits (by default 1 USDC per payment and 5 a day), and works once.

**What ends it today:** change the agent's key before unfreezing, as `set_frozen` and `SECURITY.md`
already say. **Possible fix:** the host does not tell `__check_auth` when a signature expires, so the
agent would have to sign a last ledger along with the payment.

**Added on December 27, after the review:** that fix would not have been enough, and the treasury had
the same gap. A thief can sign one transfer for each hour to come, and the 720 ledgers only count from
when it is sent. The fix is in [#34](https://github.com/rade-nugroho/tyche/pull/34): the treasury refuses
to unfreeze until the agent has another key. It applies to treasuries created with that code. In older
ones, change the key first. With the treasury affected too, the [README](../README.md#findings) rates it Medium,
not Informational as this review did.

### 4.2 The arithmetic relies on `overflow-checks`, and the tools enforce it

Both contracts add to their counters with plain `+=` (`treasury/src/lib.rs:286-288`). What stops them
from wrapping is `overflow-checks = true` in `smart-contract/Cargo.toml:16`.

**Impact: none.** Dropping the flag by accident does not get far: `stellar contract build` 30.1.0
refuses to build without it, and `soroban-sdk` 30.1.0 refuses a plain `cargo build` for wasm. Both were
tried. The Kani proofs can't notice a missing flag, because `verify/` is a workspace of its own.

### 4.3 State can be archived after long idleness

An extension sets the time to live to 90 days, but only when less than 30 are left. A treasury used on
day 50 still had 40 left. Reads, a plain USDC transfer by the owner and a payment from the purse extend
nothing.

**Impact: availability at most.** An archived entry is not deleted. Since Protocol 23, the transaction
that needs it can restore it, for a fee
([CAP-66](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0066.md)). An approved wallet
therefore does not need a new approval. For the purse, the added cost could exceed what an x402
facilitator accepts, until someone restores it.

### 4.4 `usdc` and `messenger` can't be changed

If Circle moved to a new contract address, `bridge` would stop working for good. **Impact:
operational.** The owner can withdraw everything and create a new treasury. Circle can also replace the
code behind the same address: its contract has an `upgrade` function. Section 5 has the bound.

### 4.5 The daily limits rely on ledger time

`usage_now` starts a new day whenever the date differs, also if it went back. **Impact: none on
Stellar,** where each ledger closes later than the one before. The proofs assume it too.

---

## 5. Attacks tried, and what stops them

"Default limits" are those in `SECURITY.md`: 100 USDC per transfer, 250 a day, 400 outside Stellar.

| Attack | Worst case | What stops more |
|---|---|---|
| **Owner's key stolen** | **Everything is gone** | Nothing. This is the trust boundary |
| **Circle freezes the treasury's USDC** | **Nothing moves, not even for the owner,** until Circle lifts it | Nothing in this contract. True for all USDC |
| Agent's key stolen, money to the thief's wallet | Not possible | Only the owner approves a `(domain, recipient)` pair |
| Agent's key stolen, money to an approved wallet | `per_day` each UTC day and `max_exposure` in total. Around midnight up to twice `per_day` within minutes, so all 400 with the default limits | The limits, until the owner records a return or raises them |
| Agent's key stolen, money burned as fees | A tenth of each transfer, at most `policy.max_fee`. This is part of the amounts above, not on top | `max_fee ≤ amount / 10` |
| Agent's key stolen, treasury frozen again and again | No transfers until the owner changes the key | Everything the owner can do works while frozen |
| Agent's key stolen, purse emptied | `per_payment` and `per_day` of the purse, to approved payees only. Up to twice a day's limit around midnight | The purse's limits. A freeze of the treasury stops it too |
| Circle's contract replaced by a thief's | Each transfer the agent makes, so up to `max_exposure` in total, plus any allowance the owner gave by hand | The allowance covers one transfer and ends with the ledger. The contract can't call back in |
| A stranger spends an allowance the owner gave by hand | Not possible with Circle's code as it is | Circle's contract asks for the treasury's authorization (`contract.rs:316`) |
| A transfer signature sent twice | It lands once | `sequence == usage.transfers` |
| A freeze signature sent again after an unfreeze | Frozen again, for up to about an hour | `valid_until`, or a new agent key |
| A signature used on another treasury, purse or network | Not possible | Each signed message has the contract's address, which is derived from the network's ID. The host's payload has that ID too |
| A second valid signature made from a first one | Gains nothing | Sequence numbers and nonces are counted, not signatures |
| The agent uses up the nonce of an owner's order | Not possible | The agent never signs for the treasury's account, and the purse is another account |
| The agent makes a full withdrawal fail by moving a little first | Works against a plain `transfer`, not against `withdraw_all` | `withdraw_all` sends what is there when it lands |
| An extra call hidden in a purse payment | Not possible | Exactly one call, `transfer` on USDC, from the purse, with three arguments |
| Limits lowered below what is already out | No transfer until returns are recorded | It fails closed |
| Mistyped new owner key | Refused | The new key has to sign too |
| A lying RPC server | It stalls the server's monitor or sets off a false alarm (round 1) | It costs availability, not money |

---

## 6. Evidence

### What "formally verified" covers

- **Kani** proves that the treasury's unmodified source does what the model does, on `stub-sdk`, a
  hand-written stand-in for the Soroban host. **Lean** proves the rules for call sequences of any length,
  on the model.
- **The real wasm** is compared with the model by random calls, with real signatures and Circle's
  contracts. This is testing, not proof. A plain `cargo test` uses the native code. Only `TREASURY_WASM`
  puts the wasm in.
- **Only tested, not proven:** the treasury's `__check_auth`, and which bytes get signed.
- **The purse** is proven separately, with Certora, for one call at a time and without the signature
  check and the freeze ([details](../smart-contract/verify/certora/README.md)).

### Round 2, on `9e69b4e`

Run in a copy, with nothing changed in the project.

| Check | Result |
|---|---|
| Treasury tests, native code with Circle's wasm | 39 passed, 1 ignored |
| Purse tests, native code | 22 passed |
| Treasury wasm against the model, `SEEDS=20` | 5,000 random calls and 21 constructor calls agree |
| Kani | All 19 proofs hold. 18 with z3, as in the project. `set_destination_changes_only_that_destination` had no answer from z3 after more than 20 minutes and was stopped. It holds with cadical, in under a minute |

Five extra tests, with real ML-DSA signatures. They are not in the repository:

1. A transfer over the limit is rolled back in full, the time to live included. An accepted one extends it.
2. Reads and a plain transfer by the owner don't extend it.
3. A stranger can't spend a live allowance through Circle's contract. The same call works with the
   treasury's authorization (simulated here), so the authorization is what was missing.
4. A hijacked bridge contract gets 400 USDC in two days and nothing in the eight after.
5. A purse payment signed long ago works after an unfreeze, and stops with a new agent key (4.1).

### Round 1, on the code up to `4ebc87d`

| Surface | What was done | Result |
|---|---|---|
| Strength of the tests | Mistakes put in on purpose: no freeze check, `transfers += 0`, `valid_until` off by one | Each was caught by the unit tests and by the random calls |
| `__check_auth` | `soroban-env-host` 30.0.1, `auth.rs:2702-2733`. The payload of the newer credentials, which the server and the signer app use, contains the account's address. The older format leaves it out, so the contract has it signed as well | No reuse on another contract or network |
| Circle's bridge | Source of `circlefin/stellar-cctp` read | Ban list, burn limit and minimum fee all fail closed |
| Reentrancy | `Hijacked` test | The host refuses a call back into the treasury |
| Server | Read in full: list of allowed owner calls, signature checked against the exact call, repeated withdrawals, limits on the AI model, DNS rebinding, automatic freeze | No bypass found |
| Signer app | Read in full: key in the system's keychain, `describe` refuses what it can't explain, ledger number taken from the public RPC and not from the server | No bypass found |

---

## 7. Not verified

- **The server and the signer app as they are now:** signing in, teams, x402 payments and more chains
  came after round 1.
- **The frontend:** its rendering code was not reviewed. With the owner's key in the browser, it is part
  of what has to be trusted (see `SECURITY.md`).
- **Lean:** not run. Its model and the statements of its theorems were read, not the proofs.
- **Certora:** not run. It sends the source to an outside server.
- **`run.sh breaks`:** not run.
- **The two ignored tests:** the contract's against Circle's own testnet settings, and the signer app's
  against a new server.
- **Archiving and restoring on a live network:** not tried.
- **Circle's attesters and its contracts on other chains:** trusted.
