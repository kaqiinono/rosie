import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import PhonicsWord from '../../../packages/english/src/components/words/PhonicsWord'
import { describe, expect, it } from 'vitest'
import { PS_G2_WORDS } from '../../../packages/english/src/utils/english-data-ps-g2'
import { buildPhonicsSegments, colorizeWord, type PhonicsSegment } from '../../../packages/english/src/utils/phonics'

// Compare exactly what a reader sees: contiguous runs of the same colour.
function runs(segments: PhonicsSegment[]) {
  const groups: { text: string; cls: string }[] = []
  for (const { text, cls } of segments) {
    const last = groups.at(-1)
    if (last?.cls === cls) last.text += text
    else groups.push({ text, cls })
  }
  return groups.map(({ text, cls }) => text + ':' + cls.slice(3)).join(' ')
}

describe('PS G2 cards use the stored spelling, IPA and syllable boundaries', () => {
  it.each([
    ['house', 'h:plain ou:digraph se:cluster'],
    ['noodles', 'n:plain oo:digraph dle:suffix s:plain'],
    ['animal', 'a:vowel n:plain i:weak m:plain al:weak'],
    ['long', 'l:plain ong:rime'],
    ['panda', 'p:plain an:rime d:plain a:weak'],
    ['elephant', 'e:vowel l:plain e:weak ph:cluster an:weak t:plain'],
    ['garden', 'g:plain ar:r d:plain en:weak'],
    ['strong', 'str:blend ong:rime'],
  ])('%s', (word, expected) => {
    const entry = PS_G2_WORDS.find(row => row.word === word)!
    const segments = colorizeWord(word, entry.syllables, entry.ipa)
    expect(runs(segments)).toBe(expected)
    const observed = segments.map(s => (s.syllableDotBefore ? '·' : '') + s.text).join('')
    expect(observed).toBe(entry.syllables!.join('·'))
  })
})

describe('rules transfer to other words and pronunciations', () => {
  it.each([
    ['mouse', 'maʊs', 'm:plain ou:digraph se:cluster'],
    ['soup', 'suːp', 's:plain ou:digraph p:plain'],
    ['famous', 'ˈfeɪməs', 'f:plain a:long m:plain ous:suffix'],
    ['cousin', 'ˈkʌzən', 'c:plain ou:digraph s:plain i:weak n:plain'],
    ['song', 'sɒŋ', 's:plain ong:rime'],
    ['small', 'smɔːl', 'sm:blend all:rime'],
    ['noodle', 'ˈnuːdl̩', 'n:plain oo:digraph dle:suffix'],
    ['riddle', 'ˈrɪdəl', 'r:plain i:vowel d:plain dle:suffix'],
    ['tables', 'ˈteɪbəlz', 't:plain a:long ble:suffix s:plain'],
    ['metal', 'ˈmetəl', 'm:plain e:vowel t:plain al:weak'],
    ['golden', 'ˈgəʊldən', 'g:plain o:long ld:plain en:weak'],
    ['hen', 'hen', 'h:plain e:vowel n:plain'],
    ['bank', 'bæŋk', 'b:plain a:vowel nk:cluster'],
    ['uphill', 'ˌʌpˈhɪl', 'u:vowel ph:plain i:vowel ll:plain'],
    ['live', 'lɪv', 'l:plain i:vowel v:plain e:silent'],
    ['live', 'laɪv', 'l:plain i:magic v:plain e:magic'],
    ['talk', 'tɔːk', 't:plain al:rime k:plain'],
    ['wrist', 'rɪst', 'w:silent r:plain i:vowel st:blend'],
    ['knit', 'nɪt', 'k:silent n:plain i:vowel t:plain'],
    ['lamb', 'læm', 'l:plain a:vowel m:plain b:silent'],
    ['ping-pong', 'ˈpɪŋ pɒŋ', 'p:plain i:vowel ng:cluster -p:plain ong:rime'],
    ['sing', 'sɪŋ', 's:plain i:vowel ng:cluster'],
  ])('%s /%s/', (word, ipa, expected) => {
    expect(runs(colorizeWord(word, undefined, ipa))).toBe(expected)
  })

  it('uses the marked stress, including before a consonant onset', () => {
    expect(runs(colorizeWord('limit', undefined, '/ˈlɪm.ɪt/'))).toBe('l:plain i:vowel m:plain i:weak t:plain')
  })

  it('places both ends of a magic-e arc and excludes a silent e after a short vowel', () => {
    const arcs = (ipa: string) => colorizeWord('live', undefined, ipa)
      .filter(s => s.magicArcStart || s.magicArcEnd).map(s => s.text)
    expect(arcs('/laɪv/')).toEqual(['i', 'e'])
    expect(arcs('/lɪv/')).toEqual([])
  })

  it('does not use a sound from elsewhere in the word to justify a group', () => {
    expect(colorizeWord('strong', undefined, '/strɪŋ/').some(s => s.cls === 'ph-rime')).toBe(false)
  })

  it('can read a phrase transcription one token at a time, retaining case and punctuation', () => {
    expect(buildPhonicsSegments('Strong HOUSE!', undefined, '/strɒŋ haʊs/').map(runs)).toEqual([
      'Str:blend ong:rime', 'H:plain OU:digraph SE:cluster !:plain',
    ])
  })

  it('falls back conservatively for missing, mismatched and unrecognised transcriptions', () => {
    for (const ipa of [undefined, '', '/?/', '/haʊs ekstra/']) {
      expect(runs(buildPhonicsSegments('house', undefined, ipa)[0])).toBe('house:plain')
    }
    expect(buildPhonicsSegments('long song', undefined, '/lɒŋ/').map(runs)).toEqual([
      'lo:plain ng:cluster', 'so:plain ng:cluster',
    ])
    expect(runs(colorizeWord('uphill', ['up', 'hill']))).toBe('uphill:plain')
  })
})

it('renders the aligned classes through the shared card component', () => {
  const panel = document.createElement('div')
  panel.innerHTML = renderToStaticMarkup(createElement(PhonicsWord, {
    text: 'noodles', syllables: ['noo', 'dles'], ipa: '/ˈnuːdəlz/',
  }))
  expect(panel.textContent).toBe('noodles')
  expect(Array.from(panel.querySelectorAll('.ph-suffix'), node => node.textContent).join('')).toBe('dle')
})

it('preserves the displayed text for every PS G2 vocabulary entry', () => {
  for (const entry of PS_G2_WORDS) {
    const groups = buildPhonicsSegments(entry.word, entry.syllables, entry.ipa)
    expect(groups.map(group => group.map(s => s.text).join('')).join(' ')).toBe(entry.word)
  }
})
