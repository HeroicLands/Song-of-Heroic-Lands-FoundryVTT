---
shortcode: gearug
name: {full: "Gear"}
type: doc
subType: userguide
tags: [guide-items, user-guide-items-gear]
data: {packFolder: items}
---

# What is Gear?

Gear are physical items that are carried by the character. There are a number of different types of gear:

- [[doc-armorgearug|Armor]]
- [[doc-concoctiongearug|Potions, Elixirs, and Concoctions]]
- [[doc-containergearug|Containers]]
- [[doc-weapongearug|Weapons]]
- [[doc-projectilegearug|Projectiles]]

# Where It Appears

Gear belongs to most actor types, including Beings, Structures, Vehicles, etc.. It appears on the actor's **Gear** tab.

Gear items are typically added from compendium packs that define standard equipment.

# Additional Properties

Along with the [[doc-baseitemug|Standard Item Properties]], the following properties also appear in the **Properties** tab for all Gear type items:

- **Quantity:** The quantity of items. Some items should never have more than Quantity 1: things like Armor, Weapons, and Containers are meant to be unique, and if multiple versions of it are available then separate instances of the gear should be on the actor (such as "Dagger 1", "Dagger 2", and "Dagger 3", rather than "Dagger" with Quantity 3). This is not true for things like projectiles (arrows, bolts, etc.), Miscellaneous Gear (such as coins, etc.), or Concoctions, which may have a quantity specified.
- **Weight Base:** The weight of a single instance of the item. The total weight will be calculated as the Weight Base x Quantity.
- **Value Base:** The value of a single instance of the item. The total value will be calculated as the Value Base x Quantity.
- **Quality Base:** A rating of the item's workmanship against a standard item of its kind. 0 is standard; a positive number is better made, a negative number worse.
- **Base maximum durability:** The underlying maximum before Quality and other effects. Zero leaves condition untracked.
- **Current durability:** The item's remaining condition. A blank value means full; zero destroys tracked gear.
- **Is Carried:** Whether the item is being carried or not. When carried, the item participates in encumbrance calculations, but it then may also be used. Items that are not carried remain noted on your character sheet, but it is assumed they have been left on the ground or maybe on a cart or other location. An uncarried item cannot be used, but its owner can manage its record and condition — see **Carried Gear Only**, below.
- **Shared With:** The [[doc-cohortug|Cohorts]] this item is shared with — see **Sharing Gear With a Cohort**, below. The control appears only when the world actually has a Cohort to share with.

Gear also stores condition and crafting information supplied by content packages:

- **Durability Value:** The current durability. A blank value represents full durability; zero is an explicit value.
- **Craft Cost:** The crafting expense in the setting's unit. A blank value means the cost is unknown; zero is a known cost.
- **Craft Time:** The crafting time in hours. A blank value means the time is unknown; zero is a known time.
- **Craft Skill Code:** The shortcode of the skill that produces the item; an empty value means no producer is specified.
- **Craft Secondary Skill Codes:** The ordered shortcodes of any secondary skills used to produce the item.

