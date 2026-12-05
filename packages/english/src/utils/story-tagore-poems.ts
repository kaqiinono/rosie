import type { StorySeries } from './story-types'
import gitanjali from './story-chinese-volumes/tagore/gitanjali.json'
import theGardener from './story-chinese-volumes/tagore/the-gardener.json'
import strayBirds from './story-chinese-volumes/tagore/stray-birds.json'
import fireflies from './story-chinese-volumes/tagore/fireflies.json'
import theCrescentMoon from './story-chinese-volumes/tagore/the-crescent-moon.json'

const collections = [
  ['tagore-gitanjali', gitanjali],
  ['tagore-the-gardener', theGardener],
  ['tagore-stray-birds', strayBirds],
  ['tagore-fireflies', fireflies],
  ['tagore-the-crescent-moon', theCrescentMoon],
] as const

export const tagorePoems: StorySeries = {
  language: 'zh',
  slug: 'zh-tagore-poems',
  title: '泰戈尔诗集',
  author: '拉宾德拉纳特·泰戈尔（著） · 崔钟雷（编著）',
  description: '收录《吉檀迦利》《园丁集》《飞鸟集》《流萤集》《新月集》。在鸟鸣、星光和孩子的想象中，读泰戈尔对自然、爱与生命的思考。',
  volumes: collections.map(([slug, volume], index) => ({ ...volume, slug, number: index + 1 })),
}
