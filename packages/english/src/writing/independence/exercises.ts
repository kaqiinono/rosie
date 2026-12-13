import type { Genre, Grade, Trait } from '../types'

interface Exercise {
  title: string
  prompt: string
  goal: string
  check: string
}

type ByBand<T> = [early: T, middle: T, upper: T]

interface Scene {
  topics: ByBand<string>
  first: string
  next: string
  tone: string
  word: string
}

// Each task supplies its own material. The two parts also work as a single sentence.
const scenes: Record<Genre | 'open', Scene> = {
  description: {
    topics: [
      'Describe a toy boat in a puddle.',
      'Describe a fountain on a windy day.',
      'Describe a busy harbor seen through a foggy window.',
    ],
    first: 'the whole scene', next: 'a small detail you can see',
    tone: 'amazed', word: 'a verb that shows how something moves',
  },
  narrative: {
    topics: [
      'Tell how a pup got its ball back.',
      'Tell how a kite got stuck and came free.',
      'Tell how a runner who dropped the baton got back into the race.',
    ],
    first: 'what went wrong', next: 'what happened next',
    tone: 'excited', word: 'a verb that shows how fast someone moves',
  },
  explanation: {
    topics: [
      'Show a friend how to pack a school bag.',
      'Teach a friend to fold a paper fan.',
      'Explain how to test whether a paper bridge can hold five coins.',
    ],
    first: 'the first step', next: 'what to do next',
    tone: 'encouraging', word: 'a verb that tells readers what to do with their hands',
  },
  persuasion: {
    topics: [
      'Ask your class to grow a bean plant.',
      'Invite your class to start a book swap.',
      'Convince the school to set aside a quiet space for reading at recess.',
    ],
    first: 'what you want', next: 'one reason to agree',
    tone: 'friendly', word: 'a word that shows how your idea helps',
  },
  response: {
    topics: [
      '“Bo gave the last berry to Pip.” What do you think of Bo?',
      '“Kim won the race, then ran back to cheer for the last runner.” What do you think of Kim?',
      '“Ari erased his own name from the poster and wrote the name of the whole team.” What does this choice tell you about Ari?',
    ],
    first: 'what you think', next: 'a clue from the story',
    tone: 'thoughtful', word: 'a word that describes the character',
  },
  creative: {
    topics: [
      'A sock can talk. What does it want?',
      'A tiny cloud wants a job. What does it ask to do?',
      'A clock wants a day off. What would it do with the extra time?',
    ],
    first: 'who has a wish', next: 'the wish',
    tone: 'playful', word: 'a verb that brings the object to life',
  },
  research: {
    topics: [
      'Bird count. We saw 2 birds in the morning and 5 at noon. Tell how the count changed.',
      'Plant log. A plant was 4 cm tall on Monday and 7 cm tall on Friday. Report the change.',
      'Windmill log. The blades turned 8 times in the first minute and 12 times in the second. Report the difference without guessing why.',
    ],
    first: 'what changed', next: 'the numbers in the notes',
    tone: 'careful', word: 'a verb that shows the change',
  },
  open: {
    topics: [
      'Write about a big red box.',
      'Write about a surprise in a lunch box.',
      'Write about a mysterious package left on a theater stage.',
    ],
    first: 'what you notice', next: 'a detail that makes you curious',
    tone: 'curious', word: 'a word that helps readers picture the object',
  },
}

type Move = Omit<Exercise, 'prompt'> & { ask: (scene: Scene) => string }

