---
shortcode: combatresolutionpipeline
name: {full: Combat Resolution Pipeline}
type: doc
subType: reference
description: For SoHL maintainers extending tests, opposed rolls, or combat outcomes.
tags: [rules, core-system, combat, injury, dev-reference]
data: {pack: none, category: devdocs}
sohl: {}
---

# Combat Resolution Pipeline

> **Audience:** SoHL maintainers extending tests, opposed rolls, or combat outcomes.

## Class hierarchy

```
TestResult (abstract)                          src/entity/result/TestResult.ts
├── SuccessTestResult                          src/entity/result/SuccessTestResult.ts
│   ├── AttackResult                           src/entity/result/AttackResult.ts
│   └── DefendResult                           src/entity/result/DefendResult.ts
└── OpposedTestResult                          src/entity/result/OpposedTestResult.ts
    └── CombatResult                           src/entity/result/CombatResult.ts
```

## Pipeline overview

A combat exchange flows through these stages:

```
1. Attacker selects strike mode
       ↓
2. MasteryLevelModifier.successTest() → AttackResult
   (d100 roll, success level, impact formula, aimed body part)
       ↓
3. Defender chooses defense type (block, counterstrike, dodge, ignore)
       ↓
4. MasteryLevelModifier.successTest() → DefendResult
   (d100 roll, success level, defense-specific mishaps)
       ↓
5. CombatResult compares attack vs. defense (opposed test resolution)
   (winner, margin, combined mishaps)
       ↓
6. Impact resolution: margin + impact formula + armor → final injury
   (hit location via BodyStructure, protection per ImpactAspect)
```

Non-combat tests (skill checks, attribute tests) use steps 1-2 only, producing a `SuccessTestResult` directly.

Impact resolution runs only when the landed strike has enabled impact, for both the attack and a counterstrike. Zero-damage techniques skip `ImpactResult` and retain their technique-specific follow-up. A fixed numeric impact creates a deterministic zero-dice roll; it consumes no random value. Dice formulas retain the normal `SimpleRoll` path. Counterstrike defense results use the `COUNTERSTRIKE` test type so their separate result card and follow-up identify the original defender as the initiator. Range measurement reads each token Logic’s owning TokenDocument, and chat attribution resolves the live speaker identities when preparing the message.

### Automated-combat invariants (enforced before step 1)

Automated combat checks these invariants up front and aborts (with a player-facing UI notification) on any violation — both participants must be combatants in the same active combat, the attacker must be the current combatant (it must be its turn), the attacker must not be incapacitated/defeated/dead, and the target must not be out of the fight (dead or vanquished/defeated). Enforcement points:

- **Turn gate:** `startAutomatedAttack` aborts when `outOfTurnAttackReason(getActiveCombat()?.combatant?.id, this.combatant?.id)` returns a reason — there is no active combat turn, or the attacker is not the current combatant. Only the current combatant may _start_ an automated attack; out-of-turn defenses (a counterstrike, a Tactical-Advantage follow-up) run through the `automated*Resume` path, not `startAutomatedAttack`, so the gate never blocks them.
- **Attacker status:** `startAutomatedAttack` (`src/document/combatant/logic/SohlCombatantLogic.ts`) aborts when `attackerBlockingStatus(this.data.statuses, this.data.isDefeated)` (matched against `ATTACK_BLOCKING_STATUSES`) returns a status. The attacker's combat membership is guaranteed by the entry point (`StrikeModeBase.automatedCombatStart` resolves the attacker via `fvttActiveCombatantForActor`; the tracker action is on the combatant itself).
- **Target validity:** `startAutomatedAttack` resolves the target to a combatant (`fvttActiveCombatantForActor(context.target.actorLogic?.actor)`) — aborting if it isn't one — then aborts when `targetInvalidStatus(...)` (matched against `TARGET_INVALID_STATUSES` = `dead` / `vanquished`) returns a status.
- **Incapacitated defender > Ignore-only:** `gateAutomatedDefenseButtons` (`src/document/chat/chat-card-gating.ts`), using `DEFENSE_DISABLING_STATUSES` + `hasAnyStatus`. Render-time gating removes Dodge/Block/Counterstrike for an incapacitated defender, leaving Ignore.

The status sets and predicates (`outOfTurnAttackReason`, `attackerBlockingStatus`, `targetInvalidStatus`, `hasAnyStatus`) are pure and unit-tested; the resolution/gating that consumes them is Foundry glue. The turn gate applies only to _starting_ an attack: automated and assisted combat can still be freely interleaved, and a defender's counterstrike (or a Tactical-Advantage follow-up) resolves within the attacker's exchange without waiting for the defender's own turn.

## Result classes in detail

### TestResult

Abstract base. Holds speaker identity, title, description, and the parent Logic reference. Defines the `evaluate()` contract.

- Created by test methods on modifiers or logic classes.
- `evaluate()` resolves the outcome — returns `true` if the result should be displayed.
- Results are **transient** — not persisted to the database.

### SuccessTestResult

The standard d100 roll-under mastery level test.

| Property                    | Type                        | Description                                           |
| --------------------------- | --------------------------- | ----------------------------------------------------- |
| `roll`                      | `SimpleRoll`                | The d100 roll                                         |
| `masteryLevelModifier`      | `MasteryLevelModifier`      | The ML modifier used for this test                    |
| `successLevel`              | `number`                    | How far above/below the target (positive = success)   |
| `isSuccess`                 | `boolean`                   | Whether the test passed                               |
| `isCritical`                | `boolean`                   | Whether a critical result occurred (last-digit match) |
| `mishaps`                   | `Set<string>`               | Fumble/stumble flags from critical failures           |
| `movement`                  | `SuccessTestResultMovement` | Tactical movement state after the test                |
| `resultText` / `resultDesc` | `string`                    | Descriptive output for chat display                   |

