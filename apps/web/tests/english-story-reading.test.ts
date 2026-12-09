import { describe, expect, it } from 'vitest'
import { storyNarrationTracks } from '../../../packages/english/src/utils/story-narration-tracks'
import { formatStoryCues, readStoryCues } from '../../../packages/english/src/utils/story-timing'
import {
  buildGlossaryRegex,
  findStoryChapter,
  findStorySeries,
  findStoryVolume,
  hasSeparateStoryChapterNumber,
  resolveGlossaryMatch,
  splitStorySentences,
  storyContentKey,
  storyRecordingStoragePath,
  storyVolumeContents,
} from '../../../packages/english/src'
import { storySeries, storyShelfEntries, warriorsCollection } from '../../../packages/english/src/utils/story-data'

describe('向着明亮那方', () => {
  it('lists six directory-only volumes in source order without merging same-named poems', () => {
    const series = findStorySeries(storySeries, 'zh-toward-the-light')!
    expect(storyShelfEntries).toContainEqual(expect.objectContaining({
      slug: series.slug, title: '向着明亮那方', language: 'zh', count: 6, unit: '卷',
    }))
    expect(series.volumes.map(({ title, poemTitles }) => [title, poemTitles?.length])).toEqual([
      ['夏之卷', 52], ['秋之卷', 20], ['冬之卷', 13], ['春之卷', 39], ['心之卷', 30], ['梦之卷', 25],
    ])
    const summer = storyVolumeContents(series.volumes[0])
    expect(summer.poemTitles?.[0]).toBe('太阳，雨')
    expect(summer.poemTitles?.[5]).toBe('白天的月亮')
    expect(summer.poemTitles?.[12]).toBe('白天的月亮')
    expect(summer.poemTitles?.filter((title) => title === '再见')).toHaveLength(2)
    expect(summer.poemTitles?.slice(-2)).toEqual(['红土山', '皮球'])
    expect(series.volumes[1].poemTitles).toContain('榛果')
    expect(series.volumes[1].poemTitles).not.toContain('橡子')
    expect(series.volumes.at(-1)?.poemTitles?.at(-1)).toBe('鸟窝')
    expect(series.volumes.flatMap(({ chapters }) => chapters)).toEqual([])
  })
})

describe('泰戈尔诗集', () => {
  it('keeps the five collections and original poem order on the Chinese shelf', () => {
    const series = findStorySeries(storySeries, 'zh-tagore-poems')!
    expect(storyShelfEntries).toContainEqual(expect.objectContaining({
      slug: series.slug, title: '泰戈尔诗集', language: 'zh', count: 5,
    }))
    expect(series.volumes.map(({ title, chapters }) => [title, chapters.length])).toEqual([
      ['吉檀迦利', 59], ['园丁集', 85], ['飞鸟集', 325], ['流萤集', 252], ['新月集', 39],
    ])
    const birds = findStoryVolume(series, 'tagore-stray-birds')!
    const lastBird = birds.chapters.at(-1)!
    expect(lastBird).toMatchObject({
      key: 'poem-325', number: 325, title: '第 325 首',
      paragraphs: ['我很高兴生长在这个伟大的世界里。'],
    })
    expect(hasSeparateStoryChapterNumber(lastBird)).toBe(false)
    expect(findStoryVolume(series, 'tagore-the-crescent-moon')!.chapters.at(-1)?.title).toBe('最后的交易')
  })

  it('keeps verse breaks, the reading anchor and matching pinyin offsets', () => {
    const series = findStorySeries(storySeries, 'zh-tagore-poems')!
    const poem = findStoryVolume(series, 'tagore-gitanjali')!.chapters[0]
    expect(poem.title).toBe('短笛')
    expect(poem.paragraphs[0].split('\n')).toHaveLength(4)
    expect(poem.pinyin?.[0]).toHaveLength(poem.paragraphs[0].length)
    expect(poem.pinyin?.[0][poem.paragraphs[0].indexOf('\n')]).toBeNull()
    expect(splitStorySentences(poem)[0][0]).toMatchObject({ id: 'poem-001-s001' })
  })
})

