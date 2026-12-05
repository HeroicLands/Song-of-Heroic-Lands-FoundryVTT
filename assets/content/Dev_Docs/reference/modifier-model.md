---
shortcode: modifiermodel
name: {full: Modifier Model}
type: doc
subType: reference
tags: [dev-reference]
data: {pack: none}
sohl: {kbcat: devdocs}
---

# Modifier Model

> **Audience:** Developers changing target values, impact calculations, or test modifiers.

See also: [[doc-combatresolutionpipeline|Combat Resolution Pipeline]], [[doc-extensionpoints|Extension Points]].

## Core types

- `ValueDelta`: `src/entity/modifier/ValueDelta.ts`
- `ValueModifier`: `src/entity/modifier/ValueModifier.ts`
- `MasteryLevelModifier`: `src/entity/modifier/MasteryLevelModifier.ts`
- `CombatModifier`: `src/entity/modifier/CombatModifier.ts`
- `ImpactModifier`: `src/entity/modifier/ImpactModifier.ts`

## How ValueModifier works

A **ValueModifier** tracks a numeric value as a **base** plus **deltas** (modifiers), producing a fully auditable **effective** value.

### Effective value calculation

```
effective = base + deltas (applied in operator order)
modifier  = effective - base  (just the delta contribution)
```

The calculation runs lazily when `effective` is accessed:

1. Start with `base` (from `setBase()`, or 0 if never set).
2. Sort all `ValueDelta` entries by operator priority.
3. Apply in order:
   - **ADD** — add to running total
   - **MULTIPLY** — multiply running total
   - **UPGRADE** (floor) — enforce a minimum: `effective = max(effective, value)`
   - **DOWNGRADE** (ceiling) — enforce a maximum: `effective = min(effective, value)`
   - **OVERRIDE** — replace the computed value entirely
   - **CUSTOM** — delegate to a custom function
4. Round to 3 significant digits.

### Example

```typescript
const vm = new ValueModifier(logic); // (parent) shorthand for an empty modifier
vm.setBase(50); // base = 50
vm.add("SOHL.MOD.bonus", "bon", 10); // +10
vm.multiply("SOHL.MOD.penalty", "pen", 0.5); // ×0.5
// effective = (50 + 10) × 0.5 = 30
// modifier  = 30 - 50 = -20
```

### Disabled state

Setting `vm.disabled = "reason"` causes `effective` to always return 0, regardless of base or deltas. This distinguishes "value is zero due to modifiers" from "value is inapplicable" (e.g., a skill the character cannot use). Check `vm.disabled` (returns the reason string, or `""` if not disabled).

### Auditability

Every delta carries a `name` and `abbrev` identifying its source:

```typescript
vm.add("SOHL.MOD.fatigue", "FTG", -5);
vm.has("FTG"); // true
vm.get("FTG"); // the ValueDelta instance
vm.delete("FTG"); // removes it
```

The `deltas` array provides the full breakdown of all active modifications.

## Lifecycle

ValueModifiers are **ephemeral** — rebuilt from persisted data on every preparation cycle:

1. **initialize** — Logic creates the ValueModifier and calls `setBase()` with the persisted value.
2. **evaluate / finalize** — Active effects, cross-item dependencies, and other logic add deltas.
3. **Next cycle** — The ValueModifier is discarded and rebuilt from scratch.

Deltas are never persisted. To change the base value permanently, update the underlying DataModel field via `document.update()`.

## API reference

### Construction and base

| Method                                | Description                                                            |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `new ValueModifier(parent)`           | Shorthand: an empty modifier owned by `parent` (a Logic instance)      |
| `new ValueModifier(data, { parent })` | Create from persisted `data` with a parent Logic instance (required)   |
| `setBase(value)`                      | Set the base value (number or undefined). Returns `this` for chaining. |
| `base`                                | Get the current base value (0 if unset)                                |
| `hasBase`                             | Whether a base has been explicitly set                                 |
| `effective`                           | The computed value: base + deltas                                      |
| `modifier`                            | Just the delta contribution: `effective - base`                        |

### Delta manipulation

| Method                          | Description                     |
| ------------------------------- | ------------------------------- |
| `add(name, abbrev, value)`      | Add an additive delta           |
| `multiply(name, abbrev, value)` | Add a multiplicative delta      |
| `set(name, abbrev, value)`      | Add an override delta           |
| `floor(name, abbrev, value)`    | Add an upgrade (minimum) delta  |
| `ceiling(name, abbrev, value)`  | Add a downgrade (maximum) delta |
| `get(abbrev)`                   | Get a delta by abbrev           |
| `has(abbrev)`                   | Check if a delta exists         |
| `delete(abbrev)`                | Remove a delta by abbrev        |

### State

| Property   | Description                                                             |
| ---------- | ----------------------------------------------------------------------- |
| `disabled` | Get/set disabled reason. Set to a string to disable, `false` to enable. |
| `empty`    | Whether there are no deltas                                             |
| `parent`   | The owning Logic instance                                               |

## MasteryLevelModifier

