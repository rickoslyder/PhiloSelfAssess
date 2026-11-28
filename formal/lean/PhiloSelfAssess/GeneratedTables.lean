-- AUTO-GENERATED from production TypeScript sources by scripts/export-state-tables.ts
-- Do not hand-edit. Regenerate with: npm run export:lean

namespace PhiloSelfAssess

inductive SubScore where
  | reason
  | experience
  | transcendenceMetaphysical
  | transcendenceEpistemic
  | consequences
  | duty
  | character
  | moralObjectivity
  | individual
  | collective
  | givenMeaning
  | selfAuthoredMeaning
  | nihilism
  | libertarianFreeWill
  | deterministConviction
  deriving DecidableEq, Repr, BEq

def allSubScores : List SubScore := [
  .reason,
  .experience,
  .transcendenceMetaphysical,
  .transcendenceEpistemic,
  .consequences,
  .duty,
  .character,
  .moralObjectivity,
  .individual,
  .collective,
  .givenMeaning,
  .selfAuthoredMeaning,
  .nihilism,
  .libertarianFreeWill,
  .deterministConviction,
]

inductive AxisId where
  | sourceOfKnowledge
  | transcendence
  | moralFoundation
  | moralObjectivity
  | socialPriority
  | sourceOfMeaning
  | agency
  deriving DecidableEq, Repr, BEq

inductive Domain where
  | knowledge
  | morality
  | politics
  | existence
  deriving DecidableEq, Repr, BEq

inductive Difficulty where
  | core
  | advanced
  deriving DecidableEq, Repr, BEq

inductive ExpectedAttention where
  | agree
  | disagree
  deriving DecidableEq, Repr, BEq

inductive ScoreBand where
  | low
  | leaningLow
  | balanced
  | leaningHigh
  | high
  deriving DecidableEq, Repr, BEq

inductive SessionStatus where
  | idle
  | inProgress
  | completed
  deriving DecidableEq, Repr, BEq

def allStatuses : List SessionStatus := [.idle, .inProgress, .completed]

inductive SessionActionKind where
  | grantConsent
  | setAnswer
  | submitIncomplete
  | submitComplete
  | reset
  deriving DecidableEq, Repr, BEq

def allActionKinds : List SessionActionKind := [
  .grantConsent, .setAnswer, .submitIncomplete, .submitComplete, .reset
]

structure ItemRow where
  id : String
  sub : SubScore
  dir : Int
  diff : Difficulty
  rev : Bool
  deriving DecidableEq, Repr, BEq

