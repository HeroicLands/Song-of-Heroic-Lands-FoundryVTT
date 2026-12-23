---
shortcode: haxe
name: {full: Handaxe}
type: weapongear
description: "Light ash-haft axe; foot-soldier's main arm or cavalry sidearm."
tags: []
data:
  icon: lorcbattleaxe
  category: axe
  templatePriority: 0
  packFolder: weapons
  craft: {skill: wpnc, secondary: [mtlc, mnrl]}
sohl:
  weaponType: Axe
  system:
    weightBase: 4
    valueBase: 85
    durabilityBase: 11
    heftBase: 13
    weaponCategory: axe
    strikeModes:
      - shortcode: cut
        type: melee
        name: Cut
        assocSkillCode: melee
        minParts: 1
        attack: {spread: 8, modifier: 0}
        impactBase: {numDice: 1, die: 8, modifier: 5, aspect: edged}
        traits:
          meleeMod: 0
          blockSLMod: 0
          durabilityMod: 0
          cxSLMod: 0
          oppDef: 0
          impTA: 6
          AR: 0
          noAttack: false
          noBlock: false
          entangle: false
          envelop: false
          couched: false
          long: false
          onlyInClose: false
          shieldMod: 0
          slow: false
          thrust: false
          swung: true
          halfSword: false
          bleed: false
          twoHndLen: 0
          shaft: false
          pommel: false
          noStrMod: false
          halfImpact: false
          lowAim: false
        lengthBase: 5
        defense: {block: {modifier: -10}, counterstrike: {modifier: -10}}
      - shortcode: pommel
        type: melee
        name: Pommel
        assocSkillCode: melee
        minParts: 1
        attack: {spread: 4, modifier: 0}
        impactBase: {numDice: 1, die: 6, modifier: 0, aspect: blunt}
        traits:
          meleeMod: 0
          blockSLMod: 0
          durabilityMod: 0
          cxSLMod: 0
          oppDef: 0
          impTA: 6
          AR: 0
          noAttack: false
          noBlock: false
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
          pommel: true
          noStrMod: false
          halfImpact: false
          lowAim: false
        lengthBase: 5
        defense: {block: {modifier: -10}, counterstrike: {modifier: -10}}
---

A light axe head of five to seven pounds on a five-foot ash haft, balanced for a single-hand swing or a two-hand chop, equally at home as a thrown weapon or a melee tool. Lighter than a battleaxe but heavier than a hatchet, the handaxe serves as a foot-soldier's main arm or a cavalry sidearm. Often carried with a shield or spear.
