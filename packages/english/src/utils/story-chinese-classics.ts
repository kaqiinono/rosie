import type { StorySeries, StoryVolume } from './story-types'
import aesop from './story-chinese-volumes/aesop.json'
import andersen from './story-chinese-volumes/andersen.json'
import grimm from './story-chinese-volumes/grimm.json'
import gulliver from './story-chinese-volumes/gullivers-travels.json'
import helenKeller from './story-chinese-volumes/helen-keller.json'
import insectStories from './story-chinese-volumes/insect-stories.json'
import magicHouse from './story-chinese-volumes/magic-house.json'
import nils from './story-chinese-volumes/nils.json'
import reynard from './story-chinese-volumes/reynard-the-fox.json'
import theLittlePrince from './story-chinese-volumes/the-little-prince.json'
import oz from './story-chinese-volumes/the-wonderful-wizard-of-oz.json'
import twentyThousandLeagues from './story-chinese-volumes/twenty-thousand-leagues.json'
import uncleTomsCabin from './story-chinese-volumes/uncle-toms-cabin.json'

type ChineseEdition = Pick<StoryVolume, 'title' | 'description' | 'chapters'> & { author: string }

export const chineseStorySeries: StorySeries[] = Object.entries({
  'insect-stories': insectStories,
  'twenty-thousand-leagues': twentyThousandLeagues,
  'gullivers-travels': gulliver,
  'helen-keller': helenKeller,
  'uncle-toms-cabin': uncleTomsCabin,
  andersen,
  grimm,
  aesop,
  'the-wonderful-wizard-of-oz': oz,
  nils,
  'reynard-the-fox': reynard,
  'magic-house': magicHouse,
  'the-little-prince': theLittlePrince,
} satisfies Record<string, ChineseEdition>).map(([key, { title, description, author, chapters }]) => {
  const slug = `zh-${key}`
  return {
    language: 'zh',
    slug,
    title,
    author,
    description,
    volumes: [{ slug, number: 1, title, description, chapters }],
  }
})