def items : List ItemRow := [
  { id := "rea1", sub := .reason, dir := 1, diff := .core, rev := false },
  { id := "rea2", sub := .reason, dir := 1, diff := .core, rev := false },
  { id := "rea3", sub := .reason, dir := 1, diff := .core, rev := false },
  { id := "rea4", sub := .reason, dir := 1, diff := .core, rev := false },
  { id := "rea5", sub := .reason, dir := -1, diff := .core, rev := true },
  { id := "rea6", sub := .reason, dir := -1, diff := .advanced, rev := true },
  { id := "exp1", sub := .experience, dir := 1, diff := .core, rev := false },
  { id := "exp2", sub := .experience, dir := 1, diff := .core, rev := false },
  { id := "exp3", sub := .experience, dir := 1, diff := .core, rev := false },
  { id := "exp4", sub := .experience, dir := 1, diff := .advanced, rev := false },
  { id := "exp5", sub := .experience, dir := -1, diff := .core, rev := true },
  { id := "exp6", sub := .experience, dir := -1, diff := .advanced, rev := true },
  { id := "tmeta1", sub := .transcendenceMetaphysical, dir := 1, diff := .core, rev := false },
  { id := "tmeta2", sub := .transcendenceMetaphysical, dir := 1, diff := .core, rev := false },
  { id := "tmeta3", sub := .transcendenceMetaphysical, dir := 1, diff := .core, rev := false },
  { id := "tmeta4", sub := .transcendenceMetaphysical, dir := -1, diff := .core, rev := true },
  { id := "tmeta5", sub := .transcendenceMetaphysical, dir := -1, diff := .core, rev := true },
  { id := "tmeta6", sub := .transcendenceMetaphysical, dir := -1, diff := .core, rev := true },
  { id := "tepi1", sub := .transcendenceEpistemic, dir := 1, diff := .core, rev := false },
  { id := "tepi2", sub := .transcendenceEpistemic, dir := 1, diff := .core, rev := false },
  { id := "tepi3", sub := .transcendenceEpistemic, dir := 1, diff := .advanced, rev := false },
  { id := "tepi4", sub := .transcendenceEpistemic, dir := -1, diff := .core, rev := true },
  { id := "tepi5", sub := .transcendenceEpistemic, dir := -1, diff := .advanced, rev := true },
  { id := "tepi6", sub := .transcendenceEpistemic, dir := -1, diff := .core, rev := true },
  { id := "con1", sub := .consequences, dir := 1, diff := .core, rev := false },
  { id := "con2", sub := .consequences, dir := 1, diff := .core, rev := false },
  { id := "con3", sub := .consequences, dir := 1, diff := .core, rev := false },
  { id := "con4", sub := .consequences, dir := 1, diff := .advanced, rev := false },
  { id := "con5", sub := .consequences, dir := -1, diff := .core, rev := true },
  { id := "con6", sub := .consequences, dir := -1, diff := .advanced, rev := true },
  { id := "dut1", sub := .duty, dir := 1, diff := .core, rev := false },
  { id := "dut2", sub := .duty, dir := 1, diff := .core, rev := false },
  { id := "dut3", sub := .duty, dir := 1, diff := .core, rev := false },
  { id := "dut4", sub := .duty, dir := 1, diff := .advanced, rev := false },
  { id := "dut5", sub := .duty, dir := -1, diff := .core, rev := true },
  { id := "dut6", sub := .duty, dir := -1, diff := .core, rev := true },
  { id := "cha1", sub := .character, dir := 1, diff := .core, rev := false },
  { id := "cha2", sub := .character, dir := 1, diff := .core, rev := false },
  { id := "cha3", sub := .character, dir := 1, diff := .core, rev := false },
  { id := "cha4", sub := .character, dir := 1, diff := .advanced, rev := false },
  { id := "cha5", sub := .character, dir := -1, diff := .core, rev := true },
  { id := "cha6", sub := .character, dir := -1, diff := .core, rev := true },
  { id := "obj1", sub := .moralObjectivity, dir := 1, diff := .core, rev := false },
  { id := "obj2", sub := .moralObjectivity, dir := 1, diff := .core, rev := false },
  { id := "obj3", sub := .moralObjectivity, dir := 1, diff := .advanced, rev := false },
  { id := "obj4", sub := .moralObjectivity, dir := -1, diff := .core, rev := true },
  { id := "obj5", sub := .moralObjectivity, dir := 1, diff := .core, rev := false },
  { id := "obj6", sub := .moralObjectivity, dir := -1, diff := .advanced, rev := true },
  { id := "obj7", sub := .moralObjectivity, dir := -1, diff := .advanced, rev := true },
  { id := "ind1", sub := .individual, dir := 1, diff := .core, rev := false },
  { id := "ind2", sub := .individual, dir := 1, diff := .core, rev := false },
  { id := "ind3", sub := .individual, dir := 1, diff := .core, rev := false },
  { id := "ind4", sub := .individual, dir := 1, diff := .core, rev := false },
  { id := "ind5", sub := .individual, dir := -1, diff := .core, rev := true },
  { id := "ind6", sub := .individual, dir := -1, diff := .advanced, rev := true },
  { id := "col1", sub := .collective, dir := 1, diff := .core, rev := false },
  { id := "col2", sub := .collective, dir := 1, diff := .core, rev := false },
  { id := "col3", sub := .collective, dir := 1, diff := .core, rev := false },
  { id := "col4", sub := .collective, dir := 1, diff := .core, rev := false },
  { id := "col5", sub := .collective, dir := 1, diff := .advanced, rev := false },
  { id := "col6", sub := .collective, dir := -1, diff := .core, rev := true },
  { id := "giv1", sub := .givenMeaning, dir := 1, diff := .core, rev := false },
  { id := "giv2", sub := .givenMeaning, dir := 1, diff := .core, rev := false },
  { id := "giv3", sub := .givenMeaning, dir := 1, diff := .core, rev := false },
  { id := "giv4", sub := .givenMeaning, dir := 1, diff := .core, rev := false },
  { id := "giv5", sub := .givenMeaning, dir := 1, diff := .advanced, rev := false },
  { id := "giv6", sub := .givenMeaning, dir := -1, diff := .core, rev := true },
  { id := "self1", sub := .selfAuthoredMeaning, dir := 1, diff := .core, rev := false },
  { id := "self2", sub := .selfAuthoredMeaning, dir := 1, diff := .core, rev := false },
  { id := "self3", sub := .selfAuthoredMeaning, dir := 1, diff := .core, rev := false },
  { id := "self4", sub := .selfAuthoredMeaning, dir := 1, diff := .advanced, rev := false },
  { id := "self5", sub := .selfAuthoredMeaning, dir := -1, diff := .core, rev := true },
  { id := "self6", sub := .selfAuthoredMeaning, dir := -1, diff := .core, rev := true },
  { id := "nih1", sub := .nihilism, dir := 1, diff := .core, rev := false },
  { id := "nih2", sub := .nihilism, dir := 1, diff := .core, rev := false },
  { id := "nih3", sub := .nihilism, dir := 1, diff := .advanced, rev := false },
  { id := "nih4", sub := .nihilism, dir := 1, diff := .advanced, rev := false },
  { id := "nih5", sub := .nihilism, dir := -1, diff := .core, rev := true },
  { id := "nih6", sub := .nihilism, dir := -1, diff := .core, rev := true },
  { id := "fw1", sub := .libertarianFreeWill, dir := 1, diff := .core, rev := false },
  { id := "fw2", sub := .libertarianFreeWill, dir := 1, diff := .core, rev := false },
  { id := "fw3", sub := .libertarianFreeWill, dir := 1, diff := .advanced, rev := false },
  { id := "fw4", sub := .libertarianFreeWill, dir := 1, diff := .core, rev := false },
  { id := "fw5", sub := .libertarianFreeWill, dir := 1, diff := .core, rev := false },
  { id := "fw6", sub := .libertarianFreeWill, dir := -1, diff := .core, rev := true },
  { id := "fw7", sub := .libertarianFreeWill, dir := -1, diff := .core, rev := true },
  { id := "det1", sub := .deterministConviction, dir := 1, diff := .core, rev := false },
  { id := "det2", sub := .deterministConviction, dir := 1, diff := .core, rev := false },
  { id := "det3", sub := .deterministConviction, dir := 1, diff := .core, rev := false },
  { id := "det4", sub := .deterministConviction, dir := 1, diff := .advanced, rev := false },
  { id := "det5", sub := .deterministConviction, dir := -1, diff := .core, rev := true },
  { id := "det6", sub := .deterministConviction, dir := -1, diff := .core, rev := true },
  { id := "det8", sub := .deterministConviction, dir := 1, diff := .advanced, rev := false },
  { id := "det9", sub := .deterministConviction, dir := -1, diff := .core, rev := true },
]

