--------------------------- MODULE SessionPersistence ---------------------------
\* Models: src/lib/quiz-machine.ts, src/lib/session.ts, src/lib/codec.ts
\*
\* Formal model of multi-tab browser localStorage persistence, optimistic CAS revision
\* reconciliation, rapid/concurrent submit idempotency, Retake/Reset non-clobbering,
\* and corrupted storage self-healing recovery.
\*
\* Atomicity assumption:
\*   Each action (GrantConsent, AnswerNext, Submit, Reset, SyncOrReload) models one
\*   synchronous JS turn performing localStorage.getItem -> pure reconciliation ->
\*   localStorage.setItem as a single atomic step. This matches single-threaded JS
\*   execution per tab and serialized storage access, but browser localStorage does NOT
\*   provide hardware CAS across concurrent OS tab processes that interleave between
\*   getItem and setItem within the same millisecond; true cross-process read-modify-write
\*   atomicity would require Web Locks API or IndexedDB transactions.

EXTENDS Naturals, FiniteSets

CONSTANTS
  Tabs,                 \* Set of concurrent browser tabs, e.g. {"t1", "t2"}
  MaxRev,               \* Finite bound on revision / session generation counters
  UseCasGuard,          \* TRUE in fixed design; FALSE reproduces stale-tab blind overwrite
  UseSidGuard,          \* TRUE in fixed design; FALSE reproduces rev-only CAS resurrection after heal
  UseCorruptionGuard    \* TRUE in fixed design; FALSE reproduces unvalidated JSON crash bug

VARIABLES
  storeStatus,          \* "idle" | "in_progress" | "completed" | "corrupted"
  storeSid,             \* Current session generation ID in shared storage (0..MaxRev)
  storeRev,             \* Current monotonic revision in shared storage (0..MaxRev)
  storeConsent,         \* BOOLEAN
  storeAnswered,        \* 0 (none) | 1 (partial) | 2 (complete)
  tabStatus,            \* [Tabs -> {"idle", "in_progress", "completed", "crashed"}]
  tabSid,               \* [Tabs -> 0..MaxRev]
  tabRev,               \* [Tabs -> 0..MaxRev]
  tabAnswered,          \* [Tabs -> 0..2]
  resetHistory,         \* SUBSET (0..MaxRev): session IDs explicitly retired by Reset
  highWaterRev,         \* Max revision committed cleanly in the current uncorrupted epoch
  corruptCount          \* Bounds external corruption injections for finite state space

vars == <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
          tabStatus, tabSid, tabRev, tabAnswered,
          resetHistory, highWaterRev, corruptCount>>

Max(a, b) == IF a >= b THEN a ELSE b

Init ==
  /\ storeStatus = "idle"
  /\ storeSid = 0
  /\ storeRev = 0
  /\ storeConsent = FALSE
  /\ storeAnswered = 0
  /\ tabStatus = [t \in Tabs |-> "idle"]
  /\ tabSid = [t \in Tabs |-> 0]
  /\ tabRev = [t \in Tabs |-> 0]
  /\ tabAnswered = [t \in Tabs |-> 0]
  /\ resetHistory = {}
  /\ highWaterRev = 0
  /\ corruptCount = 0

