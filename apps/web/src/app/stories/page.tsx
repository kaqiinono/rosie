import { StoryShelf } from '@rosie/english'
import { storyBookSearchEntries, storyShelfEntries } from '@rosie/english/utils/story-data'

export default function StoriesPage() {
  return <StoryShelf entries={storyShelfEntries} books={storyBookSearchEntries} />
}