def bonusItemIds : List String := [
  "know1",
  "know2",
  "know3",
  "know4",
  "know5",
  "know6",
]

structure AttentionRow where
  id : String
  expected : ExpectedAttention
  deriving DecidableEq, Repr, BEq

def attentionChecks : List AttentionRow := [
  { id := "attn-know-1", expected := .agree },
  { id := "attn-know-2", expected := .agree },
  { id := "attn-ethi-3", expected := .disagree },
  { id := "attn-ethi-4", expected := .disagree },
  { id := "attn-poli-5", expected := .agree },
  { id := "attn-mean-6", expected := .agree },
  { id := "attn-agen-7", expected := .agree },
]

def activeQuestionIds : List String := [
  "obj4",
  "obj5",
  "dut2",
  "dut3",
  "dut1",
  "dut6",
  "dut4",
  "dut5",
  "col1",
  "tmeta6",
  "col3",
  "tmeta4",
  "col2",
  "tmeta5",
  "col5",
  "tmeta2",
  "col4",
  "tmeta3",
  "col6",
  "tmeta1",
  "con3",
  "con2",
  "con1",
  "con6",
  "con5",
  "con4",
  "self6",
  "self5",
  "self4",
  "self3",
  "self2",
  "self1",
  "giv1",
  "giv3",
  "giv2",
  "giv5",
  "giv4",
  "giv6",
  "fw2",
  "fw3",
  "fw1",
  "fw6",
  "fw7",
  "fw4",
  "fw5",
  "attn-know-1",
  "attn-know-2",
  "tepi5",
  "tepi4",
  "tepi6",
  "exp1",
  "tepi1",
  "exp2",
  "exp3",
  "tepi3",
  "rea3",
  "exp4",
  "tepi2",
  "rea2",
  "exp5",
  "rea1",
  "exp6",
  "rea6",
  "rea5",
  "rea4",
  "nih1",
  "nih2",
  "nih3",
  "nih4",
  "nih5",
  "nih6",
  "attn-ethi-3",
  "det2",
  "det3",
  "det1",
  "det6",
  "det4",
  "det5",
  "det8",
  "det9",
  "cha5",
  "cha4",
  "cha6",
  "cha1",
  "ind6",
  "cha3",
  "cha2",
  "ind4",
  "ind5",
  "ind2",
  "ind3",
  "ind1",
  "obj2",
  "obj3",
  "obj1",
  "obj6",
  "obj7",
]

