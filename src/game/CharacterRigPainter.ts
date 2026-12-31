// 三国手绘厚涂原画拆件图集（4 张 RGBA 图集共 208 个解剖/器械部件）+ 多关节实时骨骼驱动渲染器
// 100% 采用真实手绘厚涂原画部件（头颈、胸甲/长袍、独立主副手、独立左右战靴、战马四肢与马首马尾、投石车 12 辐圆轮与抛石主臂、名兵与饕餮浮雕盾）

import {
  RIG_ATLAS_MANIFEST,
  type AtlasSpriteRect,
} from '../data/rigAtlasMeta';
import type { VisualFaction } from '../types';
import { assets } from './AssetManager';
import type { UnitEntity } from './Unit';

export type RigArchetype = 'humanoid' | 'cavalry' | 'siege';

export interface JointChain2D {
  hipOrShoulderRot: number;
  kneeOrElbowRot: number;
  wristOrAnkleRot: number;
}

export interface MultiJointPose {
  bobY: number;
  torsoRot: number;
  torsoScaleX: number;
  torsoScaleY: number;
  headRot: number;
  capeRot: number;
  plumeRot: number;
  beardRot: number;
  leftLeg: JointChain2D;
  rightLeg: JointChain2D;
  leadArm: JointChain2D;
  mainArm: JointChain2D;
  leftInFront: boolean;
  bowDraw: number;
  horseBobY: number;
  horsePitch: number;
  horseNeckRot: number;
  horseTailRot: number;
  horseLegs: [JointChain2D, JointChain2D, JointChain2D, JointChain2D];
  riderTorsoRot: number;
  riderArm: JointChain2D;
  wheelRot: number;
  throwArmRot: number;
  chassisPitch: number;
  projectileLoaded: boolean;
}

type AtlasGroup = 'heroes' | 'soldiers' | 'mounts' | 'weapons';

const ATLAS_FILE_KEY: Record<AtlasGroup, string> = {
  heroes: 'atlas_heroes',
  soldiers: 'atlas_soldiers',
  mounts: 'atlas_mounts_siege',
  weapons: 'atlas_weapons',
};

export interface CharacterVisualSpec {
  key: string;
  archetype: RigArchetype;
  humanoidId: keyof typeof RIG_ATLAS_MANIFEST.humanoids;
  skin: string;
  headgear: string;
  beardStyle: string;
  bareChest?: boolean;
  chestBells?: boolean;
  skeletalFace?: boolean;
  weapon: string;
  offhand: string;
  weaponAtlasKey: keyof typeof RIG_ATLAS_MANIFEST.atlases.weapons | null;
  offhandAtlasKey: keyof typeof RIG_ATLAS_MANIFEST.atlases.weapons | null;
  horseCoat?: keyof typeof RIG_ATLAS_MANIFEST.horses;
  siegePayload?: 'stone' | 'fireball' | 'cursed_rock';
  siegeArmKey?: 'siege.arm_stone' | 'siege.arm_fire' | 'siege.arm_cursed';
  auraColor?: string;
  armoryTier: 1 | 2 | 3;
}