GrantConsent(t) ==
  /\ tabStatus[t] = "idle"
  /\ IF storeStatus = "corrupted" THEN
       IF UseCorruptionGuard THEN
         \* Self-heal corrupted storage into fresh unretired session at rev 1
         LET freshSid == Max(storeSid, tabSid[t]) + 1
         IN /\ freshSid <= MaxRev
            /\ storeStatus' = "in_progress"
            /\ storeSid' = freshSid
            /\ storeRev' = 1
            /\ storeConsent' = TRUE
            /\ storeAnswered' = 0
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "in_progress"]
            /\ tabSid' = [tabSid EXCEPT ![t] = freshSid]
            /\ tabRev' = [tabRev EXCEPT ![t] = 1]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
            /\ highWaterRev' = 1
            /\ UNCHANGED <<resetHistory, corruptCount>>
       ELSE
         /\ tabStatus' = [tabStatus EXCEPT ![t] = "crashed"]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        tabSid, tabRev, tabAnswered, resetHistory, highWaterRev, corruptCount>>
     ELSE IF UseCasGuard THEN
       IF storeStatus # "idle" /\ (UseSidGuard \/ storeRev > tabRev[t]) THEN
         \* Another tab already granted consent or completed — adopt without clobbering
         /\ tabStatus' = [tabStatus EXCEPT ![t] = storeStatus]
         /\ tabSid' = [tabSid EXCEPT ![t] = storeSid]
         /\ tabRev' = [tabRev EXCEPT ![t] = storeRev]
         /\ tabAnswered' = [tabAnswered EXCEPT ![t] = storeAnswered]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        resetHistory, highWaterRev, corruptCount>>
       ELSE
         \* Storage is idle (or UseSidGuard=FALSE missed a lower-rev active session)
         LET nextRev == IF UseSidGuard THEN storeRev + 1 ELSE Max(storeRev, tabRev[t]) + 1
             nextSid == IF UseSidGuard THEN storeSid ELSE tabSid[t]
         IN /\ nextRev <= MaxRev
            /\ storeStatus' = "in_progress"
            /\ storeSid' = nextSid
            /\ storeRev' = nextRev
            /\ storeConsent' = TRUE
            /\ storeAnswered' = 0
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "in_progress"]
            /\ tabSid' = [tabSid EXCEPT ![t] = nextSid]
            /\ tabRev' = [tabRev EXCEPT ![t] = nextRev]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
            /\ highWaterRev' = Max(highWaterRev, nextRev)
            /\ UNCHANGED <<resetHistory, corruptCount>>
     ELSE
       \* Buggy: blindly overwrite storage from tab's stale view
       /\ tabRev[t] < MaxRev
       /\ storeStatus' = "in_progress"
       /\ storeSid' = tabSid[t]
       /\ storeRev' = tabRev[t] + 1
       /\ storeConsent' = TRUE
       /\ storeAnswered' = 0
       /\ tabStatus' = [tabStatus EXCEPT ![t] = "in_progress"]
       /\ tabSid' = [tabSid EXCEPT ![t] = tabSid[t]]
       /\ tabRev' = [tabRev EXCEPT ![t] = tabRev[t] + 1]
       /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
       /\ highWaterRev' = Max(highWaterRev, tabRev[t] + 1)
       /\ UNCHANGED <<resetHistory, corruptCount>>