`MasteryLevelModifier` extends `ValueModifier` for the primary resolution mechanic in SoHL: mastery level tests (d100 roll-under against an effective mastery level).

### Test-specific properties

| Property               | Type                   | Description                                                      |
| ---------------------- | ---------------------- | ---------------------------------------------------------------- |
| `minTarget`            | `number`               | Minimum allowed effective ML for tests                           |
| `maxTarget`            | `number`               | Maximum allowed effective ML for tests                           |
| `constrainedEffective` | `number`               | Effective ML clamped to min/max range                            |
| `successLevelMod`      | `number`               | Flat offset applied to the success level after rolling           |
| `critFailureDigits`    | `number[]`             | Last-digit values that trigger critical failure (e.g., `[0, 5]`) |
| `critSuccessDigits`    | `number[]`             | Last-digit values that trigger critical success                  |
| `testDescTable`        | `LimitedDescription[]` | Maps success levels to labels and star ratings for chat          |
| `svTable`              | `LimitedDescription[]` | Maps success levels to success value results                     |

### Test methods

| Method                       | Returns                              | Description                                                                                                                                 |
| ---------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `successTest(context)`       | `SuccessTestResult \| null \| false` | Standard d100 test. Shows dialog for situational modifiers, rolls, evaluates, posts to chat. Returns `null` if cancelled, `false` on error. |
| `successValueTest(context)`  | `SuccessTestResult \| null \| false` | Like `successTest` but produces a quality-of-result value rather than just pass/fail.                                                       |
| `opposedTestStart(context)`  | `OpposedTestResult \| null`          | Starts an opposed test: performs the source actor's success test, creates an `OpposedTestResult` awaiting the target's response.            |
| `opposedTestResume(context)` | `OpposedTestResult \| null \| false` | Completes an opposed test: performs the target's success test and evaluates the opposed outcome.                                            |

### Prior test results

All test methods accept a `priorTestResult` in `context.scope`. When provided, the dialog redisplays for modifier adjustment but reuses the prior roll — the dice are not re-rolled. This supports mechanics like fate points that modify an already-rolled test.

### Fate (post-roll success-level bump)

Fate is the canonical `priorTestResult` consumer, and a worked example of a
mechanic that adds no bespoke test type. A player spends a Fate Point **after** a
test is rolled to raise its **stored success level** — the die is never re-rolled,
and the change sits _below_ the [[doc-resultdescriptiontables|`resultDescTable`]]
mapping, so it applies to **any** success test (skill, attribute, or combat) for
free. The pieces, all on `SkillLogic`:

- **Where points live.** Fate Points are not a scalar — they are **charges on
  `fate`-subtype Mystery items**. {@link sohl.document.item.logic.SkillLogic.availableFate | `availableFate`}
  resolves the eligible, still-charged Mysteries for a skill — a **general** point
  (`assocSkillCode` null) or one **specific** to that skill's shortcode; an
  infinite charge (`charges.value` disabled) is honored and never decremented. The
  Fate offer is gated on this set being non-empty.