**Evaluation flow:**

1. Roll 1d100 (or reuse prior roll for fate).
2. Success level = constrained ML − roll.
3. Check critical success/failure against last-digit lists.
4. Compute value diamonds from description table.
5. Populate result text for chat.

**Chat output:** Renders via `templates/chat/standard-test-card.hbs`.

**Prior test results:** When `context.scope.priorTestResult` is provided, the dialog redisplays for modifier adjustment but reuses the prior roll. This supports fate mechanics.

### OpposedTestResult

Two competing SuccessTestResults compared to determine a winner.

| Property                    | Type                | Description                                                    |
| --------------------------- | ------------------- | -------------------------------------------------------------- |
| `sourceTestResult`          | `SuccessTestResult` | Initiating actor's test                                        |
| `targetTestResult`          | `SuccessTestResult` | Responding actor's test                                        |
| `breakTies`                 | `boolean`           | Whether a tie is settled rather than reported                  |
| `tieBreak`                  | `number`            | Which side a tie was awarded to (`SOURCE` / `NONE` / `TARGET`) |
| `tieBreakReason`            | `string`            | Which rule settled it (`roll` / `ml` / `rolloff`)              |
| `sourceWins` / `targetWins` | `boolean`           | Outcome flags                                                  |
| `isTied` / `bothFail`       | `boolean`           | Edge case flags                                                |
| `isTieBroken`               | `boolean`           | The contest tied, and `tieBreak` then settled it               |
| `victoryStars`              | `number`            | Margin in Victory Stars; `1` for a broken tie, `0` for a tie   |

Winner and margin are compared on the **raw** (unclamped) success levels
(`SuccessTestResult.rawSuccessLevel`), so a `successLevelMod` that pushes a level
past the four-point scale widens the margin with it — the Victory Star count has no
ceiling. `CombatResult.margin` is separate and still normalized (−3..+3).

**Two-phase execution:**

1. `opposedTestStart()` — source rolls (its pre-roll dialog offers **Break Ties**), result posted to chat with "respond" button.
2. `opposedTestResume()` — target rolls, opposed outcome evaluated (settling a tie when asked) and posted.

**Chat output:** Renders via `templates/chat/opposed-request-card.hbs` (phase 1) and `templates/chat/opposed-result-card.hbs` (phase 2).

### AttackResult

The attacker's side of a combat exchange.

| Property              | Type                          | Description                                                                                    |
| --------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------- |
| `combatant`           | `SohlCombatantLogic`          | The attacking combatant                                                                        |
| `mode`                | `StrikeModeBase \| undefined` | The strike mode used for this attack                                                           |
| `impact`              | `ImpactModifier`              | The impact formula/capability for this attack; not rolled until the blow lands                 |
| `label`               | `string`                      | Label shown on the chat card                                                                   |
| `aimBodyPartCode`     | `string`                      | The targeted body part shortcode (read-through to `impact`)                                    |
| `spread`              | `number`                      | Strike spread governing hit-location scatter from `aimBodyPartCode` (read-through to `impact`) |
| `fateSkillCode`       | `string \| null`              | Shortcode of the skill a Fate reroll is tested against; `null` for an untrained strike         |
| `situationalModifier` | `number`                      | Player-entered attack modifier                                                                 |

**Evaluation:** Rolls the attack, checks for attack-specific mishaps (fumble, stumble, or missile misfire on a critical failure), and disables `impact` on a miss. Impact is not rolled here — only when the blow lands, in `CombatResult`.

### DefendResult

The defender's side of a combat exchange.

| Property    | Type                           | Description                                                         |
| ----------- | ------------------------------ | ------------------------------------------------------------------- |
| `combatant` | `SohlCombatantLogic`           | The defending combatant                                             |
| `mode`      | `MeleeStrikeMode \| undefined` | The strike mode used for this defense (block or counterstrike only) |
| `label`     | `string`                       | Label shown on the chat card                                        |

A player-entered defense modifier is folded into `masteryLevelModifier` as a
`PLAYER` delta at construction; `DefendResult` has no `situationalModifier`
getter to read it back.

**Evaluation:** Rolls the defense (block, counterstrike, or dodge), checks for defense-specific mishaps (stumble or fumble on a critical failure).

### CombatResult

The full combat exchange — composes AttackResult + DefendResult via opposed test resolution.

| Property                   | Type                                 | Description                                                                                    |
| -------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `attackResult`             | `AttackResult`                       | The attacker's result                                                                          |
| `defendResult`             | `AttackResult \| DefendResult`       | The defender's response; `AttackResult` on a counterstrike, `DefendResult` on a block or dodge |
| `margin`                   | `number`                             | Victory score `VS` (see below)                                                                 |
| `tacticalAdvantages`       | `{ side, count }`                    | TAs awarded by the exchange                                                                    |
| `weaponDamageSide`         | `"attacker" \| "defender" \| "none"` | Whose blocking weapon receives a damage offer                                                  |
| `weaponDamageItemUuid`     | `string`                             | Exact blocking Item UUID, used as the owner-acceptance handler                                 |
| `blockedImpact`            | `ImpactResult \| undefined`          | Observed blocked-blow impact, separate from landed impact; absent without a usable formula     |
| `blockingLimbLocationCode` | `string`                             | Hit location a limb block lands on when the block ties; `""` otherwise                         |
| `attackerImpact`           | `ImpactResult \| undefined`          | Impact rolled for the attacker, when it lands a blow                                           |
| `cxImpact`                 | `ImpactResult \| undefined`          | Impact rolled for the counterstriker, when it lands a blow                                     |