export function resolveCharacterSpec(
  u: Pick<
    UnitEntity,
    'isHero' | 'heroId' | 'isBoss' | 'isTreasureGuard' | 'visualFaction' | 'armoryTier' | 'def'
  >,
): CharacterVisualSpec {
  const tier = u.armoryTier ?? 1;

  if (u.isHero || u.isBoss) {
    const hid = u.heroId ?? (u.isBoss ? 'zhang_jiao' : 'guan_yu');
    switch (hid) {
      case 'guan_yu':
        return {
          key: 'hero:guan_yu',
          archetype: 'humanoid',
          humanoidId: 'hero:guan_yu',
          skin: '#C83E2E',
          headgear: 'guan_turban',
          beardStyle: 'long_flow',
          weapon: 'green_dragon_glaive',
          offhand: 'none',
          weaponAtlasKey: 'green_dragon_glaive',
          offhandAtlasKey: null,
          armoryTier: 3,
        };
      case 'zhang_fei':
        return {
          key: 'hero:zhang_fei',
          archetype: 'humanoid',
          humanoidId: 'hero:zhang_fei',
          skin: '#DFAC84',
          headgear: 'wild_hair',
          beardStyle: 'wild_mane',
          weapon: 'serpent_spear',
          offhand: 'none',
          weaponAtlasKey: 'serpent_spear',
          offhandAtlasKey: null,
          armoryTier: 3,
        };
      case 'zhuge_liang':
        return {
          key: 'hero:zhuge_liang',
          archetype: 'humanoid',
          humanoidId: 'hero:zhuge_liang',
          skin: '#F6D5B6',
          headgear: 'lun_jin',
          beardStyle: 'scholar_goatee',
          weapon: 'feather_fan',
          offhand: 'emerald_orb',
          weaponAtlasKey: 'feather_fan',
          offhandAtlasKey: null,
          auraColor: 'rgba(116, 224, 184, 0.30)',
          armoryTier: 3,
        };
      case 'cao_cao':
        return {
          key: 'hero:cao_cao',
          archetype: 'humanoid',
          humanoidId: 'hero:cao_cao',
          skin: '#F1C8A2',
          headgear: 'court_crown',
          beardStyle: 'scholar_goatee',
          weapon: 'royal_sword',
          offhand: 'none',
          weaponAtlasKey: 'royal_sword',
          offhandAtlasKey: null,
          armoryTier: 3,
        };
      case 'zhang_liao':
        return {
          key: 'hero:zhang_liao',
          archetype: 'humanoid',
          humanoidId: 'hero:zhang_liao',
          skin: '#F2C79E',
          headgear: 'elite_helm',
          beardStyle: 'short_chin',
          weapon: 'spear',
          offhand: 'none',
          weaponAtlasKey: 'blue_spear',
          offhandAtlasKey: null,
          armoryTier: 3,
        };
      case 'guo_jia':
        return {
          key: 'hero:guo_jia',
          archetype: 'humanoid',
          humanoidId: 'hero:guo_jia',
          skin: '#F7E7DA',
          headgear: 'loose_ribbon',
          beardStyle: 'none',
          weapon: 'frost_staff',
          offhand: 'wine_gourd', // 原画素体腰际自带黄酒葫芦
          weaponAtlasKey: 'frost_staff',
          offhandAtlasKey: null,
          auraColor: 'rgba(110, 202, 255, 0.30)',
          armoryTier: 3,
        };
      case 'sun_ce':
        return {
          key: 'hero:sun_ce',
          archetype: 'humanoid',
          humanoidId: 'hero:sun_ce',
          skin: '#F3C69C',
          headgear: 'headband_topknot',
          beardStyle: 'none',
          weapon: 'spear',
          offhand: 'none',
          weaponAtlasKey: 'red_spear',
          offhandAtlasKey: null,
          armoryTier: 3,
        };
      case 'zhou_yu':
        return {
          key: 'hero:zhou_yu',
          archetype: 'humanoid',
          humanoidId: 'hero:zhou_yu',
          skin: '#F6D3B2',
          headgear: 'court_crown',
          beardStyle: 'none',
          weapon: 'feather_fan',
          offhand: 'fire_orb',
          weaponAtlasKey: 'feather_fan',
          offhandAtlasKey: null,
          auraColor: 'rgba(255, 118, 56, 0.32)',
          armoryTier: 3,
        };
      case 'gan_ning':
        return {
          key: 'hero:gan_ning',
          archetype: 'humanoid',
          humanoidId: 'hero:gan_ning',
          skin: '#C98A5B',
          headgear: 'pirate_band',
          beardStyle: 'short_chin',
          bareChest: true,
          chestBells: true,
          weapon: 'iron_chain',
          offhand: 'none',
          weaponAtlasKey: 'iron_chain',
          offhandAtlasKey: null,
          armoryTier: 3,
        };
      case 'zhang_jiao':
      default:
        return {
          key: 'hero:zhang_jiao',
          archetype: 'humanoid',
          humanoidId: 'hero:zhang_jiao',
          skin: '#D5CCE0',
          headgear: 'taoist_yellow',
          beardStyle: 'wispy_undead',
          weapon: 'nine_node_staff',
          offhand: 'shadow_orb',
          weaponAtlasKey: 'nine_node_staff',
          offhandAtlasKey: null,
          auraColor: 'rgba(178, 86, 255, 0.40)',
          armoryTier: 3,
        };
    }
  }

  if (u.isTreasureGuard) {
    return {
      key: 'unit:treasure_guard',
      archetype: 'humanoid',
      humanoidId: 'sol:treasure_guard',
      skin: '#DDA67B',
      headgear: 'fur_band',
      beardStyle: 'wild_mane',
      bareChest: true,
      weapon: 'spiked_club',
      offhand: 'none',
      weaponAtlasKey: 'spiked_club',
      offhandAtlasKey: null,
      armoryTier: 1,
    };
  }

  const uid = u.def.id;
  if (u.def.cls === 'siege') {
    const payload =
      uid === 'wei_siege' || uid === 'wu_siege'
        ? 'fireball'
        : uid === 'ht_siege'
          ? 'cursed_rock'
          : 'stone';
    const armKey =
      payload === 'fireball'
        ? 'siege.arm_fire'
        : payload === 'cursed_rock'
          ? 'siege.arm_cursed'
          : 'siege.arm_stone';
    return {
      key: `unit:${uid}:t${tier}`,
      archetype: 'siege',
      humanoidId: 'sol:shu_inf',
      skin: '#ECC29B',
      headgear: 'iron_helm',
      beardStyle: 'none',
      weapon: 'none',
      offhand: 'none',
      weaponAtlasKey: null,
      offhandAtlasKey: null,
      siegePayload: payload,
      siegeArmKey: armKey,
      armoryTier: tier,
    };
  }

  if (u.def.cls === 'cav' || uid === 'wei_unique') {
    const coat: keyof typeof RIG_ATLAS_MANIFEST.horses =
      uid === 'shu_cav'
        ? 'white'
        : uid === 'wu_cav'
          ? 'chestnut'
          : uid === 'wei_unique'
            ? 'armored_bay'
            : 'bay';
    const rider: keyof typeof RIG_ATLAS_MANIFEST.humanoids =
      uid === 'shu_cav'
        ? 'sol:shu_inf'
        : uid === 'wu_cav'
          ? 'sol:wu_inf'
          : uid === 'wei_unique'
            ? 'sol:wei_elite'
            : 'sol:wei_inf';
    return {
      key: `unit:${uid}:t${tier}`,
      archetype: 'cavalry',
      humanoidId: rider,
      skin: '#F0C49A',
      headgear: uid === 'wei_unique' ? 'elite_helm' : 'iron_helm',
      beardStyle: 'none',
      weapon: 'cavalry_lance',
      offhand: 'none',
      weaponAtlasKey: 'cavalry_lance',
      offhandAtlasKey: null,
      horseCoat: coat,
      armoryTier: tier,
    };
  }

  if (uid === 'ht_guard') {
    return {
      key: 'unit:ht_guard',
      archetype: 'humanoid',
      humanoidId: 'sol:ht_skel',
      skin: '#DEDAD0',
      headgear: 'skull_helm',
      beardStyle: 'none',
      skeletalFace: true,
      weapon: 'broadsword',
      offhand: 'cracked_bone_shield',
      weaponAtlasKey: 'broadsword',
      offhandAtlasKey: 'ht_bone_shield',
      armoryTier: 1,
    };
  }
  if (uid === 'ht_archer') {
    return {
      key: 'unit:ht_archer',
      archetype: 'humanoid',
      humanoidId: 'sol:ht_skel',
      skin: '#DFDBD2',
      headgear: 'skull_helm',
      beardStyle: 'none',
      skeletalFace: true,
      weapon: 'recurve_bow',
      offhand: 'recurve_bow_front',
      weaponAtlasKey: null,
      offhandAtlasKey: 'recurve_bow',
      armoryTier: 1,
    };
  }
  if (uid === 'ht_mage') {
    return {
      key: 'unit:ht_mage',
      archetype: 'humanoid',
      humanoidId: 'sol:ht_mage',
      skin: '#D6CEE2',
      headgear: 'purple_crown',
      beardStyle: 'none',
      weapon: 'skull_staff',
      offhand: 'shadow_orb',
      weaponAtlasKey: 'nine_node_staff',
      offhandAtlasKey: null,
      auraColor: 'rgba(176, 86, 255, 0.30)',
      armoryTier: 1,
    };
  }

  if (u.def.cls === 'militia') {
    return {
      key: `unit:militia:${u.visualFaction}`,
      archetype: 'humanoid',
      humanoidId: 'sol:militia',
      skin: '#F0C59C',
      headgear: 'headband_topknot',
      beardStyle: 'none',
      weapon: 'spear',
      offhand: 'none',
      weaponAtlasKey: u.visualFaction === 'wei' ? 'blue_spear' : 'red_spear',
      offhandAtlasKey: null,
      armoryTier: 1,
    };
  }

  if (u.def.cls === 'shield') {
    const isWei = u.visualFaction === 'wei';
    const isWu = u.visualFaction === 'wu';
    return {
      key: `unit:${uid}:t${tier}`,
      archetype: 'humanoid',
      humanoidId: isWei ? 'sol:wei_inf' : isWu ? 'sol:wu_inf' : 'sol:shu_inf',
      skin: '#F0C49A',
      headgear: 'iron_helm',
      beardStyle: 'none',
      weapon: isWu ? 'saber' : 'broadsword',
      offhand: isWei
        ? 'kite_tower_shield'
        : isWu
          ? 'bronze_beast_shield'
          : 'round_iron_shield',
      weaponAtlasKey: isWu ? 'saber' : 'broadsword',
      offhandAtlasKey: isWei
        ? 'wei_kite_shield'
        : isWu
          ? 'wu_bronze_shield'
          : 'shu_iron_shield',
      armoryTier: tier,
    };
  }

  if (u.def.cls === 'spear') {
    const isWei = u.visualFaction === 'wei';
    const isWu = u.visualFaction === 'wu';
    return {
      key: `unit:${uid}:t${tier}`,
      archetype: 'humanoid',
      humanoidId: isWei ? 'sol:wei_inf' : isWu ? 'sol:wu_inf' : 'sol:shu_inf',
      skin: '#F0C49A',
      headgear: 'iron_helm',
      beardStyle: 'none',
      weapon: 'spear',
      offhand: 'none',
      weaponAtlasKey: isWei ? 'blue_spear' : 'red_spear',
      offhandAtlasKey: null,
      armoryTier: tier,
    };
  }

  if (u.def.cls === 'bow') {
    const isWei = uid === 'wei_bow';
    const isShu = uid === 'shu_bow';
    return {
      key: `unit:${uid}:t${tier}`,
      archetype: 'humanoid',
      humanoidId: isWei ? 'sol:wei_inf' : isShu ? 'sol:shu_bow' : 'sol:wu_bow',
      skin: '#F2C69D',
      headgear: isWei ? 'iron_helm' : 'headband_topknot',
      beardStyle: 'none',
      weapon: isWei ? 'crossbow' : isShu ? 'repeat_crossbow' : 'recurve_bow',
      offhand: isWei || isShu ? 'none' : 'recurve_bow_front',
      weaponAtlasKey: isWei ? 'crossbow' : isShu ? 'repeat_crossbow' : null,
      offhandAtlasKey: isWei || isShu ? null : 'recurve_bow',
      armoryTier: tier,
    };
  }

  if (u.def.cls === 'mage') {
    const isWei = u.visualFaction === 'wei';
    const isWu = u.visualFaction === 'wu';
    return {
      key: `unit:${uid}:t${tier}`,
      archetype: 'humanoid',
      humanoidId: isWei ? 'sol:wei_mage' : isWu ? 'sol:wu_mage' : 'sol:shu_mage',
      skin: '#F6D1AE',
      headgear: isWei || isWu ? 'court_crown' : 'scholar_cap',
      beardStyle: 'none',
      weapon: isWei ? 'frost_staff' : isWu ? 'fire_staff' : 'nature_staff',
      offhand: isWei ? 'ice_orb' : isWu ? 'fire_orb' : 'emerald_orb',
      weaponAtlasKey: isWei ? 'frost_staff' : isWu ? 'fire_staff' : 'nature_staff',
      offhandAtlasKey: null,
      auraColor: isWei
        ? 'rgba(104, 196, 255, 0.30)'
        : isWu
          ? 'rgba(255, 116, 52, 0.32)'
          : 'rgba(116, 216, 152, 0.30)',
      armoryTier: tier,
    };
  }

  const isBaiEr = uid === 'shu_unique';
  return {
    key: `unit:${uid}:t${tier}`,
    archetype: 'humanoid',
    humanoidId: isBaiEr ? 'sol:shu_unique' : 'sol:wu_unique',
    skin: '#F1C59B',
    headgear: 'elite_helm',
    beardStyle: 'none',
    weapon: isBaiEr ? 'halberd' : 'saber',
    offhand: 'none',
    weaponAtlasKey: isBaiEr ? 'halberd' : 'saber',
    offhandAtlasKey: null,
    armoryTier: tier,
  };
}

