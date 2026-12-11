---
shortcode: bflkgrab
name: {full: Grab}
type: skill
subType: combattechnique
description: "Seize a limb and take what it holds — a weapon or anything else."
tags: []
data: {icon: grab, category: unarmed, templatePriority: 0, packFolder: combat}
sohl:
  strikeMode:
    type: melee
    shortcode: grab
    name: Grab
    minParts: 1
    assocSkillCode: melee
    weaponCategory: grab
    attack: {disabled: false, spread: 4, modifier: 0}
    impactBase: {numDice: 0, die: null, modifier: 0, aspect: null}
    lengthBase: 1
    defense:
      block: {disabled: true, modifier: 0, successLevelMod: 0}
      counterstrike: {disabled: false, modifier: 0, successLevelMod: 0}
    traits:
      meleeMod: 0
      blockSLMod: 0
      durabilityMod: 0
      cxSLMod: 0
      oppDef: 0
      impTA: 3
      AR: 0
      noAttack: false
      noBlock: true
      entangle: false
      envelop: false
      couched: false
      long: false
      onlyInClose: false
      shieldMod: 0
      slow: false
      thrust: false
      swung: false
      halfSword: false
      bleed: false
      twoHndLen: 0
      shaft: false
      pommel: false
      noStrMod: false
      halfImpact: false
      lowAim: false
      strRoll: true
      take: true
  system:
    skillBaseFormula: sb(attr.dex, attr.agl)
    improveFlag: false
    combatCategory: melee
    parentSkillCode: ""
    initSkillMult: 2
    impairedByRoles: [manipulator]
---

A grab is the opening of a wrestle rather than a blow. It **takes** whatever the target holds in the zone struck — a left or right arm — pulling a weapon, or anything else, out of the hand that grips it. The hit _location_ within that zone is irrelevant; it is the limb you have hold of that matters. Disarming a swordsman ends a fight about as reliably as wounding him, and rather more cheaply. Holding the limb still instead is a different technique, [[skill-bflkhold|Hold]].

Winning the Melee test only earns the attempt. Both combatants then make an opposed **Strength Trial** (`d6 + STR`), at +3 per Impact Tactical Advantage, −2 if you have only one hand on them and −3 off-handed. The grab happens only if the grabber wins the Trial as well; otherwise the grab simply fails and nothing at all occurs.

**A grab that lands** releases every grip on the item in the struck part. The item goes into a free hand of the grabber, or falls when none is free. A struck part that holds nothing yields nothing.

Only one Strength Trial is made per opposed Melee test, and only a combatant who _initiates_ one and wins it may inflict the special effect. A counterstriking attack therefore cancels the attacker's — whoever won the Melee test gets the Trial.
