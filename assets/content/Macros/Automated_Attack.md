---
shortcode: autoattack
name: {full: Automated Attack}
type: macro
description: "Runs the combat attack workflow for the combatant whose turn it is."
tags: []
data: {icon: lorccrossedswords}
---

Runs the combat attack workflow for the combatant whose turn it is, so a GM can
start an exchange from the macro bar rather than from the combatant's sheet.

# Script {#script}

```js
await game.combat?.combatant?.logic.executeAction("automatedCombatStart");
```
