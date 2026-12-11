---
shortcode: bflkhold
name: {full: Hold}
type: skill
subType: combattechnique
description: "Seize a limb and hold it fast, renewing the grip each round."
tags: []
data: {icon: hold, category: unarmed, templatePriority: 0, packFolder: combat}
sohl:
  strikeMode:
    type: melee
    shortcode: hold
    name: Hold
    minParts: 1
    assocSkillCode: melee
    weaponCategory: hold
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
      hold: true
  system:
    skillBaseFormula: sb(attr.dex, attr.agl)
    improveFlag: false
    combatCategory: melee
    parentSkillCode: ""
    initSkillMult: 2
    impairedByRoles: [manipulator]
---

A hold seizes the zone struck — a left or right arm — and pins it, which is how you keep the arm with the knife still while somebody else deals with it. The hit _location_ within that zone is irrelevant; it is the limb you have hold of that matters. A held limb keeps what it was holding: a hold is not a disarm, and taking the weapon instead is a different technique, [[skill-bflkgrab|Grab]].

Winning the Melee test only earns the attempt. Both combatants then make an opposed **Strength Trial** (`d6 + STR`), at +3 per Impact Tactical Advantage, −2 if you have only one hand on them and −3 off-handed. The hold begins only if the holder wins the Trial as well; otherwise it simply fails and nothing at all occurs.

**A hold that lands** leaves the struck part Immobilized, and the target is reminded to Pass on their next turn, though they still control that turn and may defend if able. On the holder's next turn the Strength Trial repeats: win and the hold continues, lose and it is broken. Any other action or movement by the holder ends it. Holding a stronger opponent is therefore a losing game played one round at a time.

Only one Strength Trial is made per opposed Melee test, and only a combatant who _initiates_ one and wins it may inflict the special effect. A counterstriking attack therefore cancels the attacker's — whoever won the Melee test gets the Trial.
