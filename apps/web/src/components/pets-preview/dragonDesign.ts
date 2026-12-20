export const skyTones = [
  { name: '晴空蓝', body: '#75CFFF', crest: '#409EE8', wing: '#BDEBFF' },
  { name: '晨雾蓝', body: '#A3DFFF', crest: '#619EDC', wing: '#E1F6FF' },
  { name: '海湾蓝', body: '#52CFDF', crest: '#248CBE', wing: '#AAF4EE' },
  { name: '星夜蓝', body: '#81ABFF', crest: '#536ECB', wing: '#C9D9FF' },
]

// Keep the original presets untouched when comparing the two head sculpts.
export const babyTones = [
  { name: '粉彩天空蓝', body: '#ACDAFF', crest: '#4988B1', wing: '#8FC5F4' },
  ...skyTones.slice(1),
]

export const detail = {
  cream: '#FFF5DD',
  gold: '#FFD675',
  ink: '#203D62',
  blush: '#FFABAD',
  mint: '#8DEBDD',
}

export const postures = {
  sit: '坐姿', stand: '四足站立', biped: '双足站立', ready: '蓄势待发',
}
export type Posture = keyof typeof postures
export type StandingPose = Exclude<Posture, 'sit'>

// Both the rig and the plate use these paw locations. In the ready pose
// the nearer front paw trails its partner and the rear pair brace apart.
export const footprints = {
  wish: {
    stand: { frontX: 0.415, frontZ: 0.615, rearX: 0.495, rearZ: -0.55 },
    biped: { rearX: 0.432, rearZ: 0.136 },
    ready: { frontX: 0.423, frontZ: 0.756, rearX: 0.491, rearZ: -0.709, stagger: 0.115 },
  },
  sky: {
    stand: { frontX: 0.352, frontZ: 0.59, rearX: 0.423, rearZ: -0.525 },
    biped: { rearX: 0.352, rearZ: 0.104 },
    ready: { frontX: 0.362, frontZ: 0.73, rearX: 0.421, rearZ: -0.661, stagger: 0.106 },
  },
}
export type DragonFamily = keyof typeof footprints

export const proportions = [
  { key: 'head', label: '脑袋大小', min: 90, max: 110 },
  { key: 'eyes', label: '眼睛大小', min: 80, max: 120 },
  { key: 'wings', label: '翅膀大小', min: 75, max: 125 },
  { key: 'tail', label: '尾巴长度', min: 85, max: 115 },
] as const

export type DragonDesign = Record<typeof proportions[number]['key'], number> & { tone: number }

export const defaultDesign: DragonDesign = {
  tone: 0, head: 100, eyes: 100, wings: 100, tail: 100,
}