structure AxisRow where
  id : AxisId
  domain : Domain
  subs : List SubScore
  deriving DecidableEq, Repr, BEq

def axisRows : List AxisRow := [
  { id := .sourceOfKnowledge, domain := .knowledge, subs := [.reason, .experience] },
  { id := .transcendence, domain := .knowledge, subs := [.transcendenceMetaphysical, .transcendenceEpistemic] },
  { id := .moralFoundation, domain := .morality, subs := [.consequences, .duty, .character] },
  { id := .moralObjectivity, domain := .morality, subs := [.moralObjectivity] },
  { id := .socialPriority, domain := .politics, subs := [.individual, .collective] },
  { id := .sourceOfMeaning, domain := .existence, subs := [.givenMeaning, .selfAuthoredMeaning, .nihilism] },
  { id := .agency, domain := .existence, subs := [.libertarianFreeWill, .deterministConviction] },
]

def scoreBandTable : List (Nat × ScoreBand) := [
  (0, .low),
  (1, .low),
  (2, .low),
  (3, .low),
  (4, .low),
  (5, .low),
  (6, .low),
  (7, .low),
  (8, .low),
  (9, .low),
  (10, .low),
  (11, .low),
  (12, .low),
  (13, .low),
  (14, .low),
  (15, .low),
  (16, .low),
  (17, .low),
  (18, .low),
  (19, .low),
  (20, .low),
  (21, .low),
  (22, .low),
  (23, .low),
  (24, .low),
  (25, .leaningLow),
  (26, .leaningLow),
  (27, .leaningLow),
  (28, .leaningLow),
  (29, .leaningLow),
  (30, .leaningLow),
  (31, .leaningLow),
  (32, .leaningLow),
  (33, .leaningLow),
  (34, .leaningLow),
  (35, .leaningLow),
  (36, .leaningLow),
  (37, .leaningLow),
  (38, .leaningLow),
  (39, .leaningLow),
  (40, .leaningLow),
  (41, .leaningLow),
  (42, .leaningLow),
  (43, .leaningLow),
  (44, .leaningLow),
  (45, .balanced),
  (46, .balanced),
  (47, .balanced),
  (48, .balanced),
  (49, .balanced),
  (50, .balanced),
  (51, .balanced),
  (52, .balanced),
  (53, .balanced),
  (54, .balanced),
  (55, .balanced),
  (56, .leaningHigh),
  (57, .leaningHigh),
  (58, .leaningHigh),
  (59, .leaningHigh),
  (60, .leaningHigh),
  (61, .leaningHigh),
  (62, .leaningHigh),
  (63, .leaningHigh),
  (64, .leaningHigh),
  (65, .leaningHigh),
  (66, .leaningHigh),
  (67, .leaningHigh),
  (68, .leaningHigh),
  (69, .leaningHigh),
  (70, .leaningHigh),
  (71, .leaningHigh),
  (72, .leaningHigh),
  (73, .leaningHigh),
  (74, .leaningHigh),
  (75, .leaningHigh),
  (76, .high),
  (77, .high),
  (78, .high),
  (79, .high),
  (80, .high),
  (81, .high),
  (82, .high),
  (83, .high),
  (84, .high),
  (85, .high),
  (86, .high),
  (87, .high),
  (88, .high),
  (89, .high),
  (90, .high),
  (91, .high),
  (92, .high),
  (93, .high),
  (94, .high),
  (95, .high),
  (96, .high),
  (97, .high),
  (98, .high),
  (99, .high),
  (100, .high),
]

def sessionTransitionTable : List (SessionStatus × SessionActionKind × SessionStatus) := [
  (.idle, .grantConsent, .inProgress),
  (.idle, .setAnswer, .idle),
  (.idle, .submitIncomplete, .idle),
  (.idle, .submitComplete, .idle),
  (.idle, .reset, .idle),
  (.inProgress, .grantConsent, .inProgress),
  (.inProgress, .setAnswer, .inProgress),
  (.inProgress, .submitIncomplete, .inProgress),
  (.inProgress, .submitComplete, .completed),
  (.inProgress, .reset, .idle),
  (.completed, .grantConsent, .completed),
  (.completed, .setAnswer, .inProgress),
  (.completed, .submitIncomplete, .completed),
  (.completed, .submitComplete, .completed),
  (.completed, .reset, .idle),
]

end PhiloSelfAssess