// ======================= 多关节运动学解算器 =======================

export function computeMultiJointPose(
  u: UnitEntity,
  isMoving: boolean,
  style: 'slash' | 'thrust' | 'bow' | 'cast' | 'siege',
): MultiJointPose {
  const spec = resolveCharacterSpec(u);
  const kind = spec.archetype;
  const isStunned = u.stunRemaining > 0;
  const gaitFreq = kind === 'cavalry' ? 14.5 : kind === 'siege' ? 7.5 : 11.2;
  const phase = u.animTime * gaitFreq + u.id * 1.37;
  const idleWave = Math.sin(u.animTime * 3.8 + u.id * 0.9);

  const pose: MultiJointPose = {
    bobY: 0,
    torsoRot: 0,
    torsoScaleX: 1,
    torsoScaleY: 1,
    headRot: 0,
    capeRot: 0,
    plumeRot: 0,
    beardRot: 0,
    leftLeg: { hipOrShoulderRot: 0, kneeOrElbowRot: 0.06, wristOrAnkleRot: 0 },
    rightLeg: { hipOrShoulderRot: 0, kneeOrElbowRot: 0.06, wristOrAnkleRot: 0 },
    leadArm: { hipOrShoulderRot: -0.26, kneeOrElbowRot: -0.35, wristOrAnkleRot: 0 },
    mainArm: { hipOrShoulderRot: -0.38, kneeOrElbowRot: -0.45, wristOrAnkleRot: -0.18 },
    leftInFront: true,
    bowDraw: 0,
    horseBobY: 0,
    horsePitch: 0,
    horseNeckRot: 0,
    horseTailRot: 0.14,
    horseLegs: [
      { hipOrShoulderRot: 0.06, kneeOrElbowRot: 0.05, wristOrAnkleRot: 0 },
      { hipOrShoulderRot: -0.05, kneeOrElbowRot: 0.05, wristOrAnkleRot: 0 },
      { hipOrShoulderRot: -0.06, kneeOrElbowRot: 0.05, wristOrAnkleRot: 0 },
      { hipOrShoulderRot: 0.05, kneeOrElbowRot: 0.05, wristOrAnkleRot: 0 },
    ],
    riderTorsoRot: 0.08,
    riderArm: { hipOrShoulderRot: -0.44, kneeOrElbowRot: -0.35, wristOrAnkleRot: -0.06 },
    wheelRot: 0,
    throwArmRot: -0.18,
    chassisPitch: 0,
    projectileLoaded: true,
  };

  // 待机持械自然架势
  if (spec.offhandAtlasKey && spec.offhandAtlasKey.includes('shield')) {
    pose.leadArm = { hipOrShoulderRot: -0.42, kneeOrElbowRot: -0.35, wristOrAnkleRot: 0 };
    pose.mainArm = { hipOrShoulderRot: -0.46, kneeOrElbowRot: -0.45, wristOrAnkleRot: -0.22 };
  } else if (spec.weapon === 'crossbow' || spec.weapon === 'repeat_crossbow') {
    pose.leadArm = { hipOrShoulderRot: -0.66, kneeOrElbowRot: -0.25, wristOrAnkleRot: 0 };
    pose.mainArm = { hipOrShoulderRot: -0.74, kneeOrElbowRot: -0.35, wristOrAnkleRot: -0.06 };
  } else if (spec.weapon === 'recurve_bow') {
    pose.leadArm = { hipOrShoulderRot: -1.02, kneeOrElbowRot: -0.15, wristOrAnkleRot: 0 };
    pose.mainArm = { hipOrShoulderRot: -0.58, kneeOrElbowRot: -0.75, wristOrAnkleRot: 0 };
  }

  // 1. 行军多关节步态
  if (isMoving && !isStunned) {
    if (kind === 'humanoid') {
      const sL = Math.sin(phase);
      const cL = Math.cos(phase);
      const sR = Math.sin(phase + Math.PI);
      const cR = Math.cos(phase + Math.PI);

      pose.leftLeg.hipOrShoulderRot = -cL * 0.48;
      pose.leftLeg.kneeOrElbowRot = Math.max(0.05, sL * 0.65 + 0.18);

      pose.rightLeg.hipOrShoulderRot = -cR * 0.48;
      pose.rightLeg.kneeOrElbowRot = Math.max(0.05, sR * 0.65 + 0.18);

      pose.leftInFront = sL < 0;

      const stepBob = Math.abs(sL);
      pose.bobY = -stepBob * 2.2;
      pose.torsoRot = 0.06 + cL * 0.045;
      pose.headRot = -0.045 - cL * 0.025;

      const armSwing = cL * 0.28;
      pose.mainArm.hipOrShoulderRot += armSwing;
      if (!spec.offhandAtlasKey) {
        pose.leadArm.hipOrShoulderRot -= armSwing * 0.72;
      } else {
        pose.leadArm.hipOrShoulderRot -= armSwing * 0.2;
      }
    } else if (kind === 'cavalry') {
      const legPhases = [phase + 2.45, phase + 0.55, phase + Math.PI + 2.45, phase + Math.PI + 0.55];
      for (let i = 0; i < 4; i++) {
        const lp = legPhases[i];
        pose.horseLegs[i] = {
          hipOrShoulderRot: -Math.cos(lp) * 0.33,
          kneeOrElbowRot: Math.max(0.04, Math.sin(lp) * 0.45 + 0.12),
          wristOrAnkleRot: 0,
        };
      }
      pose.horseBobY = -Math.abs(Math.sin(phase + 0.35)) * 2.6;
      pose.horsePitch = Math.sin(phase + 0.6) * 0.075;
      pose.horseNeckRot = -Math.sin(phase + 0.2) * 0.11;
      pose.horseTailRot = 0.28 + Math.sin(phase * 1.5) * 0.2;

      const chargeArmed = u.chargeBonus > 0 && !u.firstHitUsed && u.outOfCombatTime >= 2.2;
      pose.riderTorsoRot = (chargeArmed ? 0.2 : 0.1) - pose.horsePitch * 0.5;
      pose.riderArm = chargeArmed
        ? { hipOrShoulderRot: -0.58, kneeOrElbowRot: -0.25, wristOrAnkleRot: 0.02 }
        : {
            hipOrShoulderRot: -0.44 + Math.cos(phase) * 0.08,
            kneeOrElbowRot: -0.35,
            wristOrAnkleRot: -0.06,
          };
    } else {
      const dist = u.travelDist > 0 ? u.travelDist : u.animTime * 40;
      pose.wheelRot = dist * 0.125;
      const bump = Math.sin(phase);
      pose.bobY = -Math.abs(bump) * 1.0;
      pose.chassisPitch = bump * 0.024;
    }
  } else if (!isStunned) {
    pose.torsoScaleY = 1 + idleWave * 0.02;
    pose.torsoScaleX = 1 - idleWave * 0.014;
    pose.torsoRot = idleWave * 0.016;
    pose.headRot = -idleWave * 0.014;
    if (kind === 'cavalry') {
      pose.horseNeckRot = idleWave * 0.04;
      pose.horseTailRot = 0.14 + Math.sin(u.animTime * 2.6 + u.id) * 0.08;
    } else if (kind === 'siege') {
      pose.wheelRot = u.travelDist * 0.125;
    }
  }

  // 2. 战斗招式多关节联动
  if (u.attackAnimTimer > 0) {
    const dur = Math.max(0.15, u.attackAnimDuration || 0.36);
    const p = 1 - Math.min(1, u.attackAnimTimer / dur);

    if (style === 'slash') {
      const stance = p < 0.75 ? 1 : (1 - p) / 0.25;
      pose.leftLeg = { hipOrShoulderRot: -0.4 * stance, kneeOrElbowRot: 0.35 * stance, wristOrAnkleRot: 0 };
      pose.rightLeg = { hipOrShoulderRot: 0.38 * stance, kneeOrElbowRot: 0.1 * stance, wristOrAnkleRot: 0 };
      pose.leftInFront = true;

      if (p < 0.3) {
        const k = p / 0.3;
        pose.torsoRot = -0.22 * k;
        pose.headRot = 0.18 * k;
        pose.mainArm = {
          hipOrShoulderRot: -0.38 - 1.15 * k,
          kneeOrElbowRot: -0.45,
          wristOrAnkleRot: -0.18 - 0.72 * k,
        };
      } else if (p < 0.64) {
        const k = (p - 0.3) / 0.34;
        const whip = 1 - (1 - k) * (1 - k) * (1 - k);
        pose.torsoRot = -0.22 + 0.5 * whip;
        pose.headRot = 0.18 - 0.32 * whip;
        pose.mainArm = {
          hipOrShoulderRot: -1.53 + 1.58 * whip,
          kneeOrElbowRot: -0.25,
          wristOrAnkleRot: -0.9 + 1.25 * whip,
        };
      } else {
        const back = (1 - p) / 0.36;
        pose.torsoRot = 0.26 * back;
        pose.mainArm = {
          hipOrShoulderRot: -0.38 + 0.43 * back,
          kneeOrElbowRot: -0.35,
          wristOrAnkleRot: -0.18 + 0.52 * back,
        };
      }
    } else if (style === 'thrust') {
      if (kind === 'cavalry') {
        if (p < 0.28) {
          const k = p / 0.28;
          pose.horsePitch = -0.08 * k;
          pose.horseNeckRot = -0.14 * k;
          pose.riderTorsoRot = -0.12 * k;
          pose.riderArm = { hipOrShoulderRot: 0.18 * k, kneeOrElbowRot: -0.6, wristOrAnkleRot: 0 };
        } else if (p < 0.58) {
          const k = (p - 0.28) / 0.3;
          const snap = Math.sin(Math.min(1, k * 1.15) * (Math.PI / 2));
          pose.horsePitch = -0.08 + 0.15 * snap;
          pose.riderTorsoRot = -0.12 + 0.36 * snap;
          pose.riderArm = {
            hipOrShoulderRot: 0.18 - 0.98 * snap,
            kneeOrElbowRot: -0.15,
            wristOrAnkleRot: 0.04,
          };
        } else {
          const back = (1 - p) / 0.42;
          pose.riderTorsoRot = 0.22 * back;
          pose.riderArm = {
            hipOrShoulderRot: -0.44 - 0.36 * back,
            kneeOrElbowRot: -0.3,
            wristOrAnkleRot: -0.04,
          };
        }
      } else {
        const stance = p < 0.75 ? 1 : (1 - p) / 0.25;
        pose.leftLeg = { hipOrShoulderRot: -0.46 * stance, kneeOrElbowRot: 0.4 * stance, wristOrAnkleRot: 0 };
        pose.rightLeg = { hipOrShoulderRot: 0.44 * stance, kneeOrElbowRot: 0.08 * stance, wristOrAnkleRot: 0 };
        pose.leftInFront = true;

        if (p < 0.28) {
          const k = p / 0.28;
          pose.torsoRot = -0.16 * k;
          pose.mainArm = { hipOrShoulderRot: 0.36 * k, kneeOrElbowRot: -0.8, wristOrAnkleRot: -0.05 };
        } else if (p < 0.58) {
          const k = (p - 0.28) / 0.3;
          const snap = Math.sin(Math.min(1, k * 1.15) * (Math.PI / 2));
          pose.torsoRot = -0.16 + 0.4 * snap;
          pose.headRot = -0.18 * snap;
          pose.mainArm = {
            hipOrShoulderRot: 0.36 - 1.24 * snap,
            kneeOrElbowRot: -0.1,
            wristOrAnkleRot: 0.02,
          };
        } else {
          const back = (1 - p) / 0.42;
          pose.torsoRot = 0.22 * back;
          pose.mainArm = {
            hipOrShoulderRot: -0.38 - 0.5 * back,
            kneeOrElbowRot: -0.35,
            wristOrAnkleRot: -0.12 * (1 - back),
          };
        }
      }
    } else if (style === 'bow') {
      if (spec.weapon === 'recurve_bow') {
        pose.leadArm = { hipOrShoulderRot: -1.04, kneeOrElbowRot: -0.12, wristOrAnkleRot: 0 };
        if (p < 0.45) {
          const k = p / 0.45;
          pose.bowDraw = k;
          pose.torsoRot = -0.08 * k;
          pose.mainArm = {
            hipOrShoulderRot: -0.95 + 0.85 * k,
            kneeOrElbowRot: -0.8,
            wristOrAnkleRot: 0,
          };
        } else {
          const k = (p - 0.45) / 0.55;
          pose.bowDraw = 0;
          const rec = Math.sin(k * Math.PI);
          pose.torsoRot = 0.06 * rec;
          pose.mainArm = {
            hipOrShoulderRot: -0.1 + 0.26 * rec,
            kneeOrElbowRot: -0.8,
            wristOrAnkleRot: 0,
          };
        }
      } else {
        if (p < 0.42) {
          const k = p / 0.42;
          pose.torsoRot = -0.06 * k;
          pose.mainArm = { hipOrShoulderRot: -0.76, kneeOrElbowRot: -0.35, wristOrAnkleRot: 0 };
        } else {
          const rec = Math.sin(((p - 0.42) / 0.58) * Math.PI);
          pose.torsoRot = -0.1 * rec;
          pose.mainArm = {
            hipOrShoulderRot: -0.76 - 0.2 * rec,
            kneeOrElbowRot: -0.35,
            wristOrAnkleRot: -0.14 * rec,
          };
        }
      }
    } else if (style === 'cast') {
      if (p < 0.4) {
        const k = p / 0.4;
        pose.bobY = -2.0 * k;
        pose.torsoRot = -0.12 * k;
        pose.mainArm = {
          hipOrShoulderRot: -0.38 - 0.92 * k,
          kneeOrElbowRot: -0.4,
          wristOrAnkleRot: -0.35 * k,
        };
      } else {
        const k = (p - 0.4) / 0.6;
        const wave = Math.sin(k * Math.PI);
        pose.torsoRot = 0.18 * wave;
        pose.mainArm = {
          hipOrShoulderRot: -1.3 + 0.95 * k,
          kneeOrElbowRot: -0.35,
          wristOrAnkleRot: 0.36 * wave,
        };
      }
    } else {
      pose.wheelRot = u.travelDist * 0.125;
      if (p < 0.34) {
        const k = p / 0.34;
        pose.throwArmRot = -0.18 - 0.26 * k;
        pose.projectileLoaded = true;
      } else if (p < 0.56) {
        const k = (p - 0.34) / 0.22;
        const whip = 1 - (1 - k) * (1 - k);
        pose.throwArmRot = -0.44 + 1.56 * whip;
        pose.projectileLoaded = k < 0.62;
        pose.chassisPitch = -0.09 * Math.sin(k * Math.PI);
        pose.bobY = -1.8 * Math.sin(k * Math.PI);
      } else {
        const k = (p - 0.56) / 0.44;
        pose.throwArmRot = 1.12 - 1.3 * k;
        pose.projectileLoaded = k > 0.88;
        pose.chassisPitch = 0.03 * Math.sin(k * Math.PI);
      }
    }
  }

  if (u.hitFlashTimer > 0) {
    const hf = u.hitFlashTimer / 0.16;
    pose.torsoScaleX *= 1 - 0.1 * hf;
    pose.torsoScaleY *= 1 + 0.1 * hf;
  }

  return pose;
}