describe('Story WebVTT', () => {
  it('uses the same sentence IDs and original-audio millisecond ranges for highlighting and replay', () => {
    const vtt = formatStoryCues([
      { id: 'ch01-s007', startMs: 660_510, endMs: 662_045 },
      { id: 'ch01-s003', startMs: 61_210, endMs: 62_100 },
    ])
    expect(vtt).toContain('00:11:00.510 --> 00:11:02.045')
    expect([...readStoryCues(vtt)]).toEqual([
      ['ch01-s003', { startMs: 61_210, endMs: 62_100 }],
      ['ch01-s007', { startMs: 660_510, endMs: 662_045 }],
    ])
  })
})

describe('Winnie the Witch story catalog', () => {
  it('adds the original picture book as volume 1 and keeps the existing volume 11', () => {
    const series = findStorySeries(storySeries, 'winnie-the-witch')!
    expect(series.volumes.map(({ number, slug }) => [number, slug])).toEqual([
      [1, 'winnie-the-witch'], [11, 'winnie-in-space'],
    ])
    const volume = findStoryVolume(series, 'winnie-the-witch')!
    const chapter = findStoryChapter(volume, 'ch01')!
    const sentences = splitStorySentences(chapter).flat()
    expect(sentences[0]).toMatchObject({
      id: 'ch01-s001', text: 'Winnie the Witch lived in a black house in the forest.',
    })
    expect(sentences.at(-1)?.text).toBe('And now, Winnie can see Wilbur no matter where he sits.')
    expect(chapter.paragraphs).toHaveLength(25)
    expect(chapter.paragraphs.join(' ')).not.toMatch(/\p{Script=Han}/u)
    expect(chapter.illustrations?.map(({ afterParagraph }) => afterParagraph)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 20, 21, 22, 24,
    ])
    expect(storyNarrationTracks(volume, volume.chapters)).toEqual([
      expect.objectContaining({ slot: 'narration', file: 'full', filename: 'winnie-the-witch.mp3' }),
    ])
  })

  it('links the original picture book’s glossary headwords to the forms in its text', () => {
    const series = findStorySeries(storySeries, 'winnie-the-witch')!
    const chapter = findStoryChapter(findStoryVolume(series, 'winnie-the-witch')!, 'ch01')!
    expect(chapter.glossary).toHaveLength(30)
    const matches = chapter.paragraphs.join(' ').matchAll(buildGlossaryRegex(chapter.glossary)!)
    const linked = new Map(Array.from(matches, ([text]) =>
      [text, resolveGlossaryMatch(text, chapter.glossary)?.word] as const,
    ))
    expect(linked.get('turned three somersaults')).toBe('turn somersaults')
    expect(linked.get('couldn’t see him at all')).toBe('not … at all')
    expect(linked.get('tripped over')).toBe('trip over')
    expect(new Set(linked.values())).toEqual(new Set(chapter.glossary.map(({ word }) => word)))
  })

  it('registers Winnie in Space as one illustrated story with a whole-book recording', () => {
    const series = findStorySeries(storySeries, 'winnie-the-witch')!
    const volume = findStoryVolume(series, 'winnie-in-space')!
    expect(storyShelfEntries).toContainEqual(expect.objectContaining({
      slug: series.slug, title: 'Winnie the Witch', language: 'en', count: 2,
    }))
    expect(volume.number).toBe(11)
    expect(volume.chapters.map(({ key }) => key)).toEqual(['ch01'])

    const chapter = findStoryChapter(volume, 'ch01')!
    const sentences = splitStorySentences(chapter).flat()
    expect(sentences[0]).toMatchObject({
      id: 'ch01-s001', text: 'Winnie the Witch loved to look through her telescope at the night sky.',
    })
    expect(sentences.at(-1)?.text).toBe('He was very glad to be home.')
    const body = chapter.paragraphs.join(' ')
    expect(body).toContain('scrap metal rocket')
    expect(body).not.toMatch(/scrap metal rocker|text copyright|nine planets|\p{Script=Han}/iu)
    expect(chapter.illustrations?.map(({ path }) => path)).toEqual(Array.from({ length: 12 }, (_, i) =>
      `stories/winnie-the-witch/winnie-in-space/ch01-p${String(i + 1).padStart(2, '0')}.webp`,
    ))
    expect(chapter.illustrations?.every(({ afterParagraph }) => afterParagraph >= -1 && afterParagraph < chapter.paragraphs.length)).toBe(true)
    expect(storyNarrationTracks(volume, volume.chapters)).toEqual([
      expect.objectContaining({ slot: 'narration', file: 'full', filename: 'winnie-in-space.mp3' }),
    ])
  })

  it('matches every requested glossary entry in the story', () => {
    const series = findStorySeries(storySeries, 'winnie-the-witch')!
    const chapter = findStoryChapter(findStoryVolume(series, 'winnie-in-space')!, 'ch01')!
    expect(chapter.glossary).toHaveLength(33)
    const body = chapter.paragraphs.join(' ')
    const knownWords = new Set(Array.from(body.matchAll(buildGlossaryRegex(chapter.glossary)!), ([word]) =>
      resolveGlossaryMatch(word, chapter.glossary)?.word,
    ))
    expect(knownWords).toEqual(new Set(chapter.glossary.map(({ word }) => word)))
  })
})

