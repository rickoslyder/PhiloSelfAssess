import PhiloSelfAssess.GeneratedTables

namespace PhiloSelfAssess

-- Pure decidable helpers over exported finite production tables.

def listHasNoDups [BEq α] : List α → Bool
  | [] => true
  | x :: xs => !(xs.contains x) && listHasNoDups xs

def itemsForSub (s : SubScore) : List ItemRow :=
  items.filter (fun it => it.sub == s)

def positiveCount (s : SubScore) : Nat :=
  (itemsForSub s).filter (fun it => it.dir == 1) |>.length

def reverseCount (s : SubScore) : Nat :=
  (itemsForSub s).filter (fun it => it.dir == -1) |>.length

/--
Exact integer centered unipolar score matching JS `Math.round(100 * (mean + 1) / 2)`
for a uniform Likert response `v ∈ {1, 2, 3, 4, 5}` across all items of sub-score `s`.
Since `2 * center(v) = v - 3 ∈ {-2, -1, 0, 1, 2}`:
  `100 * (mean + 1) / 2 = (50 * n + 25 * sum((v - 3) * dir)) / n`.
Half-up rounding for non-negative `num / n` is `(2 * num + n) / (2 * n)`.
-/
def uniformScore (s : SubScore) (v : Int) : Int :=
  let subItems := itemsForSub s
  let n : Int := subItems.length
  if n == 0 then 50
  else
    let centered2 : Int := v - 3
    let signedSum : Int := subItems.foldl (fun acc it => acc + centered2 * it.dir) 0
    let num : Int := 50 * n + 25 * signedSum
    (2 * num + n) / (2 * n)

def axisOccurrences (s : SubScore) : Nat :=
  axisRows.foldl (fun acc row => acc + (row.subs.filter (fun sub => sub == s)).length) 0

def bandRank : ScoreBand → Nat
  | .low => 0
  | .leaningLow => 1
  | .balanced => 2
  | .leaningHigh => 3
  | .high => 4

def reflectBand : ScoreBand → ScoreBand
  | .low => .high
  | .leaningLow => .leaningHigh
  | .balanced => .balanced
  | .leaningHigh => .leaningLow
  | .high => .low

def bandTableIndexedCheck : List (Nat × ScoreBand) → Nat → Bool
  | [], expected => expected == 101
  | (s, _) :: rest, expected => s == expected && bandTableIndexedCheck rest (expected + 1)

def bandTableMonotoneAdjacent : List (Nat × ScoreBand) → Bool
  | [] => true
  | [_] => true
  | (_, b1) :: (s2, b2) :: rest =>
      bandRank b1 ≤ bandRank b2 && bandTableMonotoneAdjacent ((s2, b2) :: rest)

def bandTableSymmetric : Bool :=
  let rev := scoreBandTable.reverse
  (scoreBandTable.zip rev).all (fun ((s1, b1), (s2, b2)) =>
    s1 + s2 == 100 && reflectBand b1 == b2)

def lookupTransition (st : SessionStatus) (act : SessionActionKind) : Option SessionStatus :=
  match sessionTransitionTable.find? (fun row => row.1 == st && row.2.1 == act) with
  | some row => some row.2.2
  | none => none

def canStep (a b : SessionStatus) : Bool :=
  allActionKinds.any (fun act => lookupTransition a act == some b)

def reachableInAtMost2 (src dst : SessionStatus) : Bool :=
  src == dst ||
  canStep src dst ||
  allStatuses.any (fun mid => canStep src mid && canStep mid dst)

-- ============================================================================
-- Universal formal theorems verified directly on production tables via `decide`
-- ============================================================================

theorem items_exact_count : items.length = 94 := by decide

theorem all_item_ids_unique : listHasNoDups (items.map (·.id)) = true := by decide

theorem all_attention_ids_unique : listHasNoDups (attentionChecks.map (·.id)) = true := by decide

theorem all_banks_pairwise_disjoint :
    (items.all (fun it => !(bonusItemIds.contains it.id) && !(attentionChecks.any (fun c => c.id == it.id)))) = true ∧
    (bonusItemIds.all (fun bid => !(attentionChecks.any (fun c => c.id == bid)))) = true := by
  decide

theorem item_direction_and_rev_consistent :
    ∀ it ∈ items, (it.dir = 1 ∨ it.dir = -1) ∧ ((it.dir == -1) = it.rev) := by
  decide

theorem every_subscore_has_positive_and_reverse_items :
    ∀ s ∈ allSubScores, positiveCount s ≥ 1 ∧ reverseCount s ≥ 1 := by
  decide

theorem all_neutral_scores_exact_50 :
    ∀ s ∈ allSubScores, uniformScore s 3 = 50 := by
  decide

theorem all_agree_never_maxes_any_subscore :
    (∀ s ∈ allSubScores, uniformScore s 5 < 90) ∧
    (∀ s ∈ allSubScores, positiveCount s = reverseCount s → uniformScore s 5 = 50) := by
  decide

theorem all_disagree_never_zeros_any_subscore :
    (∀ s ∈ allSubScores, uniformScore s 1 > 10) ∧
    (∀ s ∈ allSubScores, positiveCount s = reverseCount s → uniformScore s 1 = 50) := by
  decide

theorem axes_partition_subscores_exactly :
    ∀ s ∈ allSubScores, axisOccurrences s = 1 := by
  decide

theorem active_questionnaire_complete_and_clean :
    activeQuestionIds.length = 97 ∧
    listHasNoDups activeQuestionIds = true ∧
    items.all (fun it => activeQuestionIds.contains it.id) = true ∧
    bonusItemIds.all (fun bid => !(activeQuestionIds.contains bid)) = true ∧
    (attentionChecks.filter (fun c => activeQuestionIds.contains c.id)).length = 3 := by
  decide

theorem score_band_total_monotone_and_symmetric :
    scoreBandTable.length = 101 ∧
    bandTableIndexedCheck scoreBandTable 0 = true ∧
    bandTableMonotoneAdjacent scoreBandTable = true ∧
    bandTableSymmetric = true := by
  decide

theorem session_transitions_total_and_safe :
    sessionTransitionTable.length = 15 ∧
    (∀ st ∈ allStatuses, ∀ act ∈ allActionKinds, (lookupTransition st act).isSome = true) ∧
    (∀ act ∈ allActionKinds, lookupTransition .idle act ≠ some .completed) ∧
    (lookupTransition .idle .submitIncomplete ≠ some .completed) ∧
    (lookupTransition .inProgress .submitIncomplete ≠ some .completed) ∧
    (∀ st ∈ allStatuses, lookupTransition st .reset = some .idle) := by
  decide

theorem session_state_graph_no_unreachable_or_stuck_states :
    (∀ st ∈ allStatuses, reachableInAtMost2 .idle st = true) ∧
    (∀ st ∈ allStatuses, canStep st .idle = true) := by
  decide

end PhiloSelfAssess