// ======================= 图集部件绘制与运行时装配引擎 =======================

function getAtlasRect(group: AtlasGroup, partKey: string): AtlasSpriteRect | null {
  const table = RIG_ATLAS_MANIFEST.atlases[group] as Record<string, AtlasSpriteRect>;
  return table[partKey] ?? null;
}

function drawAtlasPart(
  ctx: CanvasRenderingContext2D,
  group: AtlasGroup,
  partKey: string,
  flashAlpha: number,
  extraScale = 1,
): void {
  const rect = getAtlasRect(group, partKey);
  if (!rect) return;
  const atlasFile = ATLAS_FILE_KEY[group];
  const img = assets.get('rigs', atlasFile);
  if (!img) return;

  const dw = rect.w * extraScale;
  const dh = rect.h * extraScale;
  const ox = -rect.px * extraScale;
  const oy = -rect.py * extraScale;

  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, ox, oy, dw, dh);

  if (flashAlpha > 0) {
    const flash = assets.getFlashSilhouette('rigs', atlasFile);
    if (flash) {
      ctx.save();
      ctx.globalAlpha *= flashAlpha;
      ctx.drawImage(flash, rect.x, rect.y, rect.w, rect.h, ox, oy, dw, dh);
      ctx.restore();
    }
  }
}