const warriorsCatalog = [
  ['the-prophecies-begin', ['into-the-wild', 'fire-and-ice', 'forest-of-secrets', 'rising-storm', 'a-dangerous-path', 'the-darkest-hour'], [25, 30, 30, 30, 27, 30]],
  ['the-new-prophecy', ['midnight', 'moonrise', 'dawn', 'starlight', 'twilight', 'sunset'], [24, 24, 25, 23, 24, 23]],
  ['power-of-three', ['the-sight', 'dark-river', 'outcast', 'eclipse', 'long-shadows', 'sunrise'], [25, 21, 29, 25, 28, 28]],
  ['omen-of-the-stars', ['the-fourth-apprentice', 'fading-echoes', 'night-whispers', 'sign-of-the-moon', 'the-forgotten-warrior', 'the-last-hope'], [26, 24, 25, 22, 25, 27]],
  ['dawn-of-the-clans', ['the-sun-trail', 'thunder-rising', 'the-first-battle', 'the-blazing-star', 'a-forest-divided', 'path-of-stars'], [26, 27, 23, 28, 25, 24]],
  ['a-vision-of-shadows', ['the-apprentices-quest', 'thunder-and-shadow', 'shattered-sky', 'darkest-night', 'river-of-fire', 'the-raging-storm'], [24, 24, 22, 23, 21, 25]],
  ['the-broken-code', ['lost-stars', 'the-silent-thaw', 'veil-of-shadows', 'darkness-within', 'the-place-of-no-stars', 'a-light-in-the-mist'], [24, 24, 23, 25, 23, 24]],
  ['a-starless-clan', ['river', 'sky', 'shadow', 'thunder', 'wind', 'star'], [23, 22, 24, 22, 23, 23]],
] as const