const moves: Record<Trait, ByBand<Move>> = {
  ideas: [
    {
      title: '加一个小细节',
      ask: s => `Write one sentence. Include ${s.next}.`,
      goal: '写一句话，放进一个让人更明白的小细节。',
      check: '你能指给朋友看，哪几个词让这句话更清楚吗？',
    },
    {
      title: '给想法找个帮手',
      ask: s => `Write two sentences. Include ${s.next}. Be as specific as you can.`,
      goal: '用两句话讲清一件事，选一条和它有关的细节。',
      check: '遮住那条细节，读者会少知道什么？',
    },
    {
      title: '留下有用的细节',
      ask: s => `In two or three sentences, connect ${s.first} to ${s.next}. Leave out anything that takes the reader off topic.`,
      goal: '围绕一个重点写两三句，删去会把读者带到别处的话。',
      check: '每个细节都能帮助读者理解同一个重点吗？',
    },
  ],
  organization: [
    {
      title: '先说哪一句',
      ask: s => `Write two short sentences. Start with ${s.first}. Then add ${s.next}.`,
      goal: '先写一句开头，再写一句接上去。',
      check: '把这两句念给朋友听，朋友能跟上吗？',
    },
    {
      title: '让两句接上',
      ask: s => `Start with ${s.first}. In a second sentence, add ${s.next}. Use a word that links the two sentences.`,
      goal: '用一个词把第二句和第一句连起来。',
      check: '哪个词提醒读者这两句有什么关系？',
    },
    {
      title: '试试另一种开头',
      ask: s => `Try starting with ${s.first}, then with ${s.next}. Keep the clearer order and write both parts in two or three sentences.`,
      goal: '在心里交换两个要点的顺序，选一种更清楚的写法落笔。',
      check: '读者从开头能看出后面那句话为什么放在这里吗？',
    },
  ],
  voice: [
    {
      title: '说给朋友听',
      ask: s => `Say it to a friend. Write one sentence that sounds ${s.tone}.`,
      goal: '先用自己的口气说一遍，再写下一句。',
      check: '念出来像你平时对朋友说话吗？',
    },
    {
      title: '让读者听出语气',
      ask: s => `Write two sentences for a classmate. Sound ${s.tone} without using the word “${s.tone}”.`,
      goal: '写给同学读，用两句话让对方听出你的语气。',
      check: '哪几个词最能让同学听出你说话的口气？',
    },
    {
      title: '换一位读者',
      ask: () => 'Write one key sentence for a younger child. Write it again for an adult. Keep the meaning and adjust the tone.',
      goal: '同一个意思，分别写给小朋友和大人读。',
      check: '你为不同的读者换了哪些说法，又保留了什么信息？',
    },
  ],
  words: [
    {
      title: '挑一个贴切的词',
      ask: s => `Write one sentence. Pick ${s.word}.`,
      goal: '写一句话，挑一个能把意思说准的词。',
      check: '哪个词最能告诉朋友你想说的事？',
    },
    {
      title: '把一个词写准',
      ask: s => `Write one or two sentences. Reread them and choose ${s.word}. Replace a vague word if needed.`,
      goal: '读一读写好的句子，把意思模糊的词换得更准确。',
      check: '换过词以后，读者能更清楚地知道什么？',
    },
    {
      title: '近义词也有差别',
      ask: s => `Find ${s.word}. Think of a similar word. Write one or two sentences using the one that best fits the details.`,
      goal: '想两个意思相近的词，对照题目里的细节，只选最合适的一个写进去。',
      check: '换成另一个词，意思的轻重或范围会变吗？',
    },
  ],
  fluency: [
    {
      title: '换个开头读一读',
      ask: () => 'Write two short sentences. Start each with a different word. Read them aloud.',
      goal: '用不同的词开头，写两句短话，再连起来读。',
      check: '两句话连起来读顺口吗？',
    },
    {
      title: '两句合成一句',
      ask: s => `Think about ${s.first} and ${s.next}. Join both ideas in one smooth sentence. Read it aloud.`,
      goal: '把两层意思放进同一句话，重复的词可以少说一次。',
      check: '一口气读下来，两层意思都还在吗？',
    },
    {
      title: '让短句停一下',
      ask: () => 'Write one longer sentence and one short sentence. Read them in both orders. Keep the order that makes the key point stand out.',
      goal: '用一个长句和一个短句调整节奏，让重要的意思更突出。',
      check: '读到短句时，停顿突出了你想强调的地方吗？',
    },
  ],
  conventions: [
    {
      title: '看好句子两头',
      ask: () => 'Write one sentence. Start with a capital letter. Add an end mark.',
      goal: '写完一句话，检查开头的大写字母和结尾的标点。',
      check: '手指从开头移到结尾，两头都检查了吗？',
    },
    {
      title: '代词指的是谁',
      ask: () => 'Name a person or thing in one sentence. Use a pronoun for that person or thing in the next sentence.',
      goal: '用两句话介绍同一个人或事物，第二句用代词接上。',
      check: '把代词换回第一句里的人或事物，数量和意思都对得上吗？',
    },
    {
      title: '长开头在哪里停',
      ask: () => 'Write a sentence that starts with a when or if clause. Put a comma after the opening clause and finish the thought.',
      goal: '用 when 或 if 引出时间或条件，写完这一部分再加逗号，接上主要意思。',
      check: '逗号后面的部分单独读，能说清一件完整的事吗？',
    },
  ],
}

export function focusExercise(grade: Grade, trait: Trait, genre: Genre | null): Exercise {
  const band = grade <= 2 ? 0 : grade <= 4 ? 1 : 2
  const scene = scenes[genre ?? 'open']
  const { title, ask, goal, check } = moves[trait][band]
  return { title, prompt: `${scene.topics[band]} ${ask(scene)}`, goal, check }
}