AnswerNext(t) ==
  /\ tabStatus[t] = "in_progress"
  /\ tabAnswered[t] < 2
  /\ IF storeStatus = "corrupted" THEN
       IF UseCorruptionGuard THEN
         \* Self-heal corrupted storage to clean idle and sync tab to idle (never resurrect stale/reset data)
         LET freshSid == Max(storeSid, tabSid[t]) + 1
         IN /\ freshSid <= MaxRev
            /\ storeStatus' = "idle"
            /\ storeSid' = freshSid
            /\ storeRev' = 0
            /\ storeConsent' = FALSE
            /\ storeAnswered' = 0
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "idle"]
            /\ tabSid' = [tabSid EXCEPT ![t] = freshSid]
            /\ tabRev' = [tabRev EXCEPT ![t] = 0]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
            /\ highWaterRev' = 0
            /\ UNCHANGED <<resetHistory, corruptCount>>
       ELSE
         /\ tabStatus' = [tabStatus EXCEPT ![t] = "crashed"]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        tabSid, tabRev, tabAnswered, resetHistory, highWaterRev, corruptCount>>
     ELSE IF UseCasGuard THEN
       IF (UseSidGuard /\ storeSid # tabSid[t]) \/ (~UseSidGuard /\ storeRev > tabRev[t] /\ storeSid # tabSid[t]) THEN
         \* Stale tab conflict: another tab reset, healed, or started a new session -> sync & reject
         /\ tabStatus' = [tabStatus EXCEPT ![t] = storeStatus]
         /\ tabSid' = [tabSid EXCEPT ![t] = storeSid]
         /\ tabRev' = [tabRev EXCEPT ![t] = storeRev]
         /\ tabAnswered' = [tabAnswered EXCEPT ![t] = storeAnswered]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        resetHistory, highWaterRev, corruptCount>>
       ELSE IF storeRev > tabRev[t] /\ storeStatus = "completed" THEN
         \* Same session already completed in another tab -> sync, DO NOT reopen
         /\ tabStatus' = [tabStatus EXCEPT ![t] = storeStatus]
         /\ tabSid' = [tabSid EXCEPT ![t] = storeSid]
         /\ tabRev' = [tabRev EXCEPT ![t] = storeRev]
         /\ tabAnswered' = [tabAnswered EXCEPT ![t] = storeAnswered]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        resetHistory, highWaterRev, corruptCount>>
       ELSE
         \* Apply transition onto stored (when stored is newer) or local (when !storedIsNewer).
         \* No hidden storeSid = tabSid[t] guard: if UseSidGuard = FALSE, a stale tab whose
         \* pre-corruption rev >= healed/new rev honestly executes here and resurrects tabSid[t]!
         LET baseRev == Max(storeRev, tabRev[t])
             nextAns == IF storeRev > tabRev[t]
                        THEN Max(storeAnswered, tabAnswered[t] + 1)
                        ELSE tabAnswered[t] + 1
         IN /\ baseRev < MaxRev
            /\ storeStatus' = "in_progress"
            /\ storeSid' = tabSid[t]
            /\ storeRev' = baseRev + 1
            /\ storeConsent' = TRUE
            /\ storeAnswered' = nextAns
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "in_progress"]
            /\ tabSid' = [tabSid EXCEPT ![t] = tabSid[t]]
            /\ tabRev' = [tabRev EXCEPT ![t] = baseRev + 1]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = nextAns]
            /\ highWaterRev' = Max(highWaterRev, baseRev + 1)
            /\ UNCHANGED <<resetHistory, corruptCount>>
     ELSE
       \* Buggy: blind write from stale tab state
       /\ tabRev[t] < MaxRev
       /\ storeStatus' = "in_progress"
       /\ storeSid' = tabSid[t]
       /\ storeRev' = tabRev[t] + 1
       /\ storeConsent' = TRUE
       /\ storeAnswered' = tabAnswered[t] + 1
       /\ tabStatus' = [tabStatus EXCEPT ![t] = "in_progress"]
       /\ tabRev' = [tabRev EXCEPT ![t] = tabRev[t] + 1]
       /\ tabAnswered' = [tabAnswered EXCEPT ![t] = tabAnswered[t] + 1]
       /\ highWaterRev' = Max(highWaterRev, tabRev[t] + 1)
       /\ UNCHANGED <<tabSid, resetHistory, corruptCount>>