describe('Warriors story catalog', () => {
  it('shows one shelf card for Warriors and lists the eight seasons inside it', () => {
    expect(storyShelfEntries.filter(({ slug }) => slug === 'warriors' || slug.startsWith('warriors-'))).toEqual([
      expect.objectContaining({ slug: 'warriors', language: 'en', count: 8, unit: '季' }),
    ])
    expect(warriorsCollection.seasons.map(({ seasonNumber, slug }) => [seasonNumber, slug])).toEqual(
      warriorsCatalog.map(([slug], index) => [index + 1, `warriors-${slug}`]),
    )
  })

  for (const [season, slugs, chapterCounts] of warriorsCatalog) {
    it(`registers six complete volumes for ${season}`, () => {
      const series = findStorySeries(storySeries, `warriors-${season}`)!
      expect(series.author).toBe('Erin Hunter')
      expect(series.volumes.map(({ slug }) => slug)).toEqual(slugs)
      expect(series.volumes.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6])
      series.volumes.forEach((volume, index) => {
        const numberedChapters = Array.from({ length: chapterCounts[index]! }, (_, chapterIndex) =>
          `ch${String(chapterIndex + 1).padStart(2, '0')}`,
        )
        const epilogue = ['midnight', 'moonrise'].includes(volume.slug) ? ['epilogue'] : []
        expect(volume.chapters.map(({ key }) => key)).toEqual(['prologue', ...numberedChapters, ...epilogue])
        expect(volume.chapters.every(({ paragraphs }) => paragraphs.length > 0)).toBe(true)
        const tracks = storyNarrationTracks(volume, volume.chapters)
        expect(volume.originalAudioFiles?.length).toBeGreaterThan(0)
        expect(tracks.map(track => track.filename)).toEqual(volume.originalAudioFiles)
        expect(new Set(tracks.map(track => track.slot)).size).toBe(tracks.length)
      })
    })
  }

  it('keeps the original chapters distinct from a second whole-book recording', () => {
    const series = findStorySeries(storySeries, 'warriors-the-broken-code')!
    const volume = findStoryVolume(series, 'darkness-within')!
    const tracks = storyNarrationTracks(volume, volume.chapters)
    expect(tracks).toEqual(expect.arrayContaining([
      expect.objectContaining({ filename: 'darkness-within.mp3', slot: 'narration', file: 'full' }),
      expect.objectContaining({ filename: 'chapter-01.mp3', slot: 'chapter:ch01', file: 'ch01' }),
    ]))
    expect(tracks.some(track => track.slot.startsWith('track:part-'))).toBe(false)
  })

  it('addresses the eight Sun Trail MP3s on their own timelines', () => {
    const series = findStorySeries(storySeries, 'warriors-dawn-of-the-clans')!
    const volume = findStoryVolume(series, 'the-sun-trail')!
    const tracks = storyNarrationTracks(volume, volume.chapters)
    const files = Array.from({ length: 8 }, (_, index) => `part-${String(index + 1).padStart(2, '0')}`)
    expect(tracks.map(track => track.file)).toEqual(files)
    expect(tracks.map(track => track.slot)).toEqual(files.map(file => `track:${file}`))
  })
})

describe('Warriors: The Prophecies Begin story catalog', () => {
  const series = findStorySeries(storySeries, 'warriors-the-prophecies-begin')!
  const volume = findStoryVolume(series, 'into-the-wild')!

  it('retains the prologue and all 25 published chapters in order', () => {
    expect(series.author).toBe('Erin Hunter')
    expect(volume.number).toBe(1)
    expect(volume.chapters.map(({ key, number, title }) => ({ key, number, title }))).toEqual([
      { key: 'prologue', number: 0, title: 'Prologue' },
      ...Array.from({ length: 25 }, (_, index) => ({
        key: `ch${String(index + 1).padStart(2, '0')}`,
        number: index + 1,
        title: `Chapter ${index + 1}`,
      })),
    ])
  })

  it('preserves story bounds and stable narration and recording anchors', () => {
    const prologue = findStoryChapter(volume, 'prologue')!
    const firstChapter = findStoryChapter(volume, 'ch01')!
    const lastChapter = findStoryChapter(volume, 'ch25')!
    expect(splitStorySentences(prologue)[0][0]).toMatchObject({
      id: 'prologue-s001',
      text: 'A half-moon glowed on smooth granite boulders, turning them silver.',
    })
    expect(splitStorySentences(firstChapter)[0][0]).toMatchObject({ id: 'ch01-s001', text: 'It was very dark.' })
    expect(storyContentKey(volume, prologue)).toBe('into-the-wild:prologue')
    expect(lastChapter.paragraphs.at(-1)).toMatch(/Fireheart was ready for the challenge\.$/)

    const paragraphs = volume.chapters.flatMap((chapter) => chapter.paragraphs)
    expect(paragraphs).not.toContain('ALLEGIANCES')
    expect(paragraphs.join('\n')).not.toMatch(/About the Author|Text copyright|All rights reserved|About the Publisher/i)
  })
})

