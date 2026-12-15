# Code0 activity record

The candidate used [CodeZero](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with OpenRouter for the first review. At the request of the candidate, Codex operated the CodeZero extension in VS Code through OpenRouter for activities 2–5. Codex submitted the prompts, captured the replies, evaluated the suggestions and made the local edits. These four records document assisted sessions.

## 1. Schema and index review

**Objective.** Review the Cineora showtime query in server/catalog.js and the indexes in server/db.js. Preserve booking behavior and existing indexes.

**Prompt summary.** Review database schemas, relationships, validations and query patterns. Suggest improvements without editing. A follow-up narrowed the scope to the theatre/start index, a collection index check and backend tests.

**CodeZero response.** The initial review recommended several indexes and a rating field. After feedback, CodeZero proposed adding only { theatre: 1, start: 1 } and retaining the movie/start and screen/start indexes. The candidate approved that revised plan.

**Decisions.** The theatre and time range match the public schedule query, including when no movie filter is present. The review rejected duplicate rating, active and review uniqueness declarations and deferred other speculative indexes. There is no basis for the original percentage speedup claim.

**Implementation and verification.** CodeZero displayed the proposed diff but remained on Editing db.js. The original indexes were still on disk. Codex applied the approved change locally and added server/show-index.test.js using Show.collection.indexes() to check the order of all three pairs. The isolated test failed on the baseline because the theatre pair was missing. After the edit, npm.cmd run test:server passed 17 tests across two suites. Lint also passed. These are independent local results. After five minutes, Codex stopped the pending CodeZero edit to avoid repeating the already verified change. CodeZero did not finish Run all.

**Query experiment.** On an isolated MongoDB replica set with 840 synthetic records and numeric theatre identifiers, the same two-theatre, one-day query returned 20 records both times. Before the index, executionStats reported 840 documents examined and zero keys examined. After adding the index it reported 20 documents examined and 20 keys examined. This experiment measured work for a sample query, not latency or production throughput.

## 2. Seat locking and cleanup

**Objective.** Check overlapping holds and the difference between a historical Hold record and a live seat lock in `server/orders.js`.

**CodeZero response.** CodeZero suggested checking a failed hold after cleanup. It described the released record as a stale reservation. When asked about the unconditional unset, it still confused the two states.

**Decision and verification.** Codex rejected the diagnosis. The hold record remains for history. The show update unsets the hold ID and expiry on both successful and unsuccessful payment. Successful payment also sets a booking ID. A competing request for A2 cannot match a live hold. Cleanup matches both the old hold ID and expiry.

**Outcome.** Codex strengthened two tests in `server/api.test.js`. The failed-payment test now verifies status released, absent lock fields and immediate acquisition by another customer. The expiry test verifies that cleanup preserves the replacement ID and expires the original record. Both passed in the 19-test backend run. The reservation service was unchanged.

## 3. Accessible password validation

**Objective.** Improve the password change form in `client/src/account.jsx`.

**CodeZero response.** Require both fields, associate feedback with the new password input, set aria-invalid and disable submission for invalid values. The response also suggested uppercase, lowercase and digit requirements.

**Decision and verification.** Codex implemented visible labels, autocomplete attributes, required fields, aria-describedby, live feedback and a disabled submit button for an invalid new password. The extra composition rules were rejected because Cineora checks a minimum of eight characters and a maximum of 72 UTF-8 bytes. The frontend and server should agree.

**Outcome.** A React Testing Library test in `client/src/ui.test.jsx` checks a short input, 37 two-byte characters and a valid password. It checks the error association, validity and submit state. All nine frontend tests passed.

## 4. Multi-seat reservation and payment failures

**Objective.** Confirm a failed request cannot claim a free seat or disturb an existing hold.

**CodeZero response.** CodeZero proposed a two-seat hold followed by failed payment. Its test checked that both locks cleared, an unrelated seat stayed free and no booking existed.

**Decision and verification.** Codex adapted the draft in `server/api.test.js`. The proposed A1, A2 and B1 overlap earlier race tests. The adapted case holds D5 and D6, attempts D7 and D6 from another user and expects HTTP 409. It compares D7 with its earlier state, checks D6 ownership and verifies that no D7 hold exists. The simulated failed payment then releases D5 and D6 while D7 remains unchanged.

**Outcome.** The combined conflict and payment scenario passed in the 19-test backend run. The test checks the absence of a booking and of leftover hold, expiry and booking fields.

## 5. Daily booking and revenue aggregation

**Objective.** Separate daily reporting from the dashboard controller in `server/community.js` without changing the response.

**CodeZero response.** A proposed getDailyAggregation wrapper called stats and returned its daily array. The response identified the expected _id, bookings and revenue fields and suggested a fixed example.

**Decision and verification.** Codex retained the helper name and output shape. Calling stats from that helper would calculate unrelated reports and would recurse if stats also called the helper. Instead, Codex moved the Booking aggregation pipeline into getDailyAggregation and had stats await it. The original day grouping, sorting and paise conversion are preserved.

**Outcome.** The new API test places a cancelled and a confirmed booking one millisecond apart across midnight in Asia/Kolkata. It checks separate dates, counts, zero cancelled revenue, paid rupees and the dashboard total. The test restores the fixture timestamps. It passed in the 19-test backend run.



See [local test results](TEST_REPORT.md). Raw editor captures are kept privately because they include unrelated workspace content.