Submit(t) ==
  /\ tabStatus[t] \in {"in_progress", "completed"}
  /\ tabAnswered[t] = 2
  /\ IF storeStatus = "corrupted" THEN
       IF UseCorruptionGuard THEN
         \* Self-heal corrupted storage to clean idle and reject stale submit
         LET freshSid == Max(storeSid, tabSid[t]) + 1
         IN /\ freshSid <= MaxRev
            /\ storeStatus' = "idle"
            /\ storeSid' = freshSid
            /\ storeRev' = 0
            /\ storeConsent' = FALSE
            /\ storeAnswered' = 0
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "idle"]
            /\ tabSid' = [tabSid EXCEPT ![t] = freshSid]
            /\ tabRev' = [tabRev EXCEPT ![t] = 0]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
            /\ highWaterRev' = 0
            /\ UNCHANGED <<resetHistory, corruptCount>>
       ELSE
         /\ tabStatus' = [tabStatus EXCEPT ![t] = "crashed"]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        tabSid, tabRev, tabAnswered, resetHistory, highWaterRev, corruptCount>>
     ELSE IF UseCasGuard THEN
       IF (UseSidGuard /\ storeSid # tabSid[t]) \/ (~UseSidGuard /\ storeRev > tabRev[t] /\ storeSid # tabSid[t]) THEN
         \* Stale tab tried to submit after another tab Reset, healed, or started a new session -> REJECT & sync!
         /\ tabStatus' = [tabStatus EXCEPT ![t] = storeStatus]
         /\ tabSid' = [tabSid EXCEPT ![t] = storeSid]
         /\ tabRev' = [tabRev EXCEPT ![t] = storeRev]
         /\ tabAnswered' = [tabAnswered EXCEPT ![t] = storeAnswered]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        resetHistory, highWaterRev, corruptCount>>
       ELSE IF storeStatus = "completed" THEN
         \* Idempotent double-submit: adopt completed state without mutating revision
         /\ tabStatus' = [tabStatus EXCEPT ![t] = "completed"]
         /\ tabSid' = [tabSid EXCEPT ![t] = storeSid]
         /\ tabRev' = [tabRev EXCEPT ![t] = storeRev]
         /\ tabAnswered' = [tabAnswered EXCEPT ![t] = storeAnswered]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        resetHistory, highWaterRev, corruptCount>>
       ELSE
         \* No hidden storeSid = tabSid[t] guard: honestly exposes resurrection if UseSidGuard = FALSE.
         LET baseRev == Max(storeRev, tabRev[t])
         IN /\ baseRev < MaxRev
            /\ storeStatus' = "completed"
            /\ storeSid' = tabSid[t]
            /\ storeRev' = baseRev + 1
            /\ storeConsent' = TRUE
            /\ storeAnswered' = 2
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "completed"]
            /\ tabSid' = [tabSid EXCEPT ![t] = tabSid[t]]
            /\ tabRev' = [tabRev EXCEPT ![t] = baseRev + 1]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 2]
            /\ highWaterRev' = Max(highWaterRev, baseRev + 1)
            /\ UNCHANGED <<resetHistory, corruptCount>>
     ELSE
       \* Buggy: blind submit overwrites newer reset or double-mutates storage
       /\ tabRev[t] < MaxRev
       /\ storeStatus' = "completed"
       /\ storeSid' = tabSid[t]
       /\ storeRev' = tabRev[t] + 1
       /\ storeConsent' = TRUE
       /\ storeAnswered' = 2
       /\ tabStatus' = [tabStatus EXCEPT ![t] = "completed"]
       /\ tabRev' = [tabRev EXCEPT ![t] = tabRev[t] + 1]
       /\ highWaterRev' = Max(highWaterRev, tabRev[t] + 1)
       /\ UNCHANGED <<tabSid, tabAnswered, resetHistory, corruptCount>>

Reset(t) ==
  /\ tabStatus[t] \in {"in_progress", "completed"}
  /\ IF storeStatus = "corrupted" /\ ~UseCorruptionGuard THEN
       /\ tabStatus' = [tabStatus EXCEPT ![t] = "crashed"]
       /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                      tabSid, tabRev, tabAnswered, resetHistory, highWaterRev, corruptCount>>
     ELSE
       LET baseRev == IF storeStatus = "corrupted" THEN tabRev[t] ELSE Max(storeRev, tabRev[t])
           newSid  == Max(storeSid, tabSid[t]) + 1
           retired == IF storeStatus \in {"in_progress", "completed"} THEN {storeSid, tabSid[t]} ELSE {tabSid[t]}
       IN /\ baseRev < MaxRev
          /\ newSid <= MaxRev
          /\ storeStatus' = "idle"
          /\ storeSid' = newSid
          /\ storeRev' = baseRev + 1
          /\ storeConsent' = FALSE
          /\ storeAnswered' = 0
          /\ tabStatus' = [tabStatus EXCEPT ![t] = "idle"]
          /\ tabSid' = [tabSid EXCEPT ![t] = newSid]
          /\ tabRev' = [tabRev EXCEPT ![t] = baseRev + 1]
          /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
          /\ resetHistory' = resetHistory \cup retired
          /\ highWaterRev' = Max(highWaterRev, baseRev + 1)
          /\ UNCHANGED <<corruptCount>>