**Determines** (via `opposedTestEvaluate()`):

- Who lands a blow — the derived getters `attackerLandsBlow` /
  `defenderLandsBlow` (the defender only via Counterstrike). "Lands a blow" means
  _connected_; the blow may still be fully absorbed by armor during impact
  resolution, so it does not by itself imply damage.
- The **victory score** `VS = attacker.normSuccessLevel − defender.normSuccessLevel`.
  This is the **raw level difference**, deliberately _not_ the inherited
  `sourceWins`/`isTied` getters — those carve out a "both failed" case, whereas
  the SoHL combat tables resolve every exchange by relative margin (a less-bad
  failure still beats a worse one). Winning the exchange is not the same as
  landing a blow: a failed attack takes the margin, and any Tactical Advantages
  with it, without connecting.
- Tactical Advantages and the owner-accepted blocking-weapon damage offer.

Per-defense outcome. Every attacker cell is additionally conditional on
`attackResult.isSuccess` — **a failed attack never lands**, however badly the
defense blundered:

| Defense       | Attacker delivers                                         | Defender delivers          | Notes                                                          |
| ------------- | --------------------------------------------------------- | -------------------------- | -------------------------------------------------------------- |
| Block         | `VS > 0`                                                  | never                      | a tie wards the blow, and sets `weaponDamageSide = "defender"` |
| Limb Block    | `VS >= 0`                                                 | never                      | a tie lands on the blocking limb; no weapon-damage offer       |
| Counterstrike | `VS >= 0`                                                 | when its own roll succeeds | both blows may land                                            |
| Dodge         | `VS > 0`, or tie with a lower dodge roll than attack roll | never                      |                                                                |
| Ignore        | always                                                    | never                      | no defender contest                                            |

A block need only **tie** to ward the blow. A successful tied weapon block rolls
one opposing `blockedImpact` through the existing impact helper and records the
blocking item's `weaponDamageItemUuid`. The card offers `applyDamage` to that
item's owner. This impact never becomes `attackerImpact` or an injury button;
a failed tie, a limb block, or an unavailable impact formula creates no offer. A dodge must **win outright**; its
tie goes to the ordinary tiebreak, which the higher roll takes.

Tactical Advantages: the winner of a `|VS| >= 2` exchange earns `|VS| − 1` TAs
(attacker on `VS >= 2`, defender on `VS <= -2`).

### Limb Block {#limb-block}

A block made with a forearm, a shin or a shoulder is marked by the `limbBlock`
trait on the blocking strike mode, which is what
{@link sohl.entity.result.CombatResult.isLimbBlock} reads — so a creature whose
own anatomy gives it an equivalent declares it the same way, with no code change.
It differs from an ordinary block in three places, all in `CombatResult`:

- **It wards only on a clear victory.** `attackerLandsBlow` takes `VS >= 0`, and
  the tie is settled by the level difference alone — it is never sent to the
  tiebreak.
- **A tie lands on the raised limb.** `limbBlockStrikesLimb` is that case, and
  `blockingLimbLocationCode` names the struck location: the limbs the technique
  is performed with are the body-part roles its governing skill lists in
  `impairedByRoles`, one of those parts is drawn by its selection weight, and a
  location within it follows. The code rides the attack-result card's injury
  button as `bodyLocationCode`, so the injury stage uses it rather than drawing
  again — and the limb's own armor is then the armor that answers the blow.
- **Two points come off the impact**, as a named `LmbBlk` delta so the damage
  card shows where they went. The ward is subtracted before armor, which is the
  same arithmetic as subtracting it after.

No limb block offers gear damage: there is no blocking weapon.

**Does NOT determine:** Final damage — that is computed by the impact resolution
stage (`src/entity/body/injury-resolution.ts`) using the attack's pre-defense
damage, the aspect, and the target's armor/body-location protection.

### Strength and impact

A strike mode's impact is **not** a constant property of the weapon. The
wielder's Strength Impact Modifier is folded in during the **finalize** phase, by
{@link sohl.entity.strikemode.applyStrengthImpact} via the document-layer wiring
in `src/document/item/logic/wielderStrength.ts`, which both
{@link sohl.document.item.logic.WeaponGearLogic} and
{@link sohl.document.item.logic.SkillLogic} (for combat techniques) call.

Finalize, not evaluate: the rule reads the wielder's Strength attribute across
documents, and attribute scores only settle once every sibling item has
evaluated — the same cross-item read the governing mastery-level wiring makes.
Because it lands there rather than at attack time, the sheet and the attack card
agree, and every contribution arrives as a **named delta** (`StrImp`, `OffHnd`,
`Thrwn`) so the impact breakdown stays auditable.

The rule itself
({@link sohl.entity.strikemode.strengthImpactModifier}) is a closed form rather
than the published lookup table, so it extends without bound in both directions:
`floor((STR − 10) / 2)` at STR ≥ 5, and the steeper `2 × STR − 12` below it. It
applies to melee modes and thrown weapons only — a launcher firing separate
ammunition is excluded, as is anything carrying the `noStrMod` trait.

