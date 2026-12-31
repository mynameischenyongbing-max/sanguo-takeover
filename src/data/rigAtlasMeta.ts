// 自动生成的三国手绘厚涂骨骼拆件图集坐标与关节枢轴元数据（请勿手改）
export interface AtlasSpriteRect {
  x: number;
  y: number;
  w: number;
  h: number;
  px: number;
  py: number;
}

export interface HumanoidRigMeta {
  atlas: 'heroes' | 'soldiers';
  prefix: string;
  robed: boolean;
  fullSize: [number, number];
  groundSpan: number;
  sockets: {
    neck: [number, number];
    mainShoulder: [number, number];
    leadShoulder: [number, number];
    mainWristOffset: [number, number];
    leadWristOffset: [number, number];
    leftHip: [number, number];
    rightHip: [number, number];
  };
}

export interface HorseRigMeta {
  fullSize: [number, number];
  groundSpan: number;
  sockets: {
    saddle: [number, number];
    tail: [number, number];
    neck: [number, number];
    hindFar: [number, number];
    foreFar: [number, number];
    hindNear: [number, number];
    foreNear: [number, number];
  };
}

export const RIG_ATLAS_MANIFEST = {
  "atlases": {
    "heroes": {
      "cao_cao.torso": {
        "x": 4,
        "y": 4,
        "w": 166,
        "h": 195,
        "px": 116.0,
        "py": 134.0
      },
      "zhuge_liang.head": {
        "x": 174,
        "y": 4,
        "w": 154,
        "h": 193,
        "px": 97.0,
        "py": 168.0
      },
      "zhang_liao.torso": {
        "x": 332,
        "y": 4,
        "w": 161,
        "h": 193,
        "px": 110.0,
        "py": 134.0
      },
      "zhou_yu.torso": {
        "x": 497,
        "y": 4,
        "w": 127,
        "h": 189,
        "px": 62.0,
        "py": 182.0
      },
      "guo_jia.torso": {
        "x": 628,
        "y": 4,
        "w": 144,
        "h": 183,
        "px": 82.0,
        "py": 176.0
      },
      "guan_yu.head": {
        "x": 776,
        "y": 4,
        "w": 171,
        "h": 181,
        "px": 107.0,
        "py": 136.0
      },
      "zhang_fei.torso": {
        "x": 951,
        "y": 4,
        "w": 177,
        "h": 179,
        "px": 112.0,
        "py": 127.0
      },
      "sun_ce.torso": {
        "x": 1132,
        "y": 4,
        "w": 172,
        "h": 169,
        "px": 112.0,
        "py": 119.0
      },
      "zhang_jiao.head": {
        "x": 1308,
        "y": 4,
        "w": 152,
        "h": 165,
        "px": 91.0,
        "py": 140.0
      },
      "zhou_yu.mainArm": {
        "x": 1464,
        "y": 4,
        "w": 68,
        "h": 163,
        "px": 57.62,
        "py": 17.48
      },
      "zhou_yu.leadArm": {
        "x": 4,
        "y": 203,
        "w": 61,
        "h": 163,
        "px": 9.25,
        "py": 17.48
      },
      "guo_jia.mainArm": {
        "x": 69,
        "y": 203,
        "w": 63,
        "h": 157,
        "px": 53.29,
        "py": 16.82
      },
      "guo_jia.leadArm": {
        "x": 136,
        "y": 203,
        "w": 59,
        "h": 157,
        "px": 8.54,
        "py": 16.82
      },
      "zhang_jiao.torso": {
        "x": 199,
        "y": 203,
        "w": 132,
        "h": 152,
        "px": 73.0,
        "py": 145.0
      },
      "cao_cao.head": {
        "x": 335,
        "y": 203,
        "w": 107,
        "h": 151,
        "px": 57.0,
        "py": 126.0
      },
      "sun_ce.head": {
        "x": 446,
        "y": 203,
        "w": 164,
        "h": 147,
        "px": 92.0,
        "py": 139.0
      },
      "zhang_fei.head": {
        "x": 614,
        "y": 203,
        "w": 124,
        "h": 144,
        "px": 62.0,
        "py": 119.0
      },
      "zhuge_liang.torso": {
        "x": 742,
        "y": 203,
        "w": 137,
        "h": 139,
        "px": 78.0,
        "py": 132.0
      },
      "gan_ning.head": {
        "x": 883,
        "y": 203,
        "w": 166,
        "h": 139,
        "px": 107.5,
        "py": 131.0
      },
      "zhang_liao.head": {
        "x": 1053,
        "y": 203,
        "w": 134,
        "h": 134,
        "px": 77.0,
        "py": 126.0
      },
      "zhou_yu.head": {
        "x": 1191,
        "y": 203,
        "w": 117,
        "h": 134,
        "px": 54.0,
        "py": 126.0
      },
      "cao_cao.mainArm": {
        "x": 1312,
        "y": 203,
        "w": 54,
        "h": 131,
        "px": 42.63,
        "py": 17.53
      },
      "cao_cao.leadArm": {
        "x": 1370,
        "y": 203,
        "w": 49,
        "h": 131,
        "px": 10.38,
        "py": 17.53
      },
      "zhang_liao.mainArm": {
        "x": 1423,
        "y": 203,
        "w": 51,
        "h": 131,
        "px": 40.48,
        "py": 17.53
      },
      "zhang_liao.leadArm": {
        "x": 1478,
        "y": 203,
        "w": 53,
        "h": 131,
        "px": 9.48,
        "py": 17.53
      },
      "gan_ning.torso": {
        "x": 4,
        "y": 370,
        "w": 142,
        "h": 130,
        "px": 79.5,
        "py": 123.0
      },
      "guo_jia.head": {
        "x": 150,
        "y": 370,
        "w": 145,
        "h": 129,
        "px": 82.0,
        "py": 121.0
      },
      "zhang_jiao.mainArm": {
        "x": 299,
        "y": 370,
        "w": 73,
        "h": 127,
        "px": 63.44,
        "py": 16.1
      },
      "zhang_jiao.leadArm": {
        "x": 376,
        "y": 370,
        "w": 56,
        "h": 127,
        "px": 9.44,
        "py": 16.1
      },
      "zhang_fei.mainArm": {
        "x": 436,
        "y": 370,
        "w": 50,
        "h": 124,
        "px": 38.63,
        "py": 16.49
      },
      "zhang_fei.leadArm": {
        "x": 490,
        "y": 370,
        "w": 62,
        "h": 124,
        "px": 10.38,
        "py": 16.49
      },
      "gan_ning.mainArm": {
        "x": 556,
        "y": 370,
        "w": 55,
        "h": 120,
        "px": 44.06,
        "py": 17.09
      },
      "gan_ning.leadArm": {
        "x": 615,
        "y": 370,
        "w": 62,
        "h": 120,
        "px": 9.93,
        "py": 17.09
      },
      "guan_yu.torso": {
        "x": 681,
        "y": 370,
        "w": 137,
        "h": 117,
        "px": 73.0,
        "py": 110.0
      },
      "sun_ce.mainArm": {
        "x": 822,
        "y": 370,
        "w": 52,
        "h": 117,
        "px": 40.37,
        "py": 17.43
      },
      "sun_ce.leadArm": {
        "x": 878,
        "y": 370,
        "w": 56,
        "h": 117,
        "px": 10.62,
        "py": 17.43
      },
      "zhuge_liang.mainArm": {
        "x": 938,
        "y": 370,
        "w": 66,
        "h": 113,
        "px": 56.44,
        "py": 16.99
      },
      "zhuge_liang.leadArm": {
        "x": 1008,
        "y": 370,
        "w": 55,
        "h": 113,
        "px": 9.44,
        "py": 16.99
      },
      "guan_yu.mainArm": {
        "x": 1067,
        "y": 370,
        "w": 58,
        "h": 107,
        "px": 47.11,
        "py": 16.49
      },
      "guan_yu.leadArm": {
        "x": 1129,
        "y": 370,
        "w": 60,
        "h": 107,
        "px": 9.86,
        "py": 16.49
      },
      "cao_cao.leftLeg": {
        "x": 1193,
        "y": 370,
        "w": 147,
        "h": 86,
        "px": 75.0,
        "py": 3
      },
      "zhang_liao.leftLeg": {
        "x": 1344,
        "y": 370,
        "w": 139,
        "h": 86,
        "px": 68.0,
        "py": 3
      },
      "sun_ce.leftLeg": {
        "x": 4,
        "y": 504,
        "w": 135,
        "h": 86,
        "px": 65.0,
        "py": 3
      },
      "gan_ning.leftLeg": {
        "x": 143,
        "y": 504,
        "w": 71,
        "h": 84,
        "px": 32.0,
        "py": 3
      },
      "guan_yu.leftLeg": {
        "x": 218,
        "y": 504,
        "w": 45,
        "h": 81,
        "px": 24.0,
        "py": 3
      },
      "zhang_fei.leftLeg": {
        "x": 267,
        "y": 504,
        "w": 148,
        "h": 81,
        "px": 72.0,
        "py": 3
      },
      "gan_ning.rightLeg": {
        "x": 419,
        "y": 504,
        "w": 63,
        "h": 79,
        "px": 32.0,
        "py": 3
      },
      "guan_yu.rightLeg": {
        "x": 486,
        "y": 504,
        "w": 88,
        "h": 76,
        "px": 48.0,
        "py": 3
      },
      "cao_cao.rightLeg": {
        "x": 578,
        "y": 504,
        "w": 24,
        "h": 58,
        "px": 11.0,
        "py": 3
      },
      "zhang_liao.rightLeg": {
        "x": 606,
        "y": 504,
        "w": 18,
        "h": 55,
        "px": 8.0,
        "py": 3
      },
      "zhang_fei.rightLeg": {
        "x": 628,
        "y": 504,
        "w": 18,
        "h": 51,
        "px": 8.0,
        "py": 3
      },
      "sun_ce.rightLeg": {
        "x": 650,
        "y": 504,
        "w": 18,
        "h": 49,
        "px": 8.0,
        "py": 3
      },
      "zhou_yu.leftLeg": {
        "x": 672,
        "y": 504,
        "w": 53,
        "h": 37,
        "px": 31.0,
        "py": 3
      },
      "zhuge_liang.leftLeg": {
        "x": 729,
        "y": 504,
        "w": 54,
        "h": 36,
        "px": 31.0,
        "py": 3
      },
      "guo_jia.leftLeg": {
        "x": 787,
        "y": 504,
        "w": 53,
        "h": 36,
        "px": 32.0,
        "py": 3
      },
      "zhang_jiao.leftLeg": {
        "x": 844,
        "y": 504,
        "w": 66,
        "h": 35,
        "px": 32.0,
        "py": 3
      },
      "zhou_yu.rightLeg": {
        "x": 914,
        "y": 504,
        "w": 72,
        "h": 32,
        "px": 41.0,
        "py": 3
      },
      "zhuge_liang.rightLeg": {
        "x": 990,
        "y": 504,
        "w": 71,
        "h": 31,
        "px": 39.0,
        "py": 3
      },
      "guo_jia.rightLeg": {
        "x": 1065,
        "y": 504,
        "w": 72,
        "h": 31,
        "px": 40.0,
        "py": 3
      },
      "zhang_jiao.rightLeg": {
        "x": 1141,
        "y": 504,
        "w": 63,
        "h": 29,
        "px": 37.0,
        "py": 3
      }
    },
    "soldiers": {
      "shu_unique.torso": {
        "x": 4,
        "y": 4,
        "w": 151,
        "h": 182,
        "px": 101.0,
        "py": 125.0
      },
      "wu_unique.torso": {
        "x": 159,
        "y": 4,
        "w": 151,
        "h": 182,
        "px": 101.0,
        "py": 125.0
      },
      "wei_elite.torso": {
        "x": 314,
        "y": 4,
        "w": 151,
        "h": 182,
        "px": 101.0,
        "py": 125.0
      },
      "shu_mage.torso": {
        "x": 469,
        "y": 4,
        "w": 112,
        "h": 167,
        "px": 57.0,
        "py": 160.0
      },
      "wei_mage.torso": {
        "x": 585,
        "y": 4,
        "w": 109,
        "h": 166,
        "px": 56.5,
        "py": 159.0
      },
      "ht_mage.torso": {
        "x": 698,
        "y": 4,
        "w": 109,
        "h": 166,
        "px": 56.5,
        "py": 159.0
      },
      "wu_mage.torso": {
        "x": 811,
        "y": 4,
        "w": 110,
        "h": 162,
        "px": 55.0,
        "py": 155.0
      },
      "wu_inf.head": {
        "x": 925,
        "y": 4,
        "w": 121,
        "h": 146,
        "px": 70.0,
        "py": 138.0
      },
      "shu_inf.head": {
        "x": 1050,
        "y": 4,
        "w": 118,
        "h": 144,
        "px": 70.0,
        "py": 136.0
      },
      "shu_mage.leadArm": {
        "x": 1172,
        "y": 4,
        "w": 69,
        "h": 143,
        "px": 10.05,
        "py": 15.56
      },
      "wei_inf.head": {
        "x": 1245,
        "y": 4,
        "w": 119,
        "h": 142,
        "px": 71.0,
        "py": 134.0
      },
      "wei_mage.leadArm": {
        "x": 1368,
        "y": 4,
        "w": 69,
        "h": 141,
        "px": 9.93,
        "py": 15.94
      },
      "ht_mage.leadArm": {
        "x": 1441,
        "y": 4,
        "w": 69,
        "h": 141,
        "px": 9.93,
        "py": 15.94
      },
      "shu_unique.head": {
        "x": 1514,
        "y": 4,
        "w": 143,
        "h": 140,
        "px": 88.0,
        "py": 132.0
      },
      "wu_unique.head": {
        "x": 4,
        "y": 190,
        "w": 143,
        "h": 140,
        "px": 88.0,
        "py": 132.0
      },
      "wei_elite.head": {
        "x": 151,
        "y": 190,
        "w": 143,
        "h": 140,
        "px": 88.0,
        "py": 132.0
      },
      "shu_mage.mainArm": {
        "x": 298,
        "y": 190,
        "w": 74,
        "h": 139,
        "px": 62.92,
        "py": 11.56
      },
      "wei_mage.mainArm": {
        "x": 376,
        "y": 190,
        "w": 75,
        "h": 138,
        "px": 64.06,
        "py": 12.94
      },
      "ht_mage.mainArm": {
        "x": 455,
        "y": 190,
        "w": 75,
        "h": 138,
        "px": 64.06,
        "py": 12.94
      },
      "wu_mage.head": {
        "x": 534,
        "y": 190,
        "w": 122,
        "h": 137,
        "px": 61.0,
        "py": 129.0
      },
      "wu_mage.mainArm": {
        "x": 660,
        "y": 190,
        "w": 73,
        "h": 137,
        "px": 61.37,
        "py": 16.0
      },
      "wu_mage.leadArm": {
        "x": 737,
        "y": 190,
        "w": 73,
        "h": 137,
        "px": 10.62,
        "py": 16.0
      },
      "ht_skel.head": {
        "x": 814,
        "y": 190,
        "w": 126,
        "h": 136,
        "px": 70.0,
        "py": 128.0
      },
      "treasure_guard.head": {
        "x": 944,
        "y": 190,
        "w": 148,
        "h": 133,
        "px": 85.0,
        "py": 108.0
      },
      "wei_mage.head": {
        "x": 1096,
        "y": 190,
        "w": 105,
        "h": 132,
        "px": 58.5,
        "py": 124.0
      },
      "ht_mage.head": {
        "x": 1205,
        "y": 190,
        "w": 105,
        "h": 132,
        "px": 58.5,
        "py": 124.0
      },
      "shu_bow.head": {
        "x": 1314,
        "y": 190,
        "w": 131,
        "h": 128,
        "px": 80.0,
        "py": 120.0
      },
      "wu_bow.head": {
        "x": 1449,
        "y": 190,
        "w": 141,
        "h": 128,
        "px": 82.0,
        "py": 120.0
      },
      "shu_mage.head": {
        "x": 1594,
        "y": 190,
        "w": 104,
        "h": 124,
        "px": 57.0,
        "py": 116.0
      },
      "treasure_guard.torso": {
        "x": 4,
        "y": 334,
        "w": 151,
        "h": 123,
        "px": 87.0,
        "py": 116.0
      },
      "shu_unique.mainArm": {
        "x": 159,
        "y": 334,
        "w": 45,
        "h": 122,
        "px": 34.15,
        "py": 17.31
      },
      "shu_unique.leadArm": {
        "x": 208,
        "y": 334,
        "w": 57,
        "h": 122,
        "px": 9.77,
        "py": 17.31
      },
      "militia.torso": {
        "x": 269,
        "y": 334,
        "w": 83,
        "h": 122,
        "px": 44.0,
        "py": 115.0
      },
      "ht_skel.torso": {
        "x": 356,
        "y": 334,
        "w": 105,
        "h": 122,
        "px": 51.0,
        "py": 115.0
      },
      "wu_unique.mainArm": {
        "x": 465,
        "y": 334,
        "w": 45,
        "h": 122,
        "px": 34.15,
        "py": 17.31
      },
      "wu_unique.leadArm": {
        "x": 514,
        "y": 334,
        "w": 57,
        "h": 122,
        "px": 9.77,
        "py": 17.31
      },
      "wei_elite.mainArm": {
        "x": 575,
        "y": 334,
        "w": 45,
        "h": 122,
        "px": 34.15,
        "py": 17.31
      },
      "wei_elite.leadArm": {
        "x": 624,
        "y": 334,
        "w": 57,
        "h": 122,
        "px": 9.77,
        "py": 17.31
      },
      "wei_inf.torso": {
        "x": 685,
        "y": 334,
        "w": 117,
        "h": 121,
        "px": 65.0,
        "py": 114.0
      },
      "militia.head": {
        "x": 806,
        "y": 334,
        "w": 117,
        "h": 120,
        "px": 69.0,
        "py": 112.0
      },
      "shu_inf.torso": {
        "x": 927,
        "y": 334,
        "w": 113,
        "h": 119,
        "px": 62.0,
        "py": 112.0
      },
      "shu_bow.torso": {
        "x": 1044,
        "y": 334,
        "w": 119,
        "h": 119,
        "px": 74.0,
        "py": 112.0
      },
      "wu_bow.torso": {
        "x": 1167,
        "y": 334,
        "w": 121,
        "h": 119,
        "px": 74.0,
        "py": 112.0
      },
      "wu_inf.torso": {
        "x": 1292,
        "y": 334,
        "w": 118,
        "h": 117,
        "px": 65.0,
        "py": 110.0
      },
      "militia.mainArm": {
        "x": 1414,
        "y": 334,
        "w": 57,
        "h": 113,
        "px": 48.51,
        "py": 15.17
      },
      "militia.leadArm": {
        "x": 1475,
        "y": 334,
        "w": 56,
        "h": 113,
        "px": 8.26,
        "py": 15.17
      },
      "treasure_guard.mainArm": {
        "x": 1535,
        "y": 334,
        "w": 83,
        "h": 113,
        "px": 71.74,
        "py": 14.89
      },
      "treasure_guard.leadArm": {
        "x": 1622,
        "y": 334,
        "w": 61,
        "h": 113,
        "px": 10.24,
        "py": 14.89
      },
      "ht_skel.mainArm": {
        "x": 1687,
        "y": 334,
        "w": 59,
        "h": 112,
        "px": 49.95,
        "py": 16.27
      },
      "ht_skel.leadArm": {
        "x": 4,
        "y": 461,
        "w": 56,
        "h": 112,
        "px": 7.83,
        "py": 16.27
      },
      "wei_inf.mainArm": {
        "x": 64,
        "y": 461,
        "w": 64,
        "h": 111,
        "px": 54.84,
        "py": 16.66
      },
      "wei_inf.leadArm": {
        "x": 132,
        "y": 461,
        "w": 55,
        "h": 111,
        "px": 7.97,
        "py": 16.66
      },
      "shu_inf.mainArm": {
        "x": 191,
        "y": 461,
        "w": 62,
        "h": 109,
        "px": 53.22,
        "py": 16.66
      },
      "shu_inf.leadArm": {
        "x": 257,
        "y": 461,
        "w": 56,
        "h": 109,
        "px": 8.59,
        "py": 16.66
      },
      "shu_bow.mainArm": {
        "x": 317,
        "y": 461,
        "w": 52,
        "h": 109,
        "px": 43.03,
        "py": 15.5
      },
      "shu_bow.leadArm": {
        "x": 373,
        "y": 461,
        "w": 59,
        "h": 109,
        "px": 7.78,
        "py": 15.5
      },
      "wu_bow.mainArm": {
        "x": 436,
        "y": 461,
        "w": 56,
        "h": 109,
        "px": 46.4,
        "py": 15.5
      },
      "wu_bow.leadArm": {
        "x": 496,
        "y": 461,
        "w": 56,
        "h": 109,
        "px": 8.4,
        "py": 15.5
      },
      "wu_inf.mainArm": {
        "x": 556,
        "y": 461,
        "w": 62,
        "h": 107,
        "px": 53.22,
        "py": 16.66
      },
      "wu_inf.leadArm": {
        "x": 622,
        "y": 461,
        "w": 56,
        "h": 107,
        "px": 8.59,
        "py": 16.66
      },
      "shu_unique.leftLeg": {
        "x": 682,
        "y": 461,
        "w": 54,
        "h": 85,
        "px": 29.0,
        "py": 3
      },
      "wu_unique.leftLeg": {
        "x": 740,
        "y": 461,
        "w": 54,
        "h": 85,
        "px": 29.0,
        "py": 3
      },
      "wei_elite.leftLeg": {
        "x": 798,
        "y": 461,
        "w": 54,
        "h": 85,
        "px": 29.0,
        "py": 3
      },
      "shu_inf.leftLeg": {
        "x": 856,
        "y": 461,
        "w": 78,
        "h": 82,
        "px": 45.0,
        "py": 3
      },
      "wei_inf.leftLeg": {
        "x": 938,
        "y": 461,
        "w": 78,
        "h": 82,
        "px": 45.0,
        "py": 3
      },
      "wu_inf.leftLeg": {
        "x": 1020,
        "y": 461,
        "w": 77,
        "h": 82,
        "px": 45.0,
        "py": 3
      },
      "shu_unique.rightLeg": {
        "x": 1101,
        "y": 461,
        "w": 94,
        "h": 80,
        "px": 46.0,
        "py": 3
      },
      "ht_skel.leftLeg": {
        "x": 1199,
        "y": 461,
        "w": 78,
        "h": 80,
        "px": 47.0,
        "py": 3
      },
      "wu_unique.rightLeg": {
        "x": 1281,
        "y": 461,
        "w": 94,
        "h": 80,
        "px": 46.0,
        "py": 3
      },
      "wei_elite.rightLeg": {
        "x": 1379,
        "y": 461,
        "w": 94,
        "h": 80,
        "px": 46.0,
        "py": 3
      },
      "shu_inf.rightLeg": {
        "x": 1477,
        "y": 461,
        "w": 60,
        "h": 77,
        "px": 30.0,
        "py": 3
      },
      "shu_bow.leftLeg": {
        "x": 1541,
        "y": 461,
        "w": 54,
        "h": 77,
        "px": 21.0,
        "py": 3
      },
      "wei_inf.rightLeg": {
        "x": 1599,
        "y": 461,
        "w": 62,
        "h": 77,
        "px": 31.0,
        "py": 3
      },
      "wu_inf.rightLeg": {
        "x": 1665,
        "y": 461,
        "w": 60,
        "h": 77,
        "px": 30.0,
        "py": 3
      },
      "wu_bow.leftLeg": {
        "x": 1729,
        "y": 461,
        "w": 55,
        "h": 77,
        "px": 21.0,
        "py": 3
      },
      "militia.leftLeg": {
        "x": 4,
        "y": 577,
        "w": 56,
        "h": 76,
        "px": 23.0,
        "py": 3
      },
      "treasure_guard.leftLeg": {
        "x": 64,
        "y": 577,
        "w": 90,
        "h": 74,
        "px": 49.0,
        "py": 3
      },
      "ht_skel.rightLeg": {
        "x": 158,
        "y": 577,
        "w": 76,
        "h": 73,
        "px": 28.0,
        "py": 3
      },
      "shu_bow.rightLeg": {
        "x": 238,
        "y": 577,
        "w": 57,
        "h": 72,
        "px": 28.0,
        "py": 3
      },
      "militia.rightLeg": {
        "x": 299,
        "y": 577,
        "w": 57,
        "h": 72,
        "px": 28.0,
        "py": 3
      },
      "wu_bow.rightLeg": {
        "x": 360,
        "y": 577,
        "w": 57,
        "h": 72,
        "px": 28.0,
        "py": 3
      },
      "treasure_guard.rightLeg": {
        "x": 421,
        "y": 577,
        "w": 68,
        "h": 69,
        "px": 37.0,
        "py": 3
      },
      "shu_mage.leftLeg": {
        "x": 493,
        "y": 577,
        "w": 40,
        "h": 34,
        "px": 24.0,
        "py": 3
      },
      "wei_mage.leftLeg": {
        "x": 537,
        "y": 577,
        "w": 40,
        "h": 34,
        "px": 23.0,
        "py": 3
      },
      "wu_mage.leftLeg": {
        "x": 581,
        "y": 577,
        "w": 46,
        "h": 34,
        "px": 25.0,
        "py": 3
      },
      "ht_mage.leftLeg": {
        "x": 631,
        "y": 577,
        "w": 40,
        "h": 34,
        "px": 23.0,
        "py": 3
      },
      "shu_mage.rightLeg": {
        "x": 675,
        "y": 577,
        "w": 76,
        "h": 31,
        "px": 42.5,
        "py": 3
      },
      "wei_mage.rightLeg": {
        "x": 755,
        "y": 577,
        "w": 74,
        "h": 30,
        "px": 41.0,
        "py": 3
      },
      "wu_mage.rightLeg": {
        "x": 833,
        "y": 577,
        "w": 70,
        "h": 30,
        "px": 38.0,
        "py": 3
      },
      "ht_mage.rightLeg": {
        "x": 907,
        "y": 577,
        "w": 74,
        "h": 30,
        "px": 41.0,
        "py": 3
      }
    },
    "mounts": {
      "siege.wheel": {
        "x": 4,
        "y": 4,
        "w": 227,
        "h": 228,
        "px": 113.5,
        "py": 114.0
      },
      "siege.wheel_far": {
        "x": 235,
        "y": 4,
        "w": 227,
        "h": 228,
        "px": 113.5,
        "py": 114.0
      },
      "siege.chassis": {
        "x": 466,
        "y": 4,
        "w": 295,
        "h": 220,
        "px": 147.5,
        "py": 171.6
      },
      "siege.chassis_front": {
        "x": 765,
        "y": 4,
        "w": 295,
        "h": 220,
        "px": 147.5,
        "py": 171.6
      },
      "siege.arm_fire": {
        "x": 1064,
        "y": 4,
        "w": 284,
        "h": 192,
        "px": 156.2,
        "py": 128.64
      },
      "siege.arm_cursed": {
        "x": 1352,
        "y": 4,
        "w": 284,
        "h": 192,
        "px": 156.2,
        "py": 128.64
      },
      "horse_white.neckHead": {
        "x": 4,
        "y": 236,
        "w": 167,
        "h": 171,
        "px": 63.64,
        "py": 118.68
      },
      "horse_bay.neckHead": {
        "x": 175,
        "y": 236,
        "w": 167,
        "h": 171,
        "px": 63.64,
        "py": 118.68
      },
      "horse_armored_bay.neckHead": {
        "x": 346,
        "y": 236,
        "w": 168,
        "h": 171,
        "px": 63.88,
        "py": 118.68
      },
      "horse_chestnut.neckHead": {
        "x": 518,
        "y": 236,
        "w": 167,
        "h": 171,
        "px": 63.64,
        "py": 118.68
      },
      "horse_white.tail": {
        "x": 689,
        "y": 236,
        "w": 40,
        "h": 169,
        "px": 37.36,
        "py": 17.4
      },
      "horse_armored_bay.tail": {
        "x": 733,
        "y": 236,
        "w": 40,
        "h": 169,
        "px": 37.62,
        "py": 17.4
      },
      "horse_bay.tail": {
        "x": 777,
        "y": 236,
        "w": 40,
        "h": 168,
        "px": 37.36,
        "py": 17.4
      },
      "horse_chestnut.tail": {
        "x": 821,
        "y": 236,
        "w": 40,
        "h": 168,
        "px": 37.36,
        "py": 17.4
      },
      "siege.arm_stone": {
        "x": 865,
        "y": 236,
        "w": 284,
        "h": 142,
        "px": 156.2,
        "py": 79.52
      },
      "siege.arm_empty": {
        "x": 1153,
        "y": 236,
        "w": 284,
        "h": 142,
        "px": 156.2,
        "py": 79.52
      },
      "horse_armored_bay.barrel": {
        "x": 1441,
        "y": 236,
        "w": 150,
        "h": 129,
        "px": 90.3,
        "py": 64.48
      },
      "horse_white.barrel": {
        "x": 1595,
        "y": 236,
        "w": 144,
        "h": 119,
        "px": 89.4,
        "py": 64.48
      },
      "horse_bay.barrel": {
        "x": 4,
        "y": 411,
        "w": 144,
        "h": 119,
        "px": 89.4,
        "py": 64.48
      },
      "horse_chestnut.barrel": {
        "x": 152,
        "y": 411,
        "w": 144,
        "h": 119,
        "px": 89.4,
        "py": 64.48
      },
      "horse_white.foreFar": {
        "x": 300,
        "y": 411,
        "w": 51,
        "h": 101,
        "px": 26.0,
        "py": 5.4
      },
      "horse_bay.foreFar": {
        "x": 355,
        "y": 411,
        "w": 51,
        "h": 101,
        "px": 26.0,
        "py": 5.4
      },
      "horse_chestnut.foreFar": {
        "x": 410,
        "y": 411,
        "w": 51,
        "h": 101,
        "px": 26.0,
        "py": 5.4
      },
      "horse_white.foreNear": {
        "x": 465,
        "y": 411,
        "w": 32,
        "h": 91,
        "px": 15.0,
        "py": 5.4
      },
      "horse_bay.foreNear": {
        "x": 501,
        "y": 411,
        "w": 32,
        "h": 91,
        "px": 16.0,
        "py": 5.4
      },
      "horse_armored_bay.foreFar": {
        "x": 537,
        "y": 411,
        "w": 46,
        "h": 91,
        "px": 25.0,
        "py": 5.06
      },
      "horse_chestnut.foreNear": {
        "x": 587,
        "y": 411,
        "w": 32,
        "h": 91,
        "px": 16.0,
        "py": 5.4
      },
      "horse_white.hindNear": {
        "x": 623,
        "y": 411,
        "w": 40,
        "h": 89,
        "px": 16.0,
        "py": 5.4
      },
      "horse_bay.hindNear": {
        "x": 667,
        "y": 411,
        "w": 40,
        "h": 89,
        "px": 17.0,
        "py": 5.4
      },
      "horse_chestnut.hindNear": {
        "x": 711,
        "y": 411,
        "w": 40,
        "h": 89,
        "px": 17.0,
        "py": 5.4
      },
      "horse_white.hindFar": {
        "x": 755,
        "y": 411,
        "w": 61,
        "h": 81,
        "px": 25.0,
        "py": 5.4
      },
      "horse_bay.hindFar": {
        "x": 820,
        "y": 411,
        "w": 60,
        "h": 81,
        "px": 25.0,
        "py": 5.4
      },
      "horse_armored_bay.foreNear": {
        "x": 884,
        "y": 411,
        "w": 44,
        "h": 81,
        "px": 17.0,
        "py": 5.06
      },
      "horse_chestnut.hindFar": {
        "x": 932,
        "y": 411,
        "w": 61,
        "h": 81,
        "px": 26.0,
        "py": 5.4
      },
      "horse_armored_bay.hindNear": {
        "x": 997,
        "y": 411,
        "w": 40,
        "h": 79,
        "px": 13.0,
        "py": 5.06
      },
      "horse_armored_bay.hindFar": {
        "x": 1041,
        "y": 411,
        "w": 55,
        "h": 71,
        "px": 18.0,
        "py": 5.06
      }
    },
    "weapons": {
      "recurve_bow": {
        "x": 4,
        "y": 4,
        "w": 76,
        "h": 148,
        "px": 48.0,
        "py": 74.0
      },
      "wei_kite_shield": {
        "x": 84,
        "y": 4,
        "w": 108,
        "h": 138,
        "px": 54.0,
        "py": 66.0
      },
      "shu_iron_shield": {
        "x": 196,
        "y": 4,
        "w": 112,
        "h": 112,
        "px": 56.0,
        "py": 56.0
      },
      "wu_bronze_shield": {
        "x": 312,
        "y": 4,
        "w": 112,
        "h": 112,
        "px": 56.0,
        "py": 56.0
      },
      "ht_bone_shield": {
        "x": 428,
        "y": 4,
        "w": 112,
        "h": 112,
        "px": 56.0,
        "py": 56.0
      },
      "feather_fan": {
        "x": 544,
        "y": 4,
        "w": 138,
        "h": 88,
        "px": 22.0,
        "py": 46.0
      },
      "crossbow": {
        "x": 686,
        "y": 4,
        "w": 146,
        "h": 88,
        "px": 30.0,
        "py": 46.0
      },
      "repeat_crossbow": {
        "x": 836,
        "y": 4,
        "w": 146,
        "h": 88,
        "px": 30.0,
        "py": 46.0
      },
      "green_dragon_glaive": {
        "x": 986,
        "y": 4,
        "w": 276,
        "h": 78,
        "px": 74.0,
        "py": 42.0
      },
      "nature_staff": {
        "x": 1266,
        "y": 4,
        "w": 198,
        "h": 70,
        "px": 62.0,
        "py": 35.0
      },
      "frost_staff": {
        "x": 4,
        "y": 156,
        "w": 198,
        "h": 70,
        "px": 62.0,
        "py": 35.0
      },
      "fire_staff": {
        "x": 206,
        "y": 156,
        "w": 198,
        "h": 70,
        "px": 62.0,
        "py": 35.0
      },
      "nine_node_staff": {
        "x": 408,
        "y": 156,
        "w": 198,
        "h": 70,
        "px": 62.0,
        "py": 35.0
      },
      "red_spear": {
        "x": 610,
        "y": 156,
        "w": 274,
        "h": 68,
        "px": 72.0,
        "py": 34.0
      },
      "blue_spear": {
        "x": 888,
        "y": 156,
        "w": 274,
        "h": 68,
        "px": 72.0,
        "py": 34.0
      },
      "halberd": {
        "x": 1166,
        "y": 156,
        "w": 280,
        "h": 68,
        "px": 74.0,
        "py": 34.0
      },
      "cavalry_lance": {
        "x": 4,
        "y": 230,
        "w": 328,
        "h": 68,
        "px": 72.0,
        "py": 34.0
      },
      "iron_chain": {
        "x": 336,
        "y": 230,
        "w": 176,
        "h": 66,
        "px": 20.0,
        "py": 33.0
      },
      "serpent_spear": {
        "x": 516,
        "y": 230,
        "w": 278,
        "h": 64,
        "px": 74.0,
        "py": 32.0
      },
      "spiked_club": {
        "x": 798,
        "y": 230,
        "w": 162,
        "h": 60,
        "px": 30.0,
        "py": 30.0
      },
      "royal_sword": {
        "x": 964,
        "y": 230,
        "w": 168,
        "h": 58,
        "px": 30.0,
        "py": 29.0
      },
      "broadsword": {
        "x": 1136,
        "y": 230,
        "w": 168,
        "h": 58,
        "px": 30.0,
        "py": 29.0
      },
      "saber": {
        "x": 1308,
        "y": 230,
        "w": 168,
        "h": 58,
        "px": 30.0,
        "py": 29.0
      }
    }
  },
  "humanoids": {
    "hero:guan_yu": {
      "atlas": "heroes",
      "prefix": "guan_yu",
      "robed": false,
      "fullSize": [
        194,
        318
      ],
      "groundSpan": 76.0,
      "sockets": {
        "neck": [
          0.0,
          -104.0
        ],
        "mainShoulder": [
          -35.89,
          -88.51
        ],
        "leadShoulder": [
          36.86,
          -88.51
        ],
        "mainWristOffset": [
          -12.11,
          74.51
        ],
        "leadWristOffset": [
          16.14,
          76.51
        ],
        "leftHip": [
          -34.0,
          0.0
        ],
        "rightHip": [
          32.0,
          0.0
        ]
      }
    },
    "hero:zhang_fei": {
      "atlas": "heroes",
      "prefix": "zhang_fei",
      "robed": false,
      "fullSize": [
        202,
        318
      ],
      "groundSpan": 76.0,
      "sockets": {
        "neck": [
          0.0,
          -121.0
        ],
        "mainShoulder": [
          -37.37,
          -105.51
        ],
        "leadShoulder": [
          38.38,
          -105.51
        ],
        "mainWristOffset": [
          -14.13,
          94.01
        ],
        "leadWristOffset": [
          17.62,
          93.51
        ],
        "leftHip": [
          -2.0,
          0.0
        ],
        "rightHip": [
          80.0,
          0.0
        ]
      }
    },
    "hero:zhuge_liang": {
      "atlas": "heroes",
      "prefix": "zhuge_liang",
      "robed": true,
      "fullSize": [
        176,
        327
      ],
      "groundSpan": 31.0,
      "sockets": {
        "neck": [
          0.0,
          -126.0
        ],
        "mainShoulder": [
          -32.56,
          -110.01
        ],
        "leadShoulder": [
          33.44,
          -110.01
        ],
        "mainWristOffset": [
          -18.44,
          79.01
        ],
        "leadWristOffset": [
          9.56,
          81.01
        ],
        "leftHip": [
          -32.0,
          0.0
        ],
        "rightHip": [
          27.0,
          0.0
        ]
      }
    },
    "hero:cao_cao": {
      "atlas": "heroes",
      "prefix": "cao_cao",
      "robed": false,
      "fullSize": [
        202,
        337
      ],
      "groundSpan": 81.0,
      "sockets": {
        "neck": [
          0.0,
          -128.0
        ],
        "mainShoulder": [
          -37.37,
          -111.47
        ],
        "leadShoulder": [
          38.38,
          -111.47
        ],
        "mainWristOffset": [
          -16.13,
          100.97
        ],
        "leadWristOffset": [
          13.62,
          101.47
        ],
        "leftHip": [
          -7.0,
          0.0
        ],
        "rightHip": [
          73.0,
          0.0
        ]
      }
    },
    "hero:zhang_liao": {
      "atlas": "heroes",
      "prefix": "zhang_liao",
      "robed": false,
      "fullSize": [
        192,
        337
      ],
      "groundSpan": 81.0,
      "sockets": {
        "neck": [
          0.0,
          -128.0
        ],
        "mainShoulder": [
          -35.52,
          -111.47
        ],
        "leadShoulder": [
          36.48,
          -111.47
        ],
        "mainWristOffset": [
          -14.98,
          100.97
        ],
        "leadWristOffset": [
          14.52,
          100.47
        ],
        "leftHip": [
          -5.0,
          0.0
        ],
        "rightHip": [
          72.0,
          0.0
        ]
      }
    },
    "hero:guo_jia": {
      "atlas": "heroes",
      "prefix": "guo_jia",
      "robed": true,
      "fullSize": [
        166,
        324
      ],
      "groundSpan": 31.0,
      "sockets": {
        "neck": [
          0.0,
          -170.0
        ],
        "mainShoulder": [
          -30.71,
          -154.18
        ],
        "leadShoulder": [
          31.54,
          -154.18
        ],
        "mainWristOffset": [
          -13.29,
          121.18
        ],
        "leadWristOffset": [
          12.46,
          126.18
        ],
        "leftHip": [
          -28.0,
          0.0
        ],
        "rightHip": [
          30.0,
          0.0
        ]
      }
    },
    "hero:sun_ce": {
      "atlas": "heroes",
      "prefix": "sun_ce",
      "robed": false,
      "fullSize": [
        198,
        335
      ],
      "groundSpan": 81.0,
      "sockets": {
        "neck": [
          0.0,
          -113.0
        ],
        "mainShoulder": [
          -36.63,
          -96.57
        ],
        "leadShoulder": [
          37.62,
          -96.57
        ],
        "mainWristOffset": [
          -14.87,
          86.57
        ],
        "leadWristOffset": [
          15.38,
          86.57
        ],
        "leftHip": [
          1.0,
          0.0
        ],
        "rightHip": [
          76.0,
          0.0
        ]
      }
    },
    "hero:zhou_yu": {
      "atlas": "heroes",
      "prefix": "zhou_yu",
      "robed": true,
      "fullSize": [
        175,
        336
      ],
      "groundSpan": 32.0,
      "sockets": {
        "neck": [
          0.0,
          -176.0
        ],
        "mainShoulder": [
          -32.38,
          -159.52
        ],
        "leadShoulder": [
          33.25,
          -159.52
        ],
        "mainWristOffset": [
          -11.62,
          121.52
        ],
        "leadWristOffset": [
          11.75,
          129.52
        ],
        "leftHip": [
          -25.0,
          0.0
        ],
        "rightHip": [
          35.0,
          0.0
        ]
      }
    },
    "hero:gan_ning": {
      "atlas": "heroes",
      "prefix": "gan_ning",
      "robed": false,
      "fullSize": [
        197,
        329
      ],
      "groundSpan": 79.0,
      "sockets": {
        "neck": [
          0.0,
          -117.0
        ],
        "mainShoulder": [
          -36.44,
          -100.91
        ],
        "leadShoulder": [
          37.43,
          -100.91
        ],
        "mainWristOffset": [
          -11.06,
          88.91
        ],
        "leadWristOffset": [
          13.07,
          86.91
        ],
        "leftHip": [
          -29.5,
          0.0
        ],
        "rightHip": [
          38.5,
          0.0
        ]
      }
    },
    "hero:zhang_jiao": {
      "atlas": "heroes",
      "prefix": "zhang_jiao",
      "robed": true,
      "fullSize": [
        176,
        311
      ],
      "groundSpan": 30.0,
      "sockets": {
        "neck": [
          0.0,
          -139.0
        ],
        "mainShoulder": [
          -32.56,
          -123.9
        ],
        "leadShoulder": [
          33.44,
          -123.9
        ],
        "mainWristOffset": [
          -14.44,
          96.9
        ],
        "leadWristOffset": [
          10.56,
          95.9
        ],
        "leftHip": [
          -33.0,
          0.0
        ],
        "rightHip": [
          35.0,
          0.0
        ]
      }
    },
    "sol:shu_inf": {
      "atlas": "soldiers",
      "prefix": "shu_inf",
      "robed": false,
      "fullSize": [
        161,
        321
      ],
      "groundSpan": 77.0,
      "sockets": {
        "neck": [
          0.0,
          -106.0
        ],
        "mainShoulder": [
          -29.78,
          -90.34
        ],
        "leadShoulder": [
          30.59,
          -90.34
        ],
        "mainWristOffset": [
          -17.22,
          79.34
        ],
        "leadWristOffset": [
          11.41,
          77.34
        ],
        "leftHip": [
          -32.0,
          0.0
        ],
        "rightHip": [
          28.0,
          0.0
        ]
      }
    },
    "sol:shu_bow": {
      "atlas": "soldiers",
      "prefix": "shu_bow",
      "robed": false,
      "fullSize": [
        162,
        300
      ],
      "groundSpan": 72.0,
      "sockets": {
        "neck": [
          0.0,
          -106.0
        ],
        "mainShoulder": [
          -29.97,
          -91.5
        ],
        "leadShoulder": [
          30.78,
          -91.5
        ],
        "mainWristOffset": [
          -14.03,
          77.5
        ],
        "leadWristOffset": [
          11.22,
          77.5
        ],
        "leftHip": [
          -26.0,
          0.0
        ],
        "rightHip": [
          33.0,
          0.0
        ]
      }
    },
    "sol:shu_mage": {
      "atlas": "soldiers",
      "prefix": "shu_mage",
      "robed": true,
      "fullSize": [
        195,
        301
      ],
      "groundSpan": 29.0,
      "sockets": {
        "neck": [
          0.0,
          -154.0
        ],
        "mainShoulder": [
          -36.08,
          -139.44
        ],
        "leadShoulder": [
          37.05,
          -139.44
        ],
        "mainWristOffset": [
          -7.92,
          107.44
        ],
        "leadWristOffset": [
          5.95,
          108.94
        ],
        "leftHip": [
          -33.0,
          0.0
        ],
        "rightHip": [
          22.5,
          0.0
        ]
      }
    },
    "sol:shu_unique": {
      "atlas": "soldiers",
      "prefix": "shu_unique",
      "robed": false,
      "fullSize": [
        183,
        333
      ],
      "groundSpan": 80.0,
      "sockets": {
        "neck": [
          0.0,
          -119.0
        ],
        "mainShoulder": [
          -33.85,
          -102.69
        ],
        "leadShoulder": [
          34.77,
          -102.69
        ],
        "mainWristOffset": [
          -12.15,
          92.19
        ],
        "leadWristOffset": [
          16.23,
          91.69
        ],
        "leftHip": [
          -39.0,
          0.0
        ],
        "rightHip": [
          29.0,
          0.0
        ]
      }
    },
    "sol:militia": {
      "atlas": "soldiers",
      "prefix": "militia",
      "robed": false,
      "fullSize": [
        154,
        294
      ],
      "groundSpan": 71.0,
      "sockets": {
        "neck": [
          0.0,
          -109.0
        ],
        "mainShoulder": [
          -28.49,
          -94.83
        ],
        "leadShoulder": [
          29.26,
          -94.83
        ],
        "mainWristOffset": [
          -12.51,
          79.83
        ],
        "leadWristOffset": [
          8.74,
          79.83
        ],
        "leftHip": [
          -30.0,
          0.0
        ],
        "rightHip": [
          28.0,
          0.0
        ]
      }
    },
    "sol:treasure_guard": {
      "atlas": "soldiers",
      "prefix": "treasure_guard",
      "robed": false,
      "fullSize": [
        196,
        289
      ],
      "groundSpan": 69.0,
      "sockets": {
        "neck": [
          0.0,
          -110.0
        ],
        "mainShoulder": [
          -36.26,
          -96.11
        ],
        "leadShoulder": [
          37.24,
          -96.11
        ],
        "mainWristOffset": [
          -26.74,
          84.11
        ],
        "leadWristOffset": [
          13.76,
          82.11
        ],
        "leftHip": [
          -46.0,
          0.0
        ],
        "rightHip": [
          30.0,
          0.0
        ]
      }
    },
    "sol:wei_inf": {
      "atlas": "soldiers",
      "prefix": "wei_inf",
      "robed": false,
      "fullSize": [
        163,
        321
      ],
      "groundSpan": 77.0,
      "sockets": {
        "neck": [
          0.0,
          -108.0
        ],
        "mainShoulder": [
          -30.16,
          -92.34
        ],
        "leadShoulder": [
          30.97,
          -92.34
        ],
        "mainWristOffset": [
          -19.84,
          81.34
        ],
        "leadWristOffset": [
          11.03,
          79.34
        ],
        "leftHip": [
          -34.0,
          0.0
        ],
        "rightHip": [
          27.0,
          0.0
        ]
      }
    },
    "sol:wei_mage": {
      "atlas": "soldiers",
      "prefix": "wei_mage",
      "robed": true,
      "fullSize": [
        197,
        308
      ],
      "groundSpan": 29.0,
      "sockets": {
        "neck": [
          0.0,
          -153.0
        ],
        "mainShoulder": [
          -36.44,
          -138.06
        ],
        "leadShoulder": [
          37.43,
          -138.06
        ],
        "mainWristOffset": [
          -8.06,
          105.06
        ],
        "leadWristOffset": [
          6.07,
          104.06
        ],
        "leftHip": [
          -33.5,
          0.0
        ],
        "rightHip": [
          21.5,
          0.0
        ]
      }
    },
    "sol:wu_inf": {
      "atlas": "soldiers",
      "prefix": "wu_inf",
      "robed": false,
      "fullSize": [
        161,
        321
      ],
      "groundSpan": 77.0,
      "sockets": {
        "neck": [
          0.0,
          -104.0
        ],
        "mainShoulder": [
          -29.78,
          -88.34
        ],
        "leadShoulder": [
          30.59,
          -88.34
        ],
        "mainWristOffset": [
          -17.22,
          77.34
        ],
        "leadWristOffset": [
          10.41,
          75.34
        ],
        "leftHip": [
          -32.0,
          0.0
        ],
        "rightHip": [
          28.0,
          0.0
        ]
      }
    },
    "sol:wu_bow": {
      "atlas": "soldiers",
      "prefix": "wu_bow",
      "robed": false,
      "fullSize": [
        160,
        300
      ],
      "groundSpan": 72.0,
      "sockets": {
        "neck": [
          0.0,
          -106.0
        ],
        "mainShoulder": [
          -29.6,
          -91.5
        ],
        "leadShoulder": [
          30.4,
          -91.5
        ],
        "mainWristOffset": [
          -13.4,
          78.5
        ],
        "leadWristOffset": [
          10.6,
          77.5
        ],
        "leftHip": [
          -29.0,
          0.0
        ],
        "rightHip": [
          30.0,
          0.0
        ]
      }
    },
    "sol:wu_mage": {
      "atlas": "soldiers",
      "prefix": "wu_mage",
      "robed": true,
      "fullSize": [
        198,
        309
      ],
      "groundSpan": 29.0,
      "sockets": {
        "neck": [
          0.0,
          -149.0
        ],
        "mainShoulder": [
          -36.63,
          -134.0
        ],
        "leadShoulder": [
          37.62,
          -134.0
        ],
        "mainWristOffset": [
          -7.37,
          101.0
        ],
        "leadWristOffset": [
          6.38,
          101.0
        ],
        "leftHip": [
          -30.0,
          0.0
        ],
        "rightHip": [
          26.0,
          0.0
        ]
      }
    },
    "sol:ht_skel": {
      "atlas": "soldiers",
      "prefix": "ht_skel",
      "robed": false,
      "fullSize": [
        157,
        314
      ],
      "groundSpan": 75.0,
      "sockets": {
        "neck": [
          0.0,
          -109.0
        ],
        "mainShoulder": [
          -29.05,
          -93.73
        ],
        "leadShoulder": [
          29.83,
          -93.73
        ],
        "mainWristOffset": [
          -23.95,
          82.73
        ],
        "leadWristOffset": [
          11.17,
          82.73
        ],
        "leftHip": [
          -30.0,
          0.0
        ],
        "rightHip": [
          27.0,
          0.0
        ]
      }
    },
    "sol:wu_unique": {
      "atlas": "soldiers",
      "prefix": "wu_unique",
      "robed": false,
      "fullSize": [
        183,
        333
      ],
      "groundSpan": 80.0,
      "sockets": {
        "neck": [
          0.0,
          -119.0
        ],
        "mainShoulder": [
          -33.85,
          -102.69
        ],
        "leadShoulder": [
          34.77,
          -102.69
        ],
        "mainWristOffset": [
          -12.15,
          92.19
        ],
        "leadWristOffset": [
          16.23,
          91.69
        ],
        "leftHip": [
          -39.0,
          0.0
        ],
        "rightHip": [
          29.0,
          0.0
        ]
      }
    },
    "sol:ht_mage": {
      "atlas": "soldiers",
      "prefix": "ht_mage",
      "robed": true,
      "fullSize": [
        197,
        308
      ],
      "groundSpan": 29.0,
      "sockets": {
        "neck": [
          0.0,
          -153.0
        ],
        "mainShoulder": [
          -36.44,
          -138.06
        ],
        "leadShoulder": [
          37.43,
          -138.06
        ],
        "mainWristOffset": [
          -8.06,
          105.06
        ],
        "leadWristOffset": [
          6.07,
          104.06
        ],
        "leftHip": [
          -33.5,
          0.0
        ],
        "rightHip": [
          21.5,
          0.0
        ]
      }
    },
    "sol:wei_elite": {
      "atlas": "soldiers",
      "prefix": "wei_elite",
      "robed": false,
      "fullSize": [
        183,
        333
      ],
      "groundSpan": 80.0,
      "sockets": {
        "neck": [
          0.0,
          -119.0
        ],
        "mainShoulder": [
          -33.85,
          -102.69
        ],
        "leadShoulder": [
          34.77,
          -102.69
        ],
        "mainWristOffset": [
          -12.15,
          92.19
        ],
        "leadWristOffset": [
          16.23,
          91.69
        ],
        "leftHip": [
          -39.0,
          0.0
        ],
        "rightHip": [
          29.0,
          0.0
        ]
      }
    }
  },
  "horses": {
    "white": {
      "fullSize": [
        272,
        276
      ],
      "groundSpan": 141.52,
      "sockets": {
        "saddle": [
          -2.72,
          -6.9
        ],
        "tail": [
          -85.04,
          -22.08
        ],
        "neck": [
          46.24,
          -13.8
        ],
        "hindFar": [
          -24.4,
          47.92
        ],
        "foreFar": [
          34.6,
          47.92
        ],
        "hindNear": [
          -70.4,
          47.92
        ],
        "foreNear": [
          71.6,
          47.92
        ]
      }
    },
    "bay": {
      "fullSize": [
        272,
        276
      ],
      "groundSpan": 141.52,
      "sockets": {
        "saddle": [
          -2.72,
          -6.9
        ],
        "tail": [
          -85.04,
          -22.08
        ],
        "neck": [
          46.24,
          -13.8
        ],
        "hindFar": [
          -23.4,
          47.92
        ],
        "foreFar": [
          34.6,
          47.92
        ],
        "hindNear": [
          -69.4,
          47.92
        ],
        "foreNear": [
          72.6,
          47.92
        ]
      }
    },
    "armored_bay": {
      "fullSize": [
        274,
        276
      ],
      "groundSpan": 141.52,
      "sockets": {
        "saddle": [
          -2.74,
          -6.9
        ],
        "tail": [
          -85.68,
          -22.08
        ],
        "neck": [
          46.58,
          -13.8
        ],
        "hindFar": [
          -31.3,
          57.58
        ],
        "foreFar": [
          38.7,
          57.58
        ],
        "hindNear": [
          -74.3,
          57.58
        ],
        "foreNear": [
          73.7,
          57.58
        ]
      }
    },
    "chestnut": {
      "fullSize": [
        272,
        276
      ],
      "groundSpan": 141.52,
      "sockets": {
        "saddle": [
          -2.72,
          -6.9
        ],
        "tail": [
          -85.04,
          -22.08
        ],
        "neck": [
          46.24,
          -13.8
        ],
        "hindFar": [
          -23.4,
          47.92
        ],
        "foreFar": [
          34.6,
          47.92
        ],
        "hindNear": [
          -69.4,
          47.92
        ],
        "foreNear": [
          72.6,
          47.92
        ]
      }
    }
  },
  "siege": {
    "chassisSize": [
      295,
      220
    ],
    "wheelRadius": 57.0,
    "armPivotOnChassis": [
      -13.28,
      -129.8
    ],
    "nearWheelAxles": [
      [
        -107.67,
        -26.4
      ],
      [
        25.08,
        23.1
      ]
    ],
    "farWheelAxles": [
      [
        -20.65,
        -52.8
      ],
      [
        100.3,
        -6.6
      ]
    ]
  }
} as const;