- **The Fate Test.** {@link sohl.document.item.logic.SkillLogic.fateMasteryLevel | `fateMasteryLevel`}
  is a `MasteryLevelModifier` seeded at **base 50 + floor(Aura EML ÷ 2)**, gated by the
  `optionFate` world setting (`everyone` / `pconly` / off) and disabled when the
  actor has no Aura. {@link sohl.document.item.logic.SkillLogic.fateTest | `fateTest`}
  rolls it as its own success test (resolved by `getFateDescTable`, `canFate:
false` so a Fate roll can't itself be fated) — the generic `successTest` path
  again, not a subclass.
- **Rung > (consume, delta).** The matched **rung** drives the outcome (never
  `isSuccess`): CF > lose a point, +0; MF > keep, +0; MS > spend, +1; CS > the
  player's **spend (+2) / keep (+1)** choice. A consumed point is decremented from
  one eligible Mystery (the player picks when more than one qualifies, pre-selecting
  the most-restricted so general points are preserved).
- **Applying it.** On a nonzero delta the original result's success level is bumped
  and its card **re-posted** (`toChat({ canFate: false })`) — the description table
  re-resolves against the new level with no frozen copy to reconcile. The original
  rides on the card's Fate button as a serialized `priorTestResult`, revived on
  click.

Player-facing rule: [[doc-fatepnts|Fate Points]] in the rules (source: `assets/content/Rules/Resolution/Fate_Points.md`).

## CombatModifier

`CombatModifier` extends `MasteryLevelModifier` with no additional properties or methods. Its purpose is **type discrimination**: combat-specific modifiers (attack rolls, defense rolls, combat technique tests) can be identified and filtered separately from general mastery level modifiers.

Created by the combat-technique `SkillLogic` for each strike mode's attack and defense modifiers:

```typescript
this.defense = {
  block: new CombatModifier(this), // (parent) shorthand
  counterstrike: new CombatModifier(this),
};
```

## ImpactModifier

`ImpactModifier` extends `ValueModifier` for damage/impact calculation — the harm delivered by an attack before defenses are applied.

### Impact components

An impact has three parts:

1. **Dice** — a `SimpleRoll` defining the random component (e.g., 2d6 for a broadsword)
2. **Modifier** — the ValueModifier base + deltas (strength bonus, weapon quality, etc.)
3. **Aspect** — the damage type (`ImpactAspect`): blunt, edged, piercing, or fire

### Key properties

| Property      | Type           | Description                                            |
| ------------- | -------------- | ------------------------------------------------------ |
| `numDice`     | `number`       | Number of impact dice                                  |
| `die`         | `number`       | Die faces (e.g., 6 for d6)                             |
| `diceFormula` | `string`       | Human-readable formula, e.g. `"2d6+3"`                 |
| `label`       | `string`       | Formula with aspect suffix, e.g. `"2d6+3e"` (edged)    |
| `aspect`      | `ImpactAspect` | Damage type — determines which protection values apply |

### Methods

| Method       | Returns  | Description                                                               |
| ------------ | -------- | ------------------------------------------------------------------------- |
| `evaluate()` | `number` | Rolls the dice (if not already rolled) and returns the total impact value |

### Auto-disable

ImpactModifier is automatically disabled when both dice and effective modifier are zero (the strike deals no damage), in addition to the inherited explicit disabled state.

## Gear condition contributions

Weapons and armor add stable `GearQual` and `GearWear` deltas during item
finalization, using effective Quality and the shared condition API's wear.
The existing modifier operators still govern effects and overrides. Armor's
protection modifiers remain `ValueModifier` instances with a final nonnegative
bound; destroyed tracked armor exposes zero protection after every effect.
The armor-specific serialization kind preserves that bound through cloning
and JSON revival without changing generic modifiers.

`BeingLogic` aggregates worn armor in actor finalization, after every embedded
item has finalized. This follows the actor's existing preparation order:
actor evaluate, all item evaluate, all item finalize, actor finalize. Moving
only this aggregation prevents body locations from reading unfinished armor.

Destroyed weapons disable their attack, block and counterstrike modifiers,
which the assisted-combat choice collectors already filter. The shared direct
strike-mode executor also rejects destroyed weapons before choosing a mode.
Combat techniques retain their existing gates. Preparation changes no saved
condition, item contents, weight or value.

## Extension guidance

- Add new abbrev deltas rather than overloading existing abbrevs.
- Keep operator semantics stable globally.
- If a subsystem needs special math, subclass `ValueModifier` and keep conversions explicit.
- Keep chat/display formatting (`chatHtml`, the `deltaLabel` delta summary) aligned with mechanical behavior.

## Owner-directed field repair

{@link GearLogic.fieldRepair} runs an explicit repair of exactly one lost current
durability point. {@link GearLogic.canFieldRepair} derives availability from the
tracked pool, ownership, a finite nonnegative crafting time and the actor’s
producing skill resolved by `craftSkillCode`. It performs no persistence.

The action confirms 10% crafting time and zero materials, then calls
{@link SkillLogic.successValueTest} with a fresh scope. Craft secondary modifiers,
workshop bonuses and caller-supplied outcomes are absent. An SV of at least 1
opens the owner’s restoration confirmation. The executor checks the live item
identity, owner, producing skill, crafting time and condition after each awaited
interaction. Only accepted restoration updates `system.durabilityValue`, bounded
by the live maximum. Published Quality and durability modifiers retain their
identity and values. Labor is displayed without scheduling or advancing time.

## Owner-directed workshop repair

{@link GearLogic.workshopRepair} clones the producing skill's mastery modifier
and adds one named EML contribution per distinct required secondary skill.
The producer's unmodified Index and original modifier remain unchanged. The
routine uses {@link MasteryLevelModifier.successTest} with an internally authored
SV mapping: `primaryIndex + successLevel - 1 + 2`. The workshop bonus changes
Success Value directly, independently of success-level clamping.

An explicitly chosen rated Structure supplies the qualifier target. The owner
confirms the repair expense and allocates the actual result's diamonds before
qualifier dice are drawn. The restoration ladder is `[0, 1, 1, 2, 2, 3]`, indexed
by qualifier successes. The final owner confirmation displays the recorded dice
and bounded restoration. Only current durability is persisted.

The original local test and allocation supply the outcome; incoming action scope
cannot supply an SV, prior test, die or restoration. Item and skill identities,
modifier values, condition, maximum, crafting time and workshop rating are checked
across awaited interactions. A changed source aborts the invocation. Serialized
result snapshots do not supply restoration authority, because live target-value
functions are absent from that representation.

## Condition presentation

{@link gearConditionView} reads the existing GearLogic condition getters and
intrinsic `qualityBase`. It produces a shared view for all six item Properties
templates, ordinary/shared gear rows and print. It does not recalculate condition
or write data. Existing modifier delta labels remain available in tooltips.

The nullable current control uses `clearableNumberInput` and the existing item
sheet Clear action, which writes `system.durabilityValue: null` explicitly. An
entered zero remains zero. Container headings carry the same destroyed state
without changing capacity or contents. Signed craftsmanship and condition display
leave all published Quality/durability ValueModifier bindings intact.