Off-hand determination runs through
{@link sohl.entity.body.isOffSideLimb}; see
[[doc-bodystructure#laterality-and-dominance|Body Structure > Laterality and dominance]].

### Shield Mod {#shield-mod}

A shield's `shieldMod` trait is a **wielder-level** bonus, so it is applied in the
same **finalize** phase and for the same reason: the shield granting it is a
different document from the weapon blocking with it, and a sibling item's grip is
only settled once every item has evaluated.

The rule is {@link sohl.entity.strikemode.applyShieldDefenseBonus}; the
document-layer wiring is `src/document/item/logic/heldShield.ts`, called by both
{@link sohl.document.item.logic.WeaponGearLogic} and
{@link sohl.document.item.logic.SkillLogic}. It reaches three beneficiaries,
each as a named `Shld` delta:

| Beneficiary             | Where the delta lands                      |
| ----------------------- | ------------------------------------------ |
| Every **Block**         | each melee strike mode's `defense.block`   |
| The wielder's **Dodge** | the Dodge skill's own `masteryLevel`       |
| A **Press**             | the Press technique's strike-mode `attack` |

{@link sohl.document.item.logic.heldShieldMod} supplies the value: the
**highest** `shieldMod` among the strike modes of weapons with at least one limb
gripping them, so two shields grant the better and a stowed one grants nothing.
Re-application restates rather than stacks, and a value of `0` removes the delta,
which is what stowing the shield does within one preparation cycle.

There is no shield subtype; a non-zero `shieldMod` is what identifies a shield,
which is what {@link sohl.entity.strikemode.isShieldStrikeMode} answers.

### The Impact Tactical Advantage value {#impact-tactical-advantage-value}

{@link sohl.entity.strikemode.impactTacticalAdvantageValue} resolves what one
Tactical Advantage spent on Impact is worth behind a strike mode: the `impTA`
trait where it states one, else {@link sohl.entity.strikemode.IMPACT_TA_DEFAULT}
keyed by the mode's declared aspect ({@link sohl.entity.strikemode.StrikeModeBase.aspect}).
An explicitly authored `impTA: 0` means no Impact bonus; only an absent value
uses the aspect default. A mode with no aspect and no `impTA` has no value.

The value is exposed as `StrikeModeBase.impactTA` for the strike-mode ledgers and
carried onto the attack-result card beside the Tactical Advantage count, so the
count and its worth arrive together.

The attacking controller may choose **Spend Impact TAs** on a landed damage
result. The dialog defaults to zero and can be canceled. The count displayed
by the exchange is information, not a spending instruction; referee-granted
advantages can also be included. The action validates the source combatant,
mode owner and original controller, then replaces the named `ImpTA` contribution
and posts an adjusted impact card. The saved impact supplies the authoritative
dice and aspect even after a mode edit. Recorded dice, aimed zone and a limb-block
location remain unchanged. **Calculate Injury** on that card remains addressed
to the affected actor's owner. No remote actor or inventory is mutated.

Repeated choices replace the contribution rather than stacking it or drawing
new dice. {@link sohl.entity.strikemode.impactTacticalAdvantageBonus} performs
`N × value`; zero means none. Action, Precision and Setup remain player/referee
choices with no automatic allocation or new spending machinery.

### How a successful attack resolves {#how-an-attack-resolves}

A strike mode says **how the attack is made**; where its outcome comes from is a
separate axis, with four values already in content and orthogonal to
melee/missile (a grab is melee, a thrown net is missile):

| Resolution kind     | Where the outcome comes from | Modes                          |
| ------------------- | ---------------------------- | ------------------------------ |
| impact              | the mode's own dice          | nearly all of them             |
| projectile-supplied | the ammunition               | bows, crossbows, siege engines |
| trial               | a Strength Trial             | Grab, Hold, Press, Trip        |
| envelop             | an owner-confirmed condition | the Net                        |

An impact-free mode is therefore ordinary rather than anomalous — a longbow has
no impact of its own either. The axis has no schema field: the trait that gates
the technique is the discriminator, and a parallel field would state the same
thing twice.

### The Strength Trial {#strength-trial}

{@link sohl.entity.strikemode.resolveStrengthTrial} settles the contest an
attack resolves through: both combatants roll
{@link sohl.entity.strikemode.STRENGTH_TRIAL_DIE} and add their Strength, the
higher total wins, and {@link sohl.entity.strikemode.StrengthTrialOutcome.margin}
carries how decisively. A tie is a **loss for the initiator**, who had to win it,
and a loss produces no effect at all rather than a reduced one.

It is neither a d100 test nor an {@link sohl.entity.result.OpposedTestResult}:
"test" is the d100 family and "contest" the term of art for the d100 opposed
outcome, whose margin is Victory Stars. The Trial has its own name because it is
its own mechanic, and because its margin is on its own scale.

**The die is fixed for every creature.** It models chance in the moment —
footing, leverage, timing — which does not grow with mass, and size is already
the `+ Strength` term. A scaled die would also wreck the margin, which is a
mechanical output compared on one scale from a mouse to a dragon. It follows that
a Strength gap of {@link sohl.entity.strikemode.STRENGTH_TRIAL_SETTLED_BY} cannot
be overturned, the widest swing two dice can produce being one less;
{@link sohl.entity.strikemode.strengthTrialIsSettledByStrength} answers that
directly.

{@link sohl.entity.strikemode.strengthTrialModifiers} assembles the initiator's
side of a Grab or a Hold as
**named deltas** so the arithmetic reads back: the mode's Impact Tactical
Advantage value per advantage spent, then
{@link sohl.entity.strikemode.ONE_HANDED_TRIAL_MODIFIER} for one hand on the
target and {@link sohl.entity.strikemode.OFF_HANDED_TRIAL_MODIFIER} when
that hand is the off one. A contribution worth nothing is left out rather than
added as a zero. The Impact TA term is **not a technique constant** — it is
{@link sohl.entity.strikemode.impactTacticalAdvantageValue}; Grab and Hold each
explicitly author their approved Strength Trial value of 3.
Each delta is labeled from the shared `SOHL.INFO.*` delta namespace, so the
off-hand cost on a Trial reads as the off-hand reduction on an impact breakdown
does.

**Nothing here rolls a die or spends an advantage.** The Trial is two-party, so
each side is rolled by its own combatant's controlling player, and the spend is
the player's decision and the referee's award. Every function takes the dice and
the spend as arguments and answers only the arithmetic — the same shape, and for
the same reason, as the Impact Tactical Advantage bonus above.

### Strike-mode defense modifiers {#strike-mode-defence-modifiers}

A melee strike mode's `defense.block.modifier` and
`defense.counterstrike.modifier` are folded into
{@link sohl.entity.strikemode.MeleeStrikeMode}'s constructor, as the `BlkMod` and
`CtrMod` deltas on the mode's `defense.block` /
`defense.counterstrike` {@link sohl.entity.modifier.CombatModifier}s. The
defender's automated-combat resume clones the relevant one as the
{@link sohl.entity.result.DefendResult}'s mastery-level modifier, so the authored
number reaches the defense roll with its name intact.

Content authors them in exactly that nested shape, which is the shape the
DataModel declares — `MeleeStrikeMode.schemaFields()`. The strike-mode list is
emitted verbatim by the pack pipeline, so the schema is the only statement of a
strike mode's shape, and Foundry drops any key it does not declare.
`tests/content/strike-mode-shape.test.ts` derives the allowed key set from those
schemas at runtime and fails a note that spells one differently.

### Weapon category and impact aspect {#weapon-category-and-impact-aspect}

Every strike mode may state a `weaponCategory` from the closed
{@link sohl.utils.WEAPON_CATEGORY} set: the weapon families (axe, bow, club,
crossbow, flail, knife, net, polearm, shield, siege, sling, sword, thrown, whip)
and one family per combat technique (punch, kick, headbutt, bite, grab, hold,
press, trip, limbblock, claw, talon, tail, gore, sting, constrict, breath,
trample). The field is nullable and initially `null`, meaning the mode states
none; {@link sohl.entity.strikemode.StrikeModeBase.weaponCategory} carries it as
`undefined` in that case.

Weapon gear states its own family in `weaponCategory`, from the same closed set,
nullable and initially `null`. A note authors it at `sohl.system.weaponCategory`:

```yaml
sohl:
  system:
    weaponCategory: sword
```

A strike mode of the weapon that states no category of its own belongs to the
weapon's: {@link sohl.entity.strikemode.resolveWeaponCategory} takes
`mode.weaponCategory ?? weapon.weaponCategory`, and
{@link sohl.document.item.logic.WeaponGearLogic.weaponCategory} exposes the
weapon's side. A combat technique carries no category beside its strike mode's,
so its mode states one.

`impactBase.aspect` is nullable too. A mode that does no damage, such as Grab or
Hold, states `null`, and
{@link sohl.entity.strikemode.StrikeModeBase.aspect} is then `undefined`. The
mode's `impact` modifier still carries an aspect for its arithmetic, so code
that asks what aspect a mode has reads `aspect`, never `impact.aspectType`: the
attack card shows no aspect for such a mode, and its Impact Tactical Advantage
value comes from `impTA` alone. The strike-mode editor offers _None_ for both
fields and stores it as `null`.

That guard stops at `traits`, which is an `ObjectField` and declares no keys at
all, so a trait authored there compiles into the pack and reaches whatever reader
exists — or none. `tests/build/authored-traits-are-read.test.ts` closes that seam:
it derives the authored trait names from the content and the ones `src/`
dereferences, and fails a trait that has neither a reader nor an entry in its
`AWAITING_A_RULE` ratchet. A trait leaves that ratchet when its rule lands, and
one that gains a reader while still listed fails too, so the set can only shrink.

### Combat maneuvers {#combat-maneuvers}

A **combat maneuver** is a way of using a strike mode that a skill teaches: the
martial art or specialized training that holds it. It has no meaning on its own
and is not an item. A skill lists its maneuvers in `combatManeuvers`, an array
whose element schema is
{@link sohl.entity.strikemode.combatManeuverSchemaFields} and whose persisted
shape is {@link sohl.entity.strikemode.CombatManeuverData}. Any skill subtype may
carry the list, and it is empty by default.

A maneuver applies to a strike mode when **both** of these hold:

- its `weaponCategory` list contains the strike mode's weapon category;
- its `aspects` list contains the strike mode's impact aspect, with `null`
  standing for a mode that does no damage, or `aspects` is empty, which matches
  every aspect.

The strike mode's category is the one {@link sohl.entity.strikemode.resolveWeaponCategory}
gives, so a weapon's mode that states none matches by the weapon's. An empty
`weaponCategory` list contains no category and matches no mode; the content
build refuses one, and the runtime schema's empty default therefore offers
nothing. A mode with no category at all matches no maneuver. An empty `aspects`
list matches every mode, one that does no damage included.

Using a maneuver is the player's choice for each test, and the plain strike mode
is always the alternative. Nothing selects a maneuver for the player.

| Key                     | Shape                                            | Default | Meaning                                                                              |
| ----------------------- | ------------------------------------------------ | ------- | ------------------------------------------------------------------------------------ |
| `shortcode`             | shortcode, unique among the skill's maneuvers    | —       | Identifies the maneuver. Required.                                                   |
| `name`                  | non-blank text                                   | —       | Display name. Required.                                                              |
| `weaponCategory`        | non-empty list of weapon categories              | —       | The categories of the strike modes it applies to. Required.                          |
| `aspects`               | list of impact aspects or `null`                 | `[]`    | The aspects of the strike modes it applies to; empty is every aspect.                |
| `traits`                | map                                              | `{}`    | Rules no number expresses, each read by code.                                        |
| `addlTAs`               | `impact`, `action`, `setup`, `precision`: counts | all `0` | Extra Tactical Advantages earned on any winning exchange made with the maneuver.     |
| `impact.modifier`       | whole number                                     | `0`     | Adjustment to the strike mode's impact.                                              |
| `spread.modifier`       | number                                           | `0`     | Adjustment to the strike mode's spread; negative is tighter placement.               |
| `attack`                | `disabled`, `modifier`, `successLevelMod`        | off, 0  | Adjustments to an attack made with it; `disabled` refuses the attack.                |
| `defense.block`         | `disabled`, `modifier`, `successLevelMod`        | off, 0  | Adjustments to a block made with it.                                                 |
| `defense.counterstrike` | `disabled`, `modifier`, `successLevelMod`        | off, 0  | Adjustments to a counterstrike made with it. A missile strike mode takes no defense. |

A note authors the list under `sohl.system.combatManeuvers`. An unarmed art
teaching a sweep, which applies to a trip and does no damage, and a guard that
applies to a limb block and blocks better but cannot attack:

```yaml
sohl:
  system:
    combatManeuvers:
      - shortcode: sweep
        name: Sweep
        weaponCategory: [trip]
        aspects: [null]
      - shortcode: deflection
        name: Deflection
        weaponCategory: [limbblock]
        aspects: [null]
        attack: { disabled: true }
        defense:
          block: { modifier: 10 }
```

The content build refuses a block that departs from this shape, with a finding
at the authored line: a list that is not a list of maps, a missing required key,
an empty or unknown weapon category, an unknown aspect, a value of the wrong
kind, a repeated shortcode, or any key the shape does not declare, at every depth
but `traits`. The check is `combatManeuverFindings` in
`src/entity/strikemode/combat-maneuver-shape.mjs`, which `utils/item-builders.mjs`
attaches to the skill's `combatManeuvers` field.
`tests/domain/strikemode/combatManeuver.test.ts` holds that module's shape and
closed lists equal to the runtime schema and to
{@link sohl.utils.WEAPON_CATEGORY} and {@link sohl.utils.IMPACT_ASPECT}. At
runtime the schema refuses an unknown category or aspect, a malformed shortcode
and a repeated one. A maneuver's `traits` fall under the same
`authored-traits-are-read` guard as a strike mode's.

#### Offering and applying a maneuver {#combat-maneuver-offer}

`src/entity/strikemode/combatManeuverOffer.ts` holds the Foundry-free part of
using a maneuver in a test. It has two halves, and the player's choice sits
between them: the first lists what may be chosen, the second applies what was.

**The offer.**
{@link sohl.entity.strikemode.offeredCombatManeuvers}`(facts, testKind, sources)`
returns every maneuver the sources teach that matches the strike mode and is not
`disabled` for the test kind (`"attack"`, `"block"` or `"counterstrike"`), each
as an {@link sohl.entity.strikemode.OfferedCombatManeuver} carrying the teaching
skill's shortcode and name, the test kind and the maneuver. The player's choice
is a {@link sohl.entity.strikemode.ChosenCombatManeuver}: the maneuver, the test
kind and the teaching skill's shortcode. A missile mode is
offered nothing for a block or a counterstrike. The list is in skill order, then
in each skill's list order, and it marks none as a default: two maneuvers that
match the same mode, as Lock and Choke both match a Hold, are both offered.
{@link sohl.entity.strikemode.strikeModeOfferedCombatManeuvers}`(mode, testKind)`
composes it for a live strike mode: the facts come from
{@link sohl.entity.strikemode.combatManeuverModeFacts}, and the sources from
{@link sohl.entity.strikemode.combatManeuverSources} over the owning actor's
skills.

**The application.** A test made with a maneuver is made against the skill that
teaches it, not the skill that governs the strike mode.
{@link sohl.entity.strikemode.testWithCombatManeuver}`(target, test)` takes a
{@link sohl.entity.strikemode.CombatManeuverTest}: the choice, the teaching
skill's mastery level (`teaching`) and the mastery level that governs the strike
mode in a plain test (`governing`, absent when none does). The caller resolves
both from the actor, the first from the choice's `skillCode` and the second as
the mode's owner does in `finalize`. The step works on the test's own copy of
the modifiers, never a strike mode's, since the choice holds for one test, in
two parts:

1. {@link sohl.entity.strikemode.rebaseGoverningMasteryLevel} moves the copy
   from `governing` to `teaching`. It removes the deltas the governing mastery
   level contributed and lifts a disabled state that the governing skill alone
   caused, then folds the teaching mastery level in through
   {@link sohl.entity.strikemode.applyGoverningToModifier}, the step
   {@link sohl.entity.strikemode.applyGoverningMasteryLevel} applies to a live
   mode. The mode's own `AtkMod`, `BlkMod` or `CtrMod` and any situational
   delta, such as the prone penalty, stay as separate deltas. A disabled
   teaching skill disables the test.

   A reason the strike mode itself cannot be used keeps the test disabled.
   {@link sohl.entity.strikemode.isDisabledByGoverning} tells the two apart:
   the governing fold copies the governing reason key and names no Active
   Effect, and it never replaces a reason the modifier already carries. An
   Active Effect that disables the mode names its effect, even when its reason
   key matches the governing skill's, and a destroyed weapon writes
   `SOHL.WeaponGear.destroyed` over a disabled governing skill's reason. So a
   maneuver taught by an enabled skill never makes a destroyed weapon, or a
   mode an effect has disabled, usable.

2. {@link sohl.entity.strikemode.applyCombatManeuver}`(target, chosen)` folds
   the maneuver's adjustments in. Each is a delta of its own beside the strike
   mode's, named for the maneuver, so the breakdown shows both:

| Maneuver field                    | Test                  | Effect on the test                                             |
| --------------------------------- | --------------------- | -------------------------------------------------------------- |
| `attack.modifier`                 | attack                | `TchAtk` delta on the mastery level, beside `AtkMod`           |
| `defense.block.modifier`          | block                 | `TchBlk` delta on the mastery level, beside `BlkMod`           |
| `defense.counterstrike.modifier`  | counterstrike         | `TchCtr` delta on the mastery level, beside `CtrMod`           |
| the test kind's `successLevelMod` | that test             | `TchSL` success-level adjustment, labeled with the maneuver    |
| the test kind's `disabled`        | that test             | Disables the mastery level, keeping a reason already set       |
| `impact.modifier`                 | attack, counterstrike | `TchImp` delta on the impact                                   |
| `spread.modifier`                 | attack, counterstrike | Added to the spread, floored at `0`, by `combatManeuverSpread` |

A zero adjustment adds no delta. The success-level adjustment is kept apart
from the `successLevelMod` number that the test dialogs and `editModifiers`
show and set: it is an entry in the mastery level's `successLevelAdjustments`,
each a `{ name, abbrev, value }` carried through serialization and cloning. The
test's success level takes
{@link sohl.entity.modifier.MasteryLevelModifier.totalSuccessLevelMod}, the
dialog's number plus every adjustment, so a player who rewrites the dialog's
number leaves the maneuver's share alone. The breakdown shows each adjustment
as its own row, named "Precision Strike (success level)": the mastery level's
`chatHtml` adds the rows after its deltas, and the attack-result card adds them
to the side's adjustment table.

{@link sohl.document.combatant.logic.buildAttackResult} takes a test as its
optional `maneuver` input, of kind `"attack"` or `"counterstrike"`, applies it
to the result's cloned modifiers and spread, and records the choice on the
result's `combatManeuver`. A block result's mastery level comes from
{@link sohl.document.combatant.logic.buildBlockMasteryLevel}, which copies the
blocking mode's block modifier and takes an optional `maneuver` of kind
`"block"` in the same way; the block path records the choice on the
`DefendResult`'s `combatManeuver`. Without one, either result is the plain
strike mode's. Both results carry the choice through serialization, so the
defender's client reads the attacker's.

**The player's choice.** The attack, counterstrike and block dialogs offer the
maneuvers. For each strike mode the dialog lists, the caller asks
{@link sohl.entity.strikemode.strikeModeOfferedCombatManeuvers} for the test
kind, and a mode offered at least one maneuver gets a Combat Maneuver select
({@link sohl.document.combatant.logic.buildCombatManeuverSelects}). Its first
option is "No maneuver", and it is the selected one: nothing else is ever
pre-selected, and a mode offered nothing gets no select. Only the selected
mode's select is shown, and the dialog's render hook
({@link sohl.document.combatant.logic.wireCombatManeuverSelects}) keeps it so
as the player changes the mode. On submit
{@link sohl.document.combatant.logic.readCombatManeuverChoice} reads the
selected mode's select alone, so a pick left on another mode is never used.
A skipped dialog (`context.skipDialog`) chooses no maneuver.

The executor then resolves the test with
{@link sohl.document.combatant.logic.combatManeuverTestFor}`(mode, chosen)`:
the teaching skill from the choice's `skillCode`, and the governing one as the
mode's owner resolves it in `finalize` (the mode's `assocSkillCode`, or a
combat technique's own mastery level). When the teaching skill is not on the
actor, the executor warns and cancels the test, since the player asked for
the maneuver.

The block dialog's source is fixed text. The strike-mode and maneuver names,
and the select labels, reach it as render data, never as template source.

**Extra Tactical Advantages.**
{@link sohl.entity.strikemode.combatManeuverTacticalAdvantages}`(maneuver, won)`
gives the maneuver's `addlTAs` counts on any win, a win too narrow to earn
Tactical Advantages by itself included, and all `0` otherwise. A Precision count
is earned whatever the maneuver's categories, melee ones included: Point Strike
spends one to choose the location within the part struck.

{@link sohl.entity.result.CombatResult.tallyTacticalAdvantages} adds them to
the exchange's tally when it resolves. The attacker wins on a positive margin
and the defender on a negative one, and the winner's recorded `combatManeuver`
supplies the counts. `tacticalAdvantages` keeps `count`, the margin's own
`|VS| − 1`, and adds `maneuver`: the maneuver's name and its counts by what they
are spent on. On a one-star win the side is the winner's with a `count` of `0`
whenever the maneuver earns any. A tie, a loss and a maneuver whose counts are
all `0` add nothing.

| Spent on  | Where it goes                                                               |
| --------- | --------------------------------------------------------------------------- |
| Impact    | Joins the margin's count in the Spend Impact TAs and Strength Trial offers  |
| Action    | Listed on the card; one additional Action, resolved by the GM at the table  |
| Setup     | Listed on the card; resolved by the GM at the table                         |
| Precision | Listed on the card; resolved by the GM at the table, on any weapon category |

The attack-result card names the maneuver each side chose, and lists the extra
advantages in a line of their own under the side's Tactical Advantages, so the
margin's count and the maneuver's stay apart. Both offers read the Impact
advantages a side may spend from
{@link sohl.document.actor.logic.impactTacticalAdvantages}: the margin's count
plus the maneuver's Impact count, for the winning side only.

### Injury resolution {#injury-resolution}

The impact stage is a Foundry-free module, shared by both combat modes and the
manual Add Injury flow:

- `resolveInjury(input)` — takes the hit location resolved upstream (an explicit
  `location` from a manual pick or Zone-Die aiming, or a weighted-random draw when
  none is given), subtracts the effective
  protection (`armorValue − armorReduction`, floored at 0), maps the effective
  impact to a level (≤0 none · 1–4 M1 · 5–9 S2 · 10–14 S3 · 15–19 G4 · 20+ G5),
  and derives the Shock Index, glancing blow, stumble/fumble, bleeding, and
  amputation. Armor value is the location's natural protection plus any worn
  armor folded on by `aggregateArmor()` during the lifecycle.
- `buildTraumaData(injury)` — the `system.*` shape for a new Trauma item.

## Chat card templates

| Template                   | Used by                     | Purpose                                 |
| -------------------------- | --------------------------- | --------------------------------------- |
| `standard-test-card.hbs`   | SuccessTestResult           | Standard test outcome                   |
| `opposed-request-card.hbs` | OpposedTestResult (phase 1) | "Respond to opposed test" prompt        |
| `opposed-result-card.hbs`  | OpposedTestResult (phase 2) | Final opposed outcome                   |
| `attack-card.hbs`          | AttackResult                | Attack-specific display                 |
| `attack-result-card.hbs`   | AttackResult                | Attack outcome details                  |
| `damage-card.hbs`          | `buildDamageCardData`       | Rolled impact + Calculate Injury button |
| `injury-card.hbs`          | `buildInjuryCardData`       | Resolved injury (level, shock, mishaps) |

## Extension guidance

- **New graded / special-result test — do _not_ subclass.** A test that rolls a
  d100 against a mastery level and reports a bespoke set of outcomes ("Keeps
  Footing" / "Stumbles" / "Drops It", a shock state, a fear reaction) is **not** a
  new class. Drive the one generic `MasteryLevelModifier.successTest(context)` and
  pass the outcome mapping as **data** in the action scope:
  `scope.resultDescTable` supplies the
  [[doc-resultdescriptiontables|result-description table]] (label / description / stars per rung),
  and an optional `scope.targetValueFunc` remaps the target when the test grades
  off something other than the raw mastery level. Follow-up **consent buttons** ride
  the same standard card — pass `buttons` to `SuccessTestResult.toChat` (see the
  [[doc-resultdescriptiontables#the-tochat-card-data-contract|card-data contract]]).
  This inherits impairment/fatigue gating, Fate eligibility, `priorTestResult`
  reconstruction, and card rendering for free; a subclass re-implements all of it
  and drifts. Worked example: `keepControlTable` + `BeingLogic.stumbleTest` /
  `fumbleTest`. See [[doc-extensionpoints#3-combat-tests-resolution-pipeline|Extension Points §3]].
- **Subclass `SuccessTestResult` only for genuinely different roll math** — a test
  whose evaluation is not "d100 ≤ constrained mastery level" (a different die, a
  multi-roll resolution, a non-threshold outcome). New result _text_ or a new
  follow-up _button_ is never a reason to subclass. When you do subclass, override
  `evaluate()` and keep `toChat()` payloads compatible.
- **New combat mechanic:** Extend `AttackResult`/`DefendResult` (or `SuccessTestResult`) for new test types, or `CombatResult` for new combat exchange patterns.
- **Custom modifiers:** Add deltas to the `MasteryLevelModifier` before `evaluate()` is called — don't modify the result after evaluation.
- **Keep `evaluate()` deterministic** from input state; avoid hidden side effects.
- **Keep `toChat()` payloads backward-compatible** for template and macro consumers.

# See Also

- [[doc-extensionpoints|Extension Points]]
- [[doc-modifiermodel|Modifier Model]]
- [[doc-bodystructure|Body Structure]].

## Weapon Heft

WeaponGearLogic.finalize applies weapon-owned Heft after Strength and grip resolve. applyWielderHeft uses the weapon’s effective Heft, heldBy and wielder dominance; positive shieldMod identifies shield weapons. It writes idempotent Heft deltas to melee attack/block/counterstrike and TwoHnd to qualifying swung impact. SkillLogic never calls this wiring, so combat techniques are excluded. Missile modes are excluded.

## Owner-addressed Strength Trials

A successful Grab or Hold exchange creates a target-owned `strengthTrialOffers`
record. Chat buttons carry only its id and target UUID; the handlers re-read live
participants and controller ownership before committing dice or effects. The
technique comes from the initiating strike mode
({@link sohl.entity.strikemode.strengthTrialTechnique}): a `hold` trait makes it a
Hold, a `take` trait a Grab, and a mode with neither is read by its `hold` or
`grab` weapon category. The initiator chooses only hands, target part and Impact
Tactical Advantages. Initiator dice persist in `strengthTrials` before the target
is invited. Settled results repost without rerolling. A Grab uses a target-owned
item subtree escrow and fixed destination ids; a Hold uses a marked Immobilized
Trauma and per-turn maintenance records.
Weapon Heft never applies to these technique trials.
