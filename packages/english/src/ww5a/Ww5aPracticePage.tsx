'use client'

import WordRoundsPracticePage, {
  ScopedWordRoundsPractice,
  type ScopedWordRoundsPracticeProps,
} from '../word-rounds/WordRoundsPractice'

export function Ww5aScopedPractice(props: ScopedWordRoundsPracticeProps) {
  return <ScopedWordRoundsPractice {...props} />
}

export default function Ww5aPracticePage() {
  return <WordRoundsPracticePage stage="5A" />
}
