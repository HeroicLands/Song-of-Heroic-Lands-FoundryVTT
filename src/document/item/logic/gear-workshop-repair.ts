/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * This work is licensed under the GNU General Public License v3.0 (GPLv3).
 * You may copy, modify, and distribute it under the terms of that license.
 *
 * For full terms, see the LICENSE.md file in the project root or visit:
 * https://www.gnu.org/licenses/gpl-3.0.html
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { GearLogic } from "./GearLogic";
import type { SkillLogic } from "./SkillLogic";
import type { StructureLogic } from "@src/document/actor/logic/StructureLogic";
import { repairSkill, type FieldRepairScope } from "./gear-repair";
import { resolveAssocSkill } from "./resolveAssocSkill";
import { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { dialog, fvttLogicFromUuidSync, fvttWorldActors } from "@src/core/FoundryHelpers";
import { secondaryModifier, toHTMLString } from "@src/utils/helpers";
import { offerValueDiamondAllocation } from "@src/entity/result/valueDiamondAllocation";
import {
    workshopTargetNumber,
    workshopQualifierRoll,
} from "@src/entity/roll/workshopQualifierRoll";

/**
 * Resolve the owned producer and required secondary skills for workshop repair.
 * @param logic - Gear whose condition and crafting references are examined.
 * @returns Producer followed by distinct required secondaries, or undefined.
 */
export function workshopRepairSkills(logic: GearLogic): SkillLogic[] | undefined {
    const producer = repairSkill(logic);
    if (!producer) return undefined;
    const skills = [producer];
    for (const code of new Set(logic.data.craftSecondarySkillCodes)) {
        const secondary = resolveAssocSkill(logic.actorLogic, code, logic);
        if (!secondary?.item.isOwner || secondary.masteryLevel.base <= 0) return undefined;
        skills.push(secondary);
    }
    return skills;
}

/**
 * Resolve a live explicitly chosen rated workshop without inferring its location.
 * @param uuid - Chosen Structure UUID.
 * @returns Workshop and validated stars, or undefined when unavailable.
 */
function ratedWorkshop(uuid: string): { workshop: StructureLogic; rating: number } | undefined {
    const workshop = fvttLogicFromUuidSync<StructureLogic>(uuid);
    if (!workshop) return undefined;
    try {
        return { workshop, rating: workshopTargetNumber(workshop) };
    } catch {
        return undefined;
    }
}

/**
 * Test and offer workshop restoration using the live producer and workshop.
 * The +2 is a Success Value adjustment, separate from clamped success levels.
 * All test/qualifier outcomes stay in this owner-invoked local flow.
 * @param logic - Gear whose owner invokes workshop repair.
 * @param context - Invocation identity and speaker; supplied outcomes are ignored.
 * @returns Whether the owner accepted a current-durability update.
 */
export async function performWorkshopRepair(
    logic: GearLogic,
    context: SohlActionContext<FieldRepairScope>,
): Promise<boolean> {
    const uuid = context.scope?.itemUuid ?? logic.uuid;
    const skills = workshopRepairSkills(logic);
    if (uuid !== logic.uuid || !skills) return false;
    const craftTime = logic.data.craftTime as number;
    const current = logic.currentDurability as number;
    const maximum = logic.maxDurability.effective;
    const sourceSkills = skills.map((skill) => ({
        skill,
        modifier: skill.masteryLevel,
        index: skill.masteryLevel.index,
        effective: skill.masteryLevel.effective,
    }));
    const unchanged = () => {
        if (
            fvttLogicFromUuidSync(uuid) !== logic ||
            logic.data.craftTime !== craftTime ||
            logic.currentDurability !== current ||
            logic.maxDurability.effective !== maximum
        )
            return false;
        const liveSkills = workshopRepairSkills(logic);
        return (
            liveSkills?.length === skills.length &&
            sourceSkills.every(
                (source, index) =>
                    liveSkills[index] === source.skill &&
                    fvttLogicFromUuidSync(source.skill.uuid) === source.skill &&
                    source.skill.masteryLevel === source.modifier &&
                    source.modifier.index === source.index &&
                    source.modifier.effective === source.effective,
            )
        );
    };
    if (!unchanged()) return false;
    const workshops = fvttWorldActors()
        .filter((actor) => actor.visible !== false)
        .flatMap((actor) => {
            const found = actor.logic?.uuid ? ratedWorkshop(actor.logic.uuid) : undefined;
            return found ?
                    [{ uuid: found.workshop.uuid, name: found.workshop.name, rating: found.rating }]
                :   [];
        });
    if (!workshops.length) return false;
    const title = sohl.i18n.localize("SOHL.Gear.Action.workshopRepair");
    const buttons = [
        { action: "accept", label: title, default: true },
        { action: "cancel", label: sohl.i18n.localize("SOHL.SohlItemBaseLogic.delete.no") },
    ];
    const choice = await dialog({
        title,
        content: toHTMLString(
            '<form><label>{{label}}<select name="workshopUuid" required><option value="">{{choose}}</option>{{#each workshops}}<option value="{{uuid}}">{{name}} ({{rating}})</option>{{/each}}</select></label></form>',
        ),
        data: {
            workshops,
            label: sohl.i18n.localize("SOHL.Gear.repairWorkshop"),
            choose: sohl.i18n.localize("SOHL.Gear.chooseRepairWorkshop"),
        },
        buttons,
    });
    if (choice?.action !== "accept" || !unchanged()) return false;
    const workshopUuid = choice.data?.workshopUuid;
    if (
        typeof workshopUuid !== "string" ||
        !workshops.some((workshop) => workshop.uuid === workshopUuid)
    )
        return false;
    const selected = ratedWorkshop(workshopUuid);
    if (
        !selected ||
        workshops.find((workshop) => workshop.uuid === workshopUuid)?.rating !== selected.rating
    )
        return false;
    const eligible = () =>
        unchanged() &&
        ratedWorkshop(workshopUuid)?.workshop === selected.workshop &&
        selected.workshop.data.workshopRating === selected.rating;
    const expense = await dialog({
        title,
        content: toHTMLString("<p>{{expense}}</p>"),
        data: {
            hours: craftTime * 0.1,
            expense: sohl.i18n.format("SOHL.Gear.fieldRepairExpense", { hours: craftTime * 0.1 }),
        },
        buttons,
    });
    if (expense?.action !== "accept" || !eligible()) return false;
    const producer = skills[0];
    const modifier = producer.masteryLevel.clone(producer);
    for (const secondary of skills.slice(1)) {
        modifier.add(
            secondary.name,
            `Repair-${secondary.uuid}`,
            secondaryModifier(secondary.masteryLevel.index),
        );
    }
    const primaryIndex = sourceSkills[0].index;
    const result = await modifier.successTest(
        new SohlActionContext({
            speaker: context.speaker ?? producer.speaker,
            noChat: context.noChat,
            scope: {
                isSuccessValue: true,
                resultDescTable: modifier.svTable,
                targetValueFunc: (level: number) => primaryIndex + level - 1 + 2,
            },
        }),
    );
    if (!result || !eligible() || result.valueDiamonds <= 0) return false;
    const allocation = await offerValueDiamondAllocation(result, {
        allowTimeReduction: false,
        noChat: context.noChat,
    });
    if (!allocation || allocation.qualifiers <= 0 || !eligible()) return false;
    const qualifiers = workshopQualifierRoll(
        allocation.qualifiers,
        selected.workshop,
        [0, 1, 1, 2, 2, 3],
        producer,
    );
    const restoration = Math.min(qualifiers.result, maximum - current);
    const acceptance = await dialog({
        title,
        content: toHTMLString("<p>{{offer}}</p>"),
        data: {
            restoration,
            successes: qualifiers.successCount,
            rolls: qualifiers.rolls,
            offer: sohl.i18n.format(
                restoration > 0 ?
                    "SOHL.Gear.workshopRepairRestore"
                :   "SOHL.Gear.workshopRepairNoRestoration",
                {
                    rolls: qualifiers.rolls.join(", "),
                    successes: qualifiers.successCount,
                    restoration,
                },
            ),
        },
        buttons:
            restoration > 0 ? buttons : (
                [{ action: "accept", label: sohl.i18n.localize("SOHL.Gear.workshopRepairClose") }]
            ),
    });
    if (acceptance?.action !== "accept" || !eligible() || restoration <= 0) return false;
    await logic.data.update({
        "system.durabilityValue": Math.min(current + restoration, logic.maxDurability.effective),
    });
    return true;
}
