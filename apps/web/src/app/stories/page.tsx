import { StoryShelf } from '@rosie/english'
import { storyCatalog } from '@rosie/english/utils/story-catalog'
import { getStoryCatalog } from '@/lib/story-library'

export default async function StoriesPage() {
  const { storyBookSearchEntries, storyShelfEntries } = storyCatalog(await getStoryCatalog())
  return <StoryShelf entries={storyShelfEntries} books={storyBookSearchEntries} />
}