export class CharacterRigPainter {
  private previewCache = new Map<string, string>();

  public getUnitPreviewDataUrl(
    def: UnitEntity['def'],
    tier: 1 | 2 | 3 = 1,
    factionOverride?: VisualFaction,
  ): string | null {
    if (typeof document === 'undefined' || !assets.areRigAtlasesReady()) {
      return null;
    }
    const visFac: VisualFaction =
      factionOverride ?? (def.faction === 'militia' ? 'neutral' : def.faction);
    const key = `v3:${def.id}:${visFac}:t${tier}`;
    const hit = this.previewCache.get(key);
    if (hit) return hit;

    const dummy = {
      id: 7,
      def,
      owner: 'player' as const,
      visualFaction: visFac,
      armoryTier: tier,
      isHero: false,
      heroId: null,
      isBoss: false,
      isTreasureGuard: false,
      stunRemaining: 0,
      animTime: 0,
      attackAnimTimer: 0,
      attackAnimDuration: 0.36,
      hitFlashTimer: 0,
      chargeBonus: 0,
      firstHitUsed: false,
      outOfCombatTime: 3,
      travelDist: 0,
    } as unknown as UnitEntity;

    const off = document.createElement('canvas');
    off.width = 96;
    off.height = 92;
    const c = off.getContext('2d');
    if (!c) return null;

    const pose = computeMultiJointPose(dummy, false, 'slash');
    c.save();
    c.translate(45, 83);
    const drawH =
      def.cls === 'siege' || def.cls === 'cav' || def.id === 'wei_unique'
        ? 64
        : 66;
    this.drawCharacter(c, dummy, drawH, pose, 0);
    c.restore();

    const url = off.toDataURL('image/png');
    this.previewCache.set(key, url);
    return url;
  }

