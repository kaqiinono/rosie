import { StoryShelf, storyBookSearchEntries, storyShelfEntries } from '@rosie/english'

export default function StoriesPage() {
  return <StoryShelf entries={storyShelfEntries} books={storyBookSearchEntries} />
}