SyncOrReload(t) ==
  /\ tabStatus[t] # "crashed"
  /\ IF storeStatus = "corrupted" THEN
       IF UseCorruptionGuard THEN
         \* Self-heal corrupted storage on cold reload to clean idle fallback
         LET freshSid == Max(storeSid, tabSid[t]) + 1
         IN /\ freshSid <= MaxRev
            /\ storeStatus' = "idle"
            /\ storeSid' = freshSid
            /\ storeRev' = 0
            /\ storeConsent' = FALSE
            /\ storeAnswered' = 0
            /\ tabStatus' = [tabStatus EXCEPT ![t] = "idle"]
            /\ tabSid' = [tabSid EXCEPT ![t] = freshSid]
            /\ tabRev' = [tabRev EXCEPT ![t] = 0]
            /\ tabAnswered' = [tabAnswered EXCEPT ![t] = 0]
            /\ highWaterRev' = 0
            /\ UNCHANGED <<resetHistory, corruptCount>>
       ELSE
         /\ tabStatus' = [tabStatus EXCEPT ![t] = "crashed"]
         /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                        tabSid, tabRev, tabAnswered, resetHistory, highWaterRev, corruptCount>>
     ELSE
       \* Cold reload or external sync adopts shared storage unconditionally
       /\ tabStatus' = [tabStatus EXCEPT ![t] = storeStatus]
       /\ tabSid' = [tabSid EXCEPT ![t] = storeSid]
       /\ tabRev' = [tabRev EXCEPT ![t] = storeRev]
       /\ tabAnswered' = [tabAnswered EXCEPT ![t] = storeAnswered]
       /\ UNCHANGED <<storeStatus, storeSid, storeRev, storeConsent, storeAnswered,
                      resetHistory, highWaterRev, corruptCount>>

ExternalCorrupt ==
  /\ corruptCount < 1
  /\ storeStatus # "corrupted"
  /\ storeStatus' = "corrupted"
  \* External wipe destroys the stored envelope, starting a new revision epoch
  /\ highWaterRev' = 0
  /\ corruptCount' = corruptCount + 1
  /\ UNCHANGED <<storeSid, storeRev, storeConsent, storeAnswered,
                 tabStatus, tabSid, tabRev, tabAnswered,
                 resetHistory>>

Next ==
  \/ \E t \in Tabs :
       \/ GrantConsent(t)
       \/ AnswerNext(t)
       \/ Submit(t)
       \/ Reset(t)
       \/ SyncOrReload(t)
  \/ ExternalCorrupt

Spec == Init /\ [][Next]_vars

\* ======================== Safety Invariants ========================

TypeOK ==
  /\ storeStatus \in {"idle", "in_progress", "completed", "corrupted"}
  /\ storeSid \in 0..MaxRev
  /\ storeRev \in 0..MaxRev
  /\ storeConsent \in BOOLEAN
  /\ storeAnswered \in 0..2
  /\ \A t \in Tabs :
       /\ tabStatus[t] \in {"idle", "in_progress", "completed", "crashed"}
       /\ tabSid[t] \in 0..MaxRev
       /\ tabRev[t] \in 0..MaxRev
       /\ tabAnswered[t] \in 0..2

NeverStranded ==
  \A t \in Tabs : tabStatus[t] # "crashed"

CompletedInvariant ==
  storeStatus = "completed" => (storeConsent /\ storeAnswered = 2)

IdleInvariant ==
  storeStatus = "idle" => (~storeConsent /\ storeAnswered = 0)

NoResurrectionAfterReset ==
  storeStatus \in {"in_progress", "completed"} => ~(storeSid \in resetHistory)

RevisionNeverRegresses ==
  storeStatus # "corrupted" => storeRev >= highWaterRev

================================================================================
