---
shortcode: cmcs
name: {full: Ceramics}
type: skill
subType: craft
description: "Shaping clay into durable pots, bowls, tiles, bricks, and sculpture."
tags: []
data: {icon: amphora, category: craft, templatePriority: 0, packFolder: craft}
sohl:
  craft: {expense: {valuePerDay: 6, costPerDay: 3, hoursPerDay: 10}}
  system:
    skillBaseFormula: sb(attr.dex, attr.per)
    improveFlag: false
    combatCategory: none
    parentSkillCode: ""
    initSkillMult: 0
    impairedByRoles: [core, vital, manipulator]
---

Ceramics is making durable things out of clay and heat. A potter is nominally a specialist, but the underlying principles carry across an unusually wide range of goods — cooking pots and storage jars, roof tile and brick, oil lamps, drainpipe, votive figures — so a single trained pair of hands supplies most of what a village puts on a shelf or a roof.

The shaping is quick. An experienced potter throws a bowl on a stick wheel in minutes and works several pieces at once. What takes time is everything after: drying without cracking, firing without exploding, glazing without ruin.

Knowing the craft's history, or recognizing an unfamiliar technique or an anomalous clay, is a different question from throwing a pot — that is a Reasoning (Ceramics) test rather than a Ceramics one.

# Crafting {#crafting}

Pottery is made by the common [[doc-crafting|crafting routine]] — workshop, expense, test, result, masterwork rolls, repair. What follows is what is particular to the kiln.

**Expense.** Reckon **one day per 6d of the finished piece's sale price**, at a material cost of **3d per day**.

**Test.** A Ceramics Success Value test, read on the standard ladder, so that the same potter's kiln yields flawed ware, plain sound ware, and the occasional piece worth keeping.

| Item                                | lb  | Price | Item                   | lb  | Price |
| ----------------------------------- | --- | ----- | ---------------------- | --- | ----- |
| Amphora, ceramic, 15 gallon         | 28  | 24d   | Jar, lidded, 1 quart   | 3   | 4d    |
| Beads, ceramic, 12                  | 2   | 6d    | Jug, ceramic, 1 gallon | 5   | 8d    |
| Bottle, ceramic, 2 pints            | 1   | 6d    | Plate, ceramic         | 2   | 3d    |
| Bowl, ceramic                       | 3   | 6d    | Pot, ceramic, 2 quart  | 3   | 4d    |
| Box, ceramic, lidded, 12 x 8 x 6 in | 2   | 4d    | Urn, ceramic, 5 gallon | 9   | 12d   |
| Icon, ceramic, 4 in                 | 1   | 2d    | Vase, ceramic          | 2   | 4d    |

**Building materials** are priced by the piece rather than as possessions — nobody inventories a brick — and a potter fires them by the cartload alongside everything else.

| Material              | lb  | Price each |
| --------------------- | --- | ---------- |
| Brick, 8″ × 3¾″ × 2¼″ | 3   | 6d         |
| Tile, 4″ × 4″ × 1″    | 2   | 1d         |