**There is no general-purpose "Equipped" property on Gear.** Only [[doc-armorgearug|Armor]] carries anything of the kind, as its own **Worn** property — see [[doc-armorgearug#toggle-worn|Toggle Worn]]. A weapon in hand is a matter of what it is held in on the Combat tab, not a flag on the item.

An item nests inside a Container by drag and drop on the **Gear** tab rather than through a field on this tab — drop it onto the container's row to place it inside, and onto the **On Body** section to take it back out. See [[doc-containergearug|Container]].

# Quality and Condition

Quality adds to a weapon's impact modifier and to each armor protection aspect.
Each point of durability lost from the effective maximum subtracts one from those
values. Armor protection cannot fall below zero. A tracked item at current
zero is destroyed: armor provides no protection, and a weapon cannot attack,
block, or counterstrike. Dice and damage aspects remain as listed.

A zero base durability leaves condition untracked, so it causes no wear or
destruction. Intrinsic Quality still applies to weapons and armor. Projectile
Quality does not add impact. Quality and ordinary wear do not change a
container's capacity or a concoction's potency.

## Reading and editing condition

The Properties tab shows signed Quality and current/maximum durability. Blank
current durability means full; entering zero destroys tracked gear. The Clear
control restores the full state. A base maximum of zero is Untracked, so an
explicit current zero does not destroy it. Condition labels and current/maximum
values also appear in inventory, shared gear and printed character records.
Destroyed containers display a warning while retaining their contents and capacity.

# Crafting Data

Gear can store a crafting cost in the setting's unit and a crafting time in hours, including
fractional amounts. An unknown or unauthored value is `null`; an explicit `0`
means the cost or time is known to be zero. Producer and secondary skills are
stored separately from those expenses, with secondary skills kept in order.
Content authors can supply these values through the
[[doc-authoringworkflow|Authoring Workflow]].

# Sharing Gear With a Cohort

A [[doc-cohortug|Cohort]] — a party, a patrol, a ship's crew — has a **Shared Gear** tab that lists what the group collectively has to hand. An item reaches that list from here: pick one or more cohorts in **Shared With** on the item's **Properties** tab.

Sharing is a **label, not a transfer**. Nothing moves and nothing is copied:

- The item stays on your character, in whatever container it is in, and its weight still counts against _your_ encumbrance.
- Only you can use it. The cohort's view is read-only — nobody can pick it up, re-container it, or set it down from there.
- Un-tick the cohort and the item simply stops appearing on that tab.

Because the setting lives on the item, the character carrying it always decides what the group gets to see. A cohort can never reach out and claim your gear.

# Intrinsic Actions

Gear adds these actions to the standard item actions. Condition and repair actions require the item’s owner and the eligibility described in [[doc-gearandequipug#quality-and-durability|Working with Gear and Equipment]].

| Action                              | Shortcode        | What it does                                                   |
| ----------------------------------- | ---------------- | -------------------------------------------------------------- |
| [[#toggle-carried\|Toggle Carried]] | `toggleCarried`  | Picks the item up onto the character's person, or sets it down |
| Apply Gear Damage                   | `applyDamage`    | Applies an accepted impact to current durability.              |
| Field Repair                        | `fieldRepair`    | Offers restoration of one lost durability point.               |
| Workshop Repair                     | `workshopRepair` | Offers restoration using an explicitly selected workshop.      |

**Edit**, **Delete**, and **Output Description to Chat** belong to every item and are described once on [[doc-baseitemug|Base Item]] — they behave no differently on gear.

Individual gear types add further actions of their own: a weapon has its attack and defense actions ([[doc-weapongearug|Weapon]]) and armor has **Toggle Worn** ([[doc-armorgearug|Armor]]). The types that add nothing — [[doc-containergearug|Containers]], [[doc-concoctiongearug|Concoctions]], [[doc-projectilegearug|Projectiles]], and [[doc-miscgearug|Miscellaneous Gear]] — inherit **Toggle Carried** exactly as described below.

# Toggle Carried {#toggle-carried}

|               |                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Name**      | Toggle Carried                                                                                                             |
| **Shortcode** | `toggleCarried`                                                                                                            |
| **Icon**      | `ginf-knapsack` (a knapsack)                                                                                               |
| **Invoked**   | The **Actions context menu** on the gear item                                                                              |
| **API**       | [`GearLogic.toggleCarried`](https://www.heroiclands.org/sohl/api/classes/sohl.document.item.logic.GearLogic#togglecarried) |

## What it does and when to use it

**Toggle Carried** flips the item's **Is Carried** property: gear that was on the character's person is set down, and gear that was set down is picked back up. It is the bookkeeping half of picking things up and putting them down — the item stays on the sheet either way, so you keep a record of the pack you left with the horses or the chest you cached in a cave.

Reach for it whenever what the character is _actually hauling_ changes: dropping a pack before a fight, leaving spare kit at camp, or picking a dropped weapon back up. Because carried gear is what feeds encumbrance, this is also the fastest way to see what a character would move like with a load off.

## How it is invoked

**Toggle Carried** is a visible action, reachable two ways:

- **The Actions context menu** — right-click the item's row on the actor's **Gear** tab, or click the **:icon menu:** control on that row, and pick _Toggle Carried_.
- **The item's own Actions tab** — it is listed under **Intrinsic Actions**, with a **:icon run:** button that runs it.

The **sack** button on the gear row is a shortcut for the same thing: clicking it toggles the identical state, and it stays lit while the item is carried.

## What happens on screen

There is **no dialog, no roll, and no chat card** — the action changes one flag and finishes:

1. **The item's Is Carried property flips**, exactly as if you had ticked or cleared the **Is Carried** checkbox on its **Properties** tab.
2. **The sack icon on the Gear tab row lights up or dims** to match the new state.
3. **The character's carried weight and encumbrance are recomputed.** A carried item contributes its effective weight × quantity; an item that is not carried contributes nothing. If the load crosses an encumbrance threshold, the derived values that depend on it (movement, and any modifier keyed to encumbrance) change with it.

Two details of that tally are worth knowing:

- **Worn armor does not count as carried load.** A fitted harness rides the body rather than hanging off it, so armor that is both carried and worn adds no weight; the same armor carried but _not_ worn counts its full weight like any other cargo.
- **A weapon's own encumbrance value applies while it is carried.** Some weapons and armor declare an encumbrance value representing awkwardness beyond raw weight; a weapon's is added while the weapon is carried.

## What it does not do

- **It does not ask first, and it does not undo.** The toggle applies immediately; run it again to put the state back.
- **It does not put anything on.** Picking an item back up leaves it merely carried: armor comes back off the character's body, and you put it back on deliberately with **Toggle Worn** on [[doc-armorgearug|Armor]]. Setting an item **down**, on the other hand, does take it off — see **Carried Gear Only**, below.
- **It does not cascade into a container.** Each item tracks its own carried state, so setting a backpack down leaves everything inside it still marked carried; toggle the contents too if you mean the whole load to come off.
- **Encumbrance is a Being's concern.** Gear on a Structure, Vehicle, or Cohort still toggles, but those sheets keep no carried-weight total for it to feed.

# Carried Gear Only

**Uncarried gear cannot be used in play.** Actions such as attacking, wearing armor or using ammunition are unavailable from menus and refuse direct invocations. Record management, damage and eligible repair remain available.

This is the rule that keeps the sheet honest. Gear you are not carrying is on the ground, on a cart, or back at camp; your character cannot swing it, wear it, drink it, or shoot it from there.

These actions remain available for uncarried gear:

| Action                         | Why it stays available                                                          |
| ------------------------------ | ------------------------------------------------------------------------------- |
| Toggle Carried                 | The way back. Without it, gear you put down could never be picked up again.     |
| Edit                           | You can always open and correct an item's own record.                           |
| Delete                         | You can always remove an item from the sheet.                                   |
| Output Description to Chat     | Reading out what an item _is_ takes nothing from your character.                |
| Apply Gear Damage              | The owner may accept damage against tracked, intact gear wherever it is stored. |
| Field Repair / Workshop Repair | The owner may repair eligible damaged gear without carrying it.                 |

Use **Toggle Carried** to enable use of the item. Each action also requires its normal condition and skill requirements; a destroyed weapon remains unusable.

Setting an item **down** also clears any "in use" state that depended on carrying it. For armor, that means it stops being worn: you cannot leave a hauberk marked as worn while it sits in a cart.

# See also

- [[doc-ugitems|Items]] — every item type at a glance.
- [[doc-baseitemug|Base Item]] — the tabs, actions, and dialogs every item shares.
- [[doc-gearandequipug|Working with Gear and Equipment]] — using gear at the table: adding, equipping, nesting, and handing it over.
- [[doc-weapongearug|Weapon]], [[doc-armorgearug|Armor]], [[doc-projectilegearug|Projectile]], [[doc-containergearug|Container]], [[doc-concoctiongearug|Concoction]], and [[doc-miscgearug|Miscellaneous Gear]] — the kinds that build on these properties.
- [[doc-cohortug|Cohort]] — sharing a piece of gear with a group.
- [[doc-userguide|User Guide]] — back to the index.