  public drawCharacter(
    ctx: CanvasRenderingContext2D,
    u: UnitEntity,
    drawH: number,
    pose: MultiJointPose,
    flashAlpha: number,
  ): boolean {
    if (!assets.areRigAtlasesReady()) return false;
    const spec = resolveCharacterSpec(u);

    if (spec.archetype === 'cavalry') {
      this.renderCavalry(ctx, spec, drawH, pose, flashAlpha);
      return true;
    }
    if (spec.archetype === 'siege') {
      this.renderSiege(ctx, spec, drawH, pose, flashAlpha);
      return true;
    }
    this.renderHumanoid(ctx, spec, u, drawH, pose, flashAlpha);
    return true;
  }

  private renderHumanoid(
    ctx: CanvasRenderingContext2D,
    spec: CharacterVisualSpec,
    u: UnitEntity,
    drawH: number,
    pose: MultiJointPose,
    flashAlpha: number,
  ): void {
    const hmeta = RIG_ATLAS_MANIFEST.humanoids[spec.humanoidId];
    const group: AtlasGroup = hmeta.atlas;
    const pfx = hmeta.prefix;
    const scale = drawH / hmeta.fullSize[1];
    const sock = hmeta.sockets;
    const legAmp = hmeta.robed ? 0.36 : 0.82;

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(0, -hmeta.groundSpan + pose.bobY / scale);

    // 0. 术士/儒将柔和元素灵晕
    if (spec.auraColor) {
      const pulse = 0.88 + Math.sin(u.animTime * 4.2 + u.id) * 0.12;
      ctx.save();
      ctx.fillStyle = spec.auraColor;
      ctx.beginPath();
      ctx.ellipse(0, -hmeta.fullSize[1] * 0.32, 74 * pulse, 92 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 1. 双腿战靴交替迈步与抬膝离地
    const drawBootLeg = (hipX: number, partName: string, chain: JointChain2D) => {
      const rot = chain.hipOrShoulderRot * legAmp;
      const liftY = -Math.max(0, chain.kneeOrElbowRot - 0.15) * (hmeta.robed ? 8 : 22);
      ctx.save();
      ctx.translate(hipX, liftY);
      ctx.rotate(rot);
      drawAtlasPart(ctx, group, `${pfx}.${partName}`, flashAlpha);
      ctx.restore();
    };

    if (pose.leftInFront) {
      drawBootLeg(sock.rightHip[0], 'rightLeg', pose.rightLeg);
      drawBootLeg(sock.leftHip[0], 'leftLeg', pose.leftLeg);
    } else {
      drawBootLeg(sock.leftHip[0], 'leftLeg', pose.leftLeg);
      drawBootLeg(sock.rightHip[0], 'rightLeg', pose.rightLeg);
    }

    // 2. 腰脊枢轴之上的胸甲、双臂、头颅与名兵兽盾
    ctx.save();
    ctx.rotate(pose.torsoRot);
    ctx.scale(pose.torsoScaleX, pose.torsoScaleY);

    // 2a. 远侧副手（挽弓 / 护盾 / 空掌摆臂）
    const leadRot = pose.leadArm.hipOrShoulderRot;
    const lCos = Math.cos(leadRot);
    const lSin = Math.sin(leadRot);
    const leadWristX =
      sock.leadShoulder[0] +
      sock.leadWristOffset[0] * lCos -
      sock.leadWristOffset[1] * lSin;
    const leadWristY =
      sock.leadShoulder[1] +
      sock.leadWristOffset[0] * lSin +
      sock.leadWristOffset[1] * lCos;

    ctx.save();
    ctx.translate(sock.leadShoulder[0], sock.leadShoulder[1]);
    ctx.rotate(leadRot);
    drawAtlasPart(ctx, group, `${pfx}.leadArm`, flashAlpha);
    ctx.restore();

    if (spec.offhandAtlasKey === 'recurve_bow') {
      ctx.save();
      ctx.translate(leadWristX + 8, leadWristY);
      drawAtlasPart(ctx, 'weapons', 'recurve_bow', flashAlpha, 0.92);
      ctx.restore();
    }

    // 2b. 胸甲躯干与披风
    drawAtlasPart(ctx, group, `${pfx}.torso`, flashAlpha);

    // 2c. 饕餮浮雕兽面盾（置于胸前护卫位，不遮脸且不挡近侧挥刀臂）
    if (spec.offhandAtlasKey && spec.offhandAtlasKey !== 'recurve_bow') {
      ctx.save();
      ctx.translate(leadWristX + 10, leadWristY + 4);
      ctx.rotate(0.06);
      drawAtlasPart(ctx, 'weapons', spec.offhandAtlasKey, flashAlpha, 0.86);
      ctx.restore();
    }

    // 2d. 颈部关节 -> 头盔/冠冕与长髯
    ctx.save();
    ctx.translate(sock.neck[0], sock.neck[1]);
    ctx.rotate(pose.headRot);
    drawAtlasPart(ctx, group, `${pfx}.head`, flashAlpha);
    ctx.restore();

    // 2e. 计算近侧主手手腕坐标并绘制动态拉弓搭箭
    const mainRot = pose.mainArm.hipOrShoulderRot;
    const mCos = Math.cos(mainRot);
    const mSin = Math.sin(mainRot);
    const mainWristX =
      sock.mainShoulder[0] +
      sock.mainWristOffset[0] * mCos -
      sock.mainWristOffset[1] * mSin;
    const mainWristY =
      sock.mainShoulder[1] +
      sock.mainWristOffset[0] * mSin +
      sock.mainWristOffset[1] * mCos;

    if (spec.offhandAtlasKey === 'recurve_bow' && pose.bowDraw > 0.03) {
      const bowX = leadWristX + 8;
      const bowY = leadWristY;
      ctx.save();
      ctx.strokeStyle = '#F5EFE0';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(bowX - 28, bowY - 56);
      ctx.lineTo(mainWristX, mainWristY);
      ctx.lineTo(bowX - 28, bowY + 56);
      ctx.stroke();

      const ang = Math.atan2(bowY - mainWristY, bowX + 14 - mainWristX);
      const tipX = mainWristX + Math.cos(ang) * 86;
      const tipY = mainWristY + Math.sin(ang) * 86;
      ctx.strokeStyle = '#2B1E18';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(mainWristX, mainWristY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.strokeStyle = '#E0B978';
      ctx.lineWidth = 3.6;
      ctx.stroke();
      ctx.fillStyle = u.visualFaction === 'wu' ? '#FF6A2B' : '#D47AFF';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2f. 近侧主手臂 + 手腕名兵（先画主手，兵柄贴合掌心或握在拳中）
    ctx.save();
    ctx.translate(sock.mainShoulder[0], sock.mainShoulder[1]);
    ctx.rotate(mainRot);
    drawAtlasPart(ctx, group, `${pfx}.mainArm`, flashAlpha);
    ctx.restore();

    if (spec.weaponAtlasKey) {
      ctx.save();
      ctx.translate(mainWristX, mainWristY);
      const wRot =
        spec.weapon === 'crossbow' || spec.weapon === 'repeat_crossbow'
          ? pose.mainArm.wristOrAnkleRot - 0.06
          : mainRot * 0.65 + pose.mainArm.wristOrAnkleRot;
      ctx.rotate(wRot);
      drawAtlasPart(ctx, 'weapons', spec.weaponAtlasKey, flashAlpha, 0.9);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  private renderCavalry(
    ctx: CanvasRenderingContext2D,
    spec: CharacterVisualSpec,
    drawH: number,
    pose: MultiJointPose,
    flashAlpha: number,
  ): void {
    const hkey = spec.horseCoat ?? 'bay';
    const horseMeta = RIG_ATLAS_MANIFEST.horses[hkey];
    const riderMeta = RIG_ATLAS_MANIFEST.humanoids[spec.humanoidId];
    const rGroup: AtlasGroup = riderMeta.atlas;
    const rPfx = riderMeta.prefix;

    const scale = (drawH * 1.08) / horseMeta.fullSize[1];
    const hs = horseMeta.sockets;
    const rs = riderMeta.sockets;

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(0, -horseMeta.groundSpan + pose.horseBobY / scale);
    ctx.rotate(pose.horsePitch);

    const drawHorseLeg = (sockPt: readonly [number, number], part: string, chain: JointChain2D) => {
      ctx.save();
      ctx.translate(sockPt[0], sockPt[1]);
      ctx.rotate(chain.hipOrShoulderRot);
      drawAtlasPart(ctx, 'mounts', `horse_${hkey}.${part}`, flashAlpha);
      ctx.restore();
    };

    // 1. 远侧前后马腿 + 马尾 + 战马躯干马鞍
    drawHorseLeg(hs.hindFar, 'hindFar', pose.horseLegs[0]);
    drawHorseLeg(hs.foreFar, 'foreFar', pose.horseLegs[1]);

    ctx.save();
    ctx.translate(hs.tail[0], hs.tail[1]);
    ctx.rotate(pose.horseTailRot);
    drawAtlasPart(ctx, 'mounts', `horse_${hkey}.tail`, flashAlpha);
    ctx.restore();

    drawAtlasPart(ctx, 'mounts', `horse_${hkey}.barrel`, flashAlpha);

    // 2. 鞍上骑手（深坐鞍槽 + 踏镫右腿 + 胸甲头盔）
    const rScale = 0.78;
    ctx.save();
    ctx.translate(hs.saddle[0], hs.saddle[1]);
    ctx.scale(rScale, rScale);

    ctx.save();
    ctx.translate(8, -4);
    ctx.rotate(-0.38);
    drawAtlasPart(ctx, rGroup, `${rPfx}.rightLeg`, flashAlpha, 0.92);
    ctx.restore();

    ctx.rotate(pose.riderTorsoRot);
    drawAtlasPart(ctx, rGroup, `${rPfx}.torso`, flashAlpha);

    ctx.save();
    ctx.translate(rs.neck[0], rs.neck[1]);
    ctx.rotate(-pose.riderTorsoRot * 0.45);
    drawAtlasPart(ctx, rGroup, `${rPfx}.head`, flashAlpha);
    ctx.restore();
    ctx.restore();

    // 3. 马颈与马首关节 + 近侧前后双马腿
    ctx.save();
    ctx.translate(hs.neck[0], hs.neck[1]);
    ctx.rotate(pose.horseNeckRot);
    drawAtlasPart(ctx, 'mounts', `horse_${hkey}.neckHead`, flashAlpha);
    ctx.restore();

    drawHorseLeg(hs.hindNear, 'hindNear', pose.horseLegs[2]);
    drawHorseLeg(hs.foreNear, 'foreNear', pose.horseLegs[3]);

    // 4. 最前景：骑手主手臂与超长冲锋骑枪
    ctx.save();
    ctx.translate(hs.saddle[0], hs.saddle[1]);
    ctx.scale(rScale, rScale);
    ctx.rotate(pose.riderTorsoRot);

    const armRot = pose.riderArm.hipOrShoulderRot;
    const aCos = Math.cos(armRot);
    const aSin = Math.sin(armRot);
    const wx =
      rs.mainShoulder[0] +
      rs.mainWristOffset[0] * aCos -
      rs.mainWristOffset[1] * aSin;
    const wy =
      rs.mainShoulder[1] +
      rs.mainWristOffset[0] * aSin +
      rs.mainWristOffset[1] * aCos;

    ctx.save();
    ctx.translate(rs.mainShoulder[0], rs.mainShoulder[1]);
    ctx.rotate(armRot);
    drawAtlasPart(ctx, rGroup, `${rPfx}.mainArm`, flashAlpha);
    ctx.restore();

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(pose.riderArm.wristOrAnkleRot);
    drawAtlasPart(ctx, 'weapons', 'cavalry_lance', flashAlpha, 1.04);
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  private renderSiege(
    ctx: CanvasRenderingContext2D,
    spec: CharacterVisualSpec,
    drawH: number,
    pose: MultiJointPose,
    flashAlpha: number,
  ): void {
    const sm = RIG_ATLAS_MANIFEST.siege;
    const scale = (drawH * 1.08) / sm.chassisSize[1];

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(0, -sm.wheelRadius * 0.56 + pose.bobY / scale);
    ctx.rotate(pose.chassisPitch);

    // 1. 远侧双压暗车轮（先等轴水平压缩 0.84，再在内部 360° 旋转轮辐！）
    for (const [ax, ay] of sm.farWheelAxles) {
      ctx.save();
      ctx.translate(ax, ay);
      ctx.scale(0.84, 1);
      ctx.rotate(pose.wheelRot + 0.32);
      drawAtlasPart(ctx, 'mounts', 'siege.wheel_far', flashAlpha, 0.46);
      ctx.restore();
    }

    // 2. 3/4 等轴木构底架（含远侧右立柱）
    drawAtlasPart(ctx, 'mounts', 'siege.chassis', flashAlpha);

    // 3. 绕顶横梁轴承旋转的抛石长臂（发射脱弹后自动切换空木勺！）
    const armKey = pose.projectileLoaded
      ? (spec.siegeArmKey ?? 'siege.arm_stone')
      : 'siege.arm_empty';
    ctx.save();
    ctx.translate(sm.armPivotOnChassis[0], sm.armPivotOnChassis[1]);
    ctx.rotate(pose.throwArmRot);
    drawAtlasPart(ctx, 'mounts', armKey, flashAlpha, 0.82);
    ctx.restore();

    // 4. 近侧左立柱前景遮罩（真实夹持抛石臂）
    drawAtlasPart(ctx, 'mounts', 'siege.chassis_front', flashAlpha);

    // 5. 近侧 12 辐包铁木轮（360° 连续滚动）
    for (const [ax, ay] of sm.nearWheelAxles) {
      ctx.save();
      ctx.translate(ax, ay);
      ctx.scale(0.84, 1);
      ctx.rotate(pose.wheelRot);
      drawAtlasPart(ctx, 'mounts', 'siege.wheel', flashAlpha, 0.5);
      ctx.restore();
    }

    ctx.restore();
  }
}

export const characterRigPainter = new CharacterRigPainter();