describe('Dragon Masters story catalog', () => {
  const series = findStorySeries(storySeries, 'dragon-masters')!
  const volume = findStoryVolume(series, 'rise-of-the-earth-dragon')!

  it('registers the full first volume with stable chapter keys and transcribed letters', () => {
    expect(series.author).toBe('Tracey West')
    expect(volume.number).toBe(1)
    expect(volume.chapters.map((chapter) => chapter.key)).toEqual(
      Array.from({ length: 16 }, (_, index) => `ch${String(index + 1).padStart(2, '0')}`),
    )
    expect(volume.chapters[0].title).toBe('To the Castle!')
    expect(splitStorySentences(volume.chapters[0])[0][0]).toMatchObject({
      id: 'ch01-s001',
      text: 'Drake didn’t see the king’s soldier coming.',
    })
    expect(findStoryChapter(volume, 'ch06')!.paragraphs).toContain('Dear Mother,')
    expect(findStoryChapter(volume, 'ch09')!.paragraphs).toContain('Dear Drake,')
    expect(volume.chapters.at(-1)?.title).toBe('Just the Beginning')
    expect(volume.chapters.at(-1)?.paragraphs.at(-1)).toBe('He was a Dragon Master.')
  })

  it('anchors every illustration to the correct chapter and includes a glossary in every chapter', () => {
    const paths = new Set<string>()
    for (const chapter of volume.chapters) {
      expect(chapter.glossary.length).toBeGreaterThan(0)
      expect(chapter.glossary.every((entry) => entry.ipa && entry.meaningCn && entry.meaningEn)).toBe(true)
      expect(chapter.illustrations?.[0]?.afterParagraph).toBe(-1)
      let previousIndex = -1
      for (const illustration of chapter.illustrations ?? []) {
        expect(illustration.path).toContain(`stories/${series.slug}/${volume.slug}/${chapter.key}-p`)
        expect(illustration.afterParagraph).toBeGreaterThanOrEqual(previousIndex)
        expect(illustration.afterParagraph).toBeLessThan(chapter.paragraphs.length)
        previousIndex = illustration.afterParagraph
        paths.add(illustration.path)
      }
    }
    expect(paths.size).toBe(85)
  })

  it('registers Saving the Sun Dragon as the second illustrated volume', () => {
    const sequel = findStoryVolume(series, 'saving-the-sun-dragon')!
    expect(series.volumes.slice(0, 2).map(({ number }) => number)).toEqual([1, 2])
    expect(sequel.number).toBe(2)
    expect(sequel.chapters.map(({ key }) => key)).toEqual(
      Array.from({ length: 14 }, (_, index) => `ch${String(index + 1).padStart(2, '0')}`),
    )
    expect(findStoryChapter(sequel, 'ch01')?.title).toBe('Dragons in the Sky')
    expect(findStoryChapter(sequel, 'ch05')?.paragraphs).toContain('Dear Drake,')
    expect(sequel.chapters.at(-1)?.title).toBe('Home')
    expect(sequel.chapters.every(({ glossary }) => glossary.length > 0)).toBe(true)
    const paths = new Set(sequel.chapters.flatMap(({ illustrations }) => illustrations?.map(({ path }) => path) ?? []))
    expect(paths.size).toBe(78)
    expect([...paths].every((path) => path.startsWith(`stories/${series.slug}/${sequel.slug}/`))).toBe(true)
  })

  it.each([
    ['call-of-the-sound-dragon', 'ch07', 'ch07-s012', '“Quack! Quack! Quack quack quack quack!”', 'Griffith scolded.'],
    ['curse-of-the-shadow-dragon', 'ch06', 'ch06-s019', 'She would always say, ‘Chaya follows me around just like a shadow.’”', '“That is very sweet,” Drake remarked.'],
  ])('preserves the reviewed narration boundary in %s / %s', (slug, key, id, text, nextText) => {
    const book = findStoryVolume(series, slug)!
    const sentences = splitStorySentences(findStoryChapter(book, key)!).flat()
    const index = sentences.findIndex((sentence) => sentence.id === id)
    expect(sentences.slice(index, index + 2).map((sentence) => sentence.text)).toEqual([text, nextText])
  })

  it('keeps all numbered books in order and lists the guide separately', () => {
    const books = series.volumes.filter((entry) => entry.kind !== 'guide')
    const guide = findStoryVolume(series, 'griffiths-guide-for-dragon-masters')!
    expect(books.map(({ number }) => number)).toEqual(Array.from({ length: 24 }, (_, index) => index + 1))
    expect(books.slice(2).reduce((total, entry) => total + entry.chapters.length, 0)).toBe(325)
    expect(guide.kind).toBe('guide')
    expect(guide.chapters).toHaveLength(20)
    const seaDragon = findStoryVolume(series, 'wave-of-the-sea-dragon')!
    expect(findStoryChapter(seaDragon, 'ch06')?.title).toBe('Enemies, Not Friends')
    const invisibleDragons = findStoryVolume(series, 'guarding-the-invisible-dragons')!
    expect(findStoryChapter(invisibleDragons, 'ch15')?.paragraphs[0]).toContain('The light from the Dragon Stone')
  })
})

