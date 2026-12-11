---
shortcode: glas
name: {full: Glassworking}
type: skill
subType: craft
description: "Shaping molten glass into bottles, goblets, vials, windows, lenses."
tags: []
data: {icon: roundbottomflask, category: craft, templatePriority: 0, packFolder: craft}
sohl:
  craft: {expense: {valuePerDay: 6, costPerDay: 2.5, hoursPerDay: 10}}
  system:
    skillBaseFormula: sb(attr.per, attr.dex)
    improveFlag: false
    combatCategory: none
    parentSkillCode: ""
    initSkillMult: 0
    impairedByRoles: [core, vital, manipulator]
---

Glassworking is the winning of vessels and panes out of a substance that is only workable while it is dangerously hot and unforgiving the moment it is not. Bottles, flasks, phials, goblets, beads, window quarries and — for the very few with the patience and the ground stone — lenses.

Glass phials are also the vessel of choice for anything that must be seen without being opened, and a thin-walled jar is the standard body of a fire pot — which is a use the maker is rarely told about.

# Crafting {#crafting}

Glass is made by the common [[doc-crafting|crafting routine]] — workshop, expense, test, result, masterwork rolls, repair. What follows is what is particular to the glasshouse.

**Expense.** Reckon **one day per 6d of the item's sale price**, at a material cost of **2½d per day**.

**Test.** A Glassworking Success Value test, read on the standard ladder. What it fixes is clarity, freedom from bubble and streak, and evenness of wall.

| Item                  | lb  | Price | Item                | lb   | Price |
| --------------------- | --- | ----- | ------------------- | ---- | ----- |
| Beads, glass          | 1   | 10d   | Inkwell, glass      | 1    | 24d   |
| Bottle, glass, medium | 2   | 30d   | Jar, glass, 1 pt.   | 0.75 | 8d    |
| Flask, glass, 1 pint  | 1   | 12d   | Lenses              | 0.1  | 120d  |
| Hourglass             | 0.3 | 150d  | Vial, glass, medium | 0.25 | 6d    |

**Glazing** is sold and worked by the square foot rather than as an article, and is the bulk of a town glazier's trade — a cathedral window is reckoned in hundreds of feet and years of work.

| Glazing         | lb per ft² | Price per ft² |
| --------------- | ---------- | ------------- |
| Window, plain   | 3          | 2d            |
| Window, stained | 4          | 12d           |