describe('Magic Tree House story catalog', () => {
  const series = findStorySeries(storySeries, 'magic-tree-house')!
  const volume = findStoryVolume(series, 'dinosaurs-before-dark')!
  const knightAtDawn = findStoryVolume(series, 'the-knight-at-dawn')!

  it('registers Dinosaurs Before Dark as volume 1 with ten ordered chapters', () => {
    expect(series.title).toBe('Magic Tree House')
    expect(volume.number).toBe(1)
    expect(volume.chapters).toHaveLength(10)
    expect(volume.chapters.map((chapter) => chapter.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ])
    expect(volume.chapters[0]?.title).toBe('Into the Woods')
    expect(volume.chapters.at(-1)?.title).toBe('Home Before Dark')
  })

  it('keeps stable chapter and sentence anchors', () => {
    const chapter = findStoryChapter(volume, 'ch01')!
    const sentences = splitStorySentences(chapter).flat()
    expect(sentences[0]).toMatchObject({ id: 'ch01-s001', index: 1 })
    expect(new Set(sentences.map((sentence) => sentence.id)).size).toBe(sentences.length)
  })

  it('registers The Knight at Dawn as volume 2 with ten ordered chapters', () => {
    expect(knightAtDawn.number).toBe(2)
    expect(knightAtDawn.chapters).toHaveLength(10)
    expect(knightAtDawn.chapters.map((chapter) => chapter.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ])
    expect(knightAtDawn.chapters.map((chapter) => chapter.title)).toEqual([
      'The Dark Woods',
      'Leaving Again',
      'Across the Bridge',
      'Into the Castle',
      'Trapped',
      'Ta-da!',
      'A Secret Passage',
      'The Knight',
      'Under the Moon',
      'One Mystery Solved',
    ])
  })

  it('keeps volume 2 story body complete and excludes front matter and previews', () => {
    const body = knightAtDawn.chapters.flatMap((chapter) => chapter.paragraphs).join('\n')
    expect(body).toContain('Jack couldn’t sleep.')
    expect(body).toContain('Into the mist.')
    expect(body).toContain('heavy head')
    expect(body).toContain('hawks in hawk house')
    expect(body).toContain('they eat peacocks?')
    expect(body).not.toMatch(
      /Text copyright|Library of Congress|Special Preview|Mummies in the Morning/i,
    )
  })

  it('keeps stable anchors and chapter-scoped recording keys for volume 2', () => {
    const chapter = findStoryChapter(knightAtDawn, 'ch10')!
    const sentences = splitStorySentences(chapter).flat()
    expect(sentences[0]).toMatchObject({ id: 'ch10-s001', index: 1 })
    expect(new Set(sentences.map((sentence) => sentence.id)).size).toBe(sentences.length)
    expect(storyContentKey(knightAtDawn, chapter)).toBe('the-knight-at-dawn:ch10')
  })

  it('contains story body only', () => {
    const body = volume.chapters.flatMap((chapter) => chapter.paragraphs).join('\n')
    expect(body).not.toMatch(/Table of Contents|Text copyright|MagicTreeHouse\.com/i)
    expect(body).not.toMatch(/\bm filled\b|\bcoining toward\b/i)
  })

  it('builds stable recording keys and owner-scoped paths', () => {
    const chapter = volume.chapters[0]!
    expect(storyContentKey(volume, chapter)).toBe('dinosaurs-before-dark:ch01')
    expect(
      storyRecordingStoragePath({
        userId: 'user-1',
        scope: 'chapter',
        contentKey: storyContentKey(volume, chapter),
        recordingId: 'clip-1',
        extension: 'mp3',
      }),
    ).toBe('user-1/chapter/dinosaurs-before-dark/ch01/clip-1.mp3')
  })
})
