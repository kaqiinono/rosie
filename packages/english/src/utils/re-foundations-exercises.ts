import type { GrammarExerciseItem } from '../grammar/types'
import type { ReadingLearningSection } from './reading-data'

// Reading Explorer Foundations, 3e · Unit 1. 页码与题号按学生书，答案参照教师用书。
const words1A = ['explore', 'knock', 'maybe', 'pass', 'speed', 'strange', 'technology', 'thin']
const words1B = ['finally', 'lost', 'natural', 'piece', 'purpose', 'report', 'sink', 'strike']

function wordRefs(lesson: 'Lesson 1' | 'Lesson 2', words: string[]) {
  return words.map((word) => ({ stage: 'REF', unit: 'Unit 1 (REF)', lesson, word }))
}

function discuss(number: number, prompt: string): GrammarExerciseItem {
  return { number, type: 'short_answer', prompt, answer: '' }
}

function fill(number: number, prompt: string, ...answers: string[]): GrammarExerciseItem {
  return { number, type: 'fill_blank', prompt, answer: answers.join('\n') }
}

// 显式标注选项字母，以免首项的英文冠词 “A” 被当作序号。按字母判分，保留选项中的逗号。
function choice(
  number: number,
  prompt: string,
  options: string[],
  answer: 'A' | 'B' | 'C',
  explanation?: string,
): GrammarExerciseItem {
  return {
    number,
    type: 'multiple_choice',
    prompt,
    options: options.map((text, index) => String.fromCharCode(65 + index) + '. ' + text),
    answer,
    explanation,
  }
}

function match(options: string[], pairs: [string, string][]): GrammarExerciseItem[] {
  return pairs.map(([prompt, answer], index) => ({
    number: index + 1,
    type: 'matching',
    prompt,
    options,
    answer,
  }))
}

export const reFoundations1AExercises: ReadingLearningSection[] = [
  {
    type: 'exercises',
    id: 'warm-up',
    eyebrow: '单元热身 · Mysteries',
    title: 'Warm Up · California’s Sailing Stones',
    description:
      'California’s “sailing stones” were once a mystery. We now know that the rocks are moved by strong winds when the ground is icy.',
    groups: [
      {
        section: '1',
        bookPage: 7,
        instruction: 'Discuss these questions with a partner.',
        items: [
          discuss(1, 'Read the caption. How do the rocks move?'),
          discuss(2, 'Do you think there are things that science cannot explain? If so, give an example.'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'before-you-read',
    eyebrow: '1A · 读前准备',
    title: 'Before You Read',
    description:
      'An artist’s drawing of ‘Oumuamua—a strangely shaped object that passed by Earth. Astronomers are not sure if it was an asteroid, or something else altogether.',
    groups: [
      {
        section: 'A',
        bookPage: 8,
        instruction: 'Read the caption. Complete the definitions using “astronomers” and “asteroid”.',
        items: [
          fill(1, '______ — scientists who study objects in space', 'astronomers'),
          fill(2, '______ — a rock that moves through space', 'asteroid'),
        ],
      },
      {
        section: 'B',
        bookPage: 8,
        instruction: 'Skim the passage.',
        items: [
          fill(1, 'According to some scientists, what else could ‘Oumuamua be? A piece of ______.', 'alien technology'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'reading-comprehension',
    eyebrow: '1A · 阅读理解',
    title: 'Reading Comprehension',
    groups: [
      {
        section: 'A',
        bookPage: 11,
        instruction: 'Choose the best answer for each question.',
        items: [
          choice(1, 'What is the reading mainly about?', [
            'new technology to help scientists find asteroids',
            'the largest asteroid ever seen by scientists',
            'a mysterious object that passed by Earth',
          ], 'C', '从 A 段的发现到 D 段尚未解开的谜，全文都在讨论 ‘Oumuamua。'),
          choice(2, 'What did scientists learn from studying ‘Oumuamua’s speed and direction?', [
            'It came from another star system.',
            'It was possible it could hit the Earth.',
            'It was an asteroid.',
          ], 'A', 'A 段的 interstellar 和 B 段的 a far-off star system 都指向太阳系以外。'),
          choice(3, 'What is NOT given as a reason why ‘Oumuamua could be an alien spaceship?', [
            'the object’s size and shape',
            'the object’s change in speed',
            'the object’s color',
          ], 'C', 'C 段提到细长的外形和速度的变化，没有提到颜色。'),
          choice(4, 'In paragraph C, what does “considered” mean?', [
            'explained in detail',
            'thought about carefully',
            'chosen from a list',
          ], 'B', 'Loeb 说每种可能性都值得仔细考虑。'),
          choice(5, 'According to the infographic on page 10, when was ‘Oumuamua first seen from Earth?', [
            'as it entered the inner solar system',
            'just before it passed the sun',
            'after it passed the sun',
          ], 'C', '沿轨迹看第 ② 和 ③ 个标记。它先经过太阳，之后才被天文学家观测到。'),
        ],
      },
      {
        section: 'B',
        bookPage: 11,
        instruction: 'Complete the summary with the phrases. One is extra.',
        items: match(
          ['alien technology', 'a cucumber', 'another star system', 'a rock', 'its speed and direction', 'our solar system'],
          [
            ['In October 2017, astronomers saw a strange object that was shaped like ______.', 'a cucumber'],
            ['By studying ______, the scientists realized …', 'its speed and direction'],
            ['… that the object had come from ______.', 'another star system'],
            ['The object was called ‘Oumuamua. Most scientists think it was just ______.', 'a rock'],
            ['However, others—such as Abraham Loeb—have suggested it could be a piece of ______.', 'alien technology'],
          ],
        ),
      },
    ],
  },
  {
    type: 'exercises',
    id: 'reading-skill',
    eyebrow: '1A · 阅读技巧',
    title: 'Scanning · 扫读',
    description:
      'You scan a text when you want to find specific information. When you scan, you only look for the information you want. You don’t read the rest of the text. For example, for the question “What does ‘Oumuamua mean in Hawaiian?” look through the text for the words ‘Oumuamua and Hawaiian, and possibly quotation marks (“ ”).',
    groups: [
      {
        section: 'A',
        bookPage: 12,
        instruction: 'Look back at Reading A. Find these words as quickly as you can. Write the paragraph letters.',
        items: [
          fill(1, 'Hawaii · ______', 'A'),
          fill(2, 'surprising · ______', 'A'),
          fill(3, 'theory · ______', 'B'),
          fill(4, 'alien · ______', 'C'),
          {
            number: 5,
            type: 'fill_blank',
            prompt: 'solar system · ______ and ______',
            answer: 'A, C',
            acceptedAnswerSets: [['A', 'C'], ['C', 'A']],
          },
          fill(6, 'likely · ______', 'D'),
        ],
      },
      {
        section: 'B',
        bookPage: 12,
        instruction: 'Read the questions below. Think about what answers you need to look for. Then scan Reading A and the infographic on page 10, and write the answers.',
        items: [
          fill(1, 'When did astronomers first see ‘Oumuamua? ______', 'October 2017', 'in October 2017'),
          fill(2, 'What does ‘Oumuamua mean in Hawaiian? ______', 'visitor from afar', 'a visitor from afar'),
          fill(3, 'When did ‘Oumuamua’s speed increase? ______', 'after it passed the sun', 'after passing the sun'),
          fill(4, 'What is Abraham Loeb’s job? ______', 'professor', 'a professor'),
          fill(5, 'Where does Abraham Loeb work? ______', 'Harvard University', 'at Harvard University', 'Harvard'),
          fill(6, 'When did ‘Oumuamua enter the inner solar system? ______', 'August 2017', 'in August 2017'),
          fill(7, 'What was ‘Oumuamua’s top speed? ______ km/h', '315,800', '315800', '315,800 km/h', '315800 km/h'),
          fill(8, 'How far was ‘Oumuamua from Earth when it was first seen? ______ km', '33,000,000', '33000000', '33 million', '33,000,000 km', '33000000 km', '33 million km'),
        ],
      },
      {
        section: '思考',
        bookPage: 12,
        instruction: 'Critical Thinking · Applying Ideas. Note some ideas below. Then discuss with a partner.',
        items: [
          discuss(1, 'What extra information about ‘Oumuamua would be useful to help scientists solve the mystery?'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'place-vocabulary',
    eyebrow: '1A · 词汇练习',
    title: 'Vocabulary Practice · Crop Circles',
    wordRefs: wordRefs('Lesson 1', words1A),
    description:
      'A farmer wakes up to find something very strange. Someone, or maybe something, has made unusual shapes in his field by pushing down his crops. The shapes can only be seen from the sky. These are called crop circles. ' +
      'Some people think that aliens make crop circles when they land their spaceships. However, it seems clear that they are made by people. The technology to make them is simple—just a rope and different sizes of wood to make thick or thin lines. ' +
      'Some people make crop circles so others will believe in aliens. Other people make them just for fun. Crops are plants grown in large amounts.',
    groups: [
      {
        section: 'A',
        bookPage: 13,
        instruction: 'Read the information. Match each word with its definition.',
        items: match(['strange', 'maybe', 'technology', 'thin'], [
          ['hard to understand or explain', 'strange'],
          ['perhaps, possibly', 'maybe'],
          ['not wide or thick', 'thin'],
          ['the use of science and machines to do things', 'technology'],
        ]),
      },
      {
        section: 'B',
        bookPage: 13,
        instruction: 'Match the two parts of each definition.',
        items: match(
          ['you hit it.', 'you go very fast.', 'you learn more about it.', 'you do not stop there.'],
          [
            ['If you move at high speed,', 'you go very fast.'],
            ['If you knock something,', 'you hit it.'],
            ['If you pass a place,', 'you do not stop there.'],
            ['When you explore a place,', 'you learn more about it.'],
          ],
        ),
      },
      {
        section: 'C',
        bookPage: 13,
        instruction: 'The past tense of the verb pass (passed) is sometimes confused with the preposition past. Complete the sentences by choosing the correct words.',
        items: [
          choice(1, 'Scientists saw a large asteroid moving ______ Earth.', ['past', 'passed'], 'A'),
          choice(2, 'I ______ by the supermarket on my way home, so I bought some bread.', ['passed', 'past'], 'A'),
          choice(3, 'My friend just walked ______ me and didn’t stop to chat.', ['passed', 'past'], 'B'),
          choice(4, '‘Oumuamua reached its top speed as it ______ the sun.', ['past', 'passed'], 'B'),
        ],
      },
    ],
  },
]

export const reFoundations1BExercises: ReadingLearningSection[] = [
  {
    type: 'exercises',
    id: 'before-you-read',
    eyebrow: '1B · 读前准备',
    title: 'Before You Read',
    description: 'Long ago, the Greek writer Plato wrote about Atlantis—an island that disappeared into the sea.',
    groups: [
      {
        section: 'A',
        bookPage: 14,
        instruction: 'Read the caption.',
        items: [
          fill(1, 'Who wrote the story of Atlantis? ______', 'Plato', 'the Greek writer Plato'),
          fill(2, 'What happened to the island? It ______ into the sea.', 'disappeared', 'sank'),
        ],
      },
      {
        section: 'B',
        bookPage: 14,
        instruction: 'Quickly scan the passage. Remember that names of people and places usually start with capital letters. Write them in the order they appear.',
        items: [
          {
            number: 1,
            type: 'fill_blank',
            prompt: 'What names of people can you find? ______, ______, ______, ______',
            answer: 'Plato, Robert Sarmast, Mark Adams, Richard Ellis',
            acceptedAnswerSets: [['Plato', 'Robert Sarmast', 'Mark Adams', 'Richard Ellis']],
          },
          {
            number: 2,
            type: 'fill_blank',
            prompt: 'What names of places are mentioned? ______, ______, ______, ______',
            answer: 'Atlantis, Atlantic Ocean, Cyprus, Morocco',
            acceptedAnswerSets: [
              ['Atlantis', 'Atlantic Ocean', 'Cyprus', 'Morocco'],
              ['Atlantis', 'the Atlantic Ocean', 'Cyprus', 'Morocco'],
            ],
          },
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'reading-comprehension',
    eyebrow: '1B · 阅读理解',
    title: 'Reading Comprehension',
    groups: [
      {
        section: 'A',
        bookPage: 16,
        instruction: 'Choose the best answer for each question.',
        items: [
          choice(1, 'What could be another title for the reading?', [
            'Atlantis Sinks',
            'Is Atlantis Real?',
            'I Found Atlantis!',
          ], 'B', '开头和结尾提出了同一个疑问，亚特兰蒂斯真的存在过吗？'),
          choice(2, 'What happened after Robert Sarmast said he found Atlantis?', [
            'He wrote a book about his findings.',
            'Richard Ellis said that Atlantis was not real.',
            'He found out the structures were not man-made.',
          ], 'C', 'C 段的 later 提示了先后顺序。后来科学家发现那些构造是天然形成的。'),
          choice(3, 'What is the main idea of paragraph C?', [
            'Scientists believe Atlantis is just a story.',
            'Explorers found a city under the sea near Morocco.',
            'People have looked for Atlantis, but no one has found it.',
          ], 'C', 'C 段讲了两次寻找亚特兰蒂斯的经历，两个地点都缺少确凿证据。'),
          choice(4, 'Why does Mark Adams believe Atlantis could be in Morocco?', [
            'He discovered the remains of houses in the ocean there.',
            'He found colored stones similar to ones described by Plato.',
            'He found a map that showed Atlantis’s location in the Atlantic Ocean.',
          ], 'B', 'C 段提到 Adams 在沙漠中发现的红色和黑色石头，和 Plato 描述的很像。'),
          choice(5, 'In paragraph D, which sentence is closest in meaning to “there is not a piece of solid evidence” for a real Atlantis?', [
            'There is only one reason to believe the Atlantis story is true.',
            'The story of Atlantis is made up of many small pieces.',
            'There is nothing to make us believe the Atlantis story is true.',
          ], 'C', 'D 段的 not a piece of solid evidence 表示一点确凿证据也没有。'),
        ],
      },
      {
        section: 'B',
        bookPage: 16,
        instruction: 'Write short answers to the questions below. Use words from the passage for each answer.',
        items: [
          fill(1, 'When did Plato write about Atlantis? ______', 'over two thousand years ago', 'over 2,000 years ago', 'over 2000 years ago', 'more than 2,000 years ago', 'more than 2000 years ago'),
          fill(2, 'When did Robert Sarmast report finding the remains of a city? ______', 'in 2004', '2004'),
          fill(3, 'What was the title of Mark Adams’s book? ______', 'Meet Me in Atlantis'),
          fill(4, 'Which author thinks Atlantis is just a story? ______', 'Richard Ellis', 'Ellis'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'reading-skill',
    eyebrow: '1B · 阅读技巧',
    title: 'Skimming · 略读',
    description:
      'You skim when you look quickly at the whole reading to see what it is about. You do not read every word. Instead, look at the title, headings, photos, and captions. Read the first line of each paragraph, and quickly read the conclusion.',
    groups: [
      {
        section: 'A',
        bookPage: 17,
        instruction: 'Look at these reasons for reading. For each reason, should you skim or scan?',
        items: [
          choice(1, 'to see if a story is funny or serious', ['Skim', 'Scan'], 'A'),
          choice(2, 'to find the names of countries mentioned', ['Skim', 'Scan'], 'B'),
          choice(3, 'to find a quote (“ ”) by a scientist', ['Skim', 'Scan'], 'B'),
          choice(4, 'to see how the author feels about a topic', ['Skim', 'Scan'], 'A'),
        ],
      },
      {
        section: 'B',
        bookPage: 17,
        instruction:
          'Quickly skim this passage. The Lost Continent in the Pacific Ocean — People believe that thousands of years ago the lost continent of Mu sank because of an earthquake. Today, no one knows if there really was a place called Mu, or where it was. ' +
          'However, Professor Masaaki Kimura thinks he knows where the remains of Mu are. He believes they are near the Yonaguni Islands of Japan. Kimura thinks the strange structures he has found were made by people. Some other researchers don’t think so. No one is sure, but the research continues.',
        items: [
          choice(1, 'What is it mainly about?', [
            'A diver who found Atlantis in the Pacific Ocean',
            'A scientist who believes he has found a lost land near Japan',
            'A strange structure that was found in a Japanese city',
          ], 'B', '先读标题和每段首句。Kimura 教授认为他找到了传说中的 Mu，结尾说明研究仍在继续。'),
        ],
      },
      {
        section: '思考',
        bookPage: 17,
        instruction: 'Critical Thinking · Synthesizing Information. Note your ideas below. Then discuss with a partner.',
        items: [
          discuss(1, 'Which mystery do you think will be more difficult to solve, Atlantis or ‘Oumuamua? Why?'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'place-vocabulary',
    eyebrow: '1B · 词汇练习',
    title: 'Vocabulary Practice · Santorini',
    wordRefs: wordRefs('Lesson 2', words1B),
    description:
      'Some people believe the Greek island of Santorini is the likely location for the lost city of Atlantis. The two are similar in several ways. ' +
      'Plato described Atlantis as being in the shape of a circle. In the past, Santorini was also circular. However, the island was struck by earthquakes and nearly destroyed by a volcano, causing parts of the island to sink. There were also people living in cities on Santorini for thousands of years. ' +
      'There are, however, important differences. First of all, the dates in Plato’s writing do not match with events on Santorini. Plato also said Atlantis was in the Atlantic Ocean, but Santorini is in the Mediterranean Sea. And finally, the sizes of the two islands are very different. Atlantis was described as very large, but Santorini is small.',
    groups: [
      {
        section: 'A',
        bookPage: 18,
        instruction: 'Read the information. Match each word with its definition.',
        items: match(['lost', 'struck', 'sink', 'finally'], [
          ['lastly, in the end', 'finally'],
          ['unable to be found', 'lost'],
          ['suddenly hit', 'struck'],
          ['to move slowly downwards, often in water', 'sink'],
        ]),
      },
      {
        section: 'B',
        bookPage: 18,
        instruction: 'Complete the sentences. Choose the correct options.',
        items: [
          choice(1, 'Something natural is ______ by humans.', ['made', 'not made'], 'B'),
          choice(2, 'A piece of something is ______ of it.', ['all', 'part'], 'B'),
          choice(3, 'To find out the purpose of something, you should ask ______', ['“Where?”', '“Why?”'], 'B'),
          choice(4, 'When you report something, you ______ others about it.', ['don’t tell', 'tell'], 'B'),
        ],
      },
      {
        section: 'C',
        bookPage: 18,
        instruction: 'Many verbs, such as sink and strike, have irregular past forms. Complete the sentences using these words — sink, sank, strike, struck.',
        items: [
          fill(1, 'Last night, large waves ______ the side of the ship.', 'struck'),
          fill(2, 'If you drop coins in water, they ______.', 'sink'),
          fill(3, 'Earthquakes often ______ in countries along the Pacific.', 'strike'),
          fill(4, 'Sadly, their small boat ______ in the storm.', 'sank'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'before-you-watch',
    eyebrow: 'Moon Mystery · 观看前',
    title: 'Before You Watch',
    description:
      'For many years, scientists have searched for life in space. Spacecrafts have been sent to every planet in the solar system, and robots have landed on the surfaces of Mars and Venus. So far, nothing has been found. Many believe, however, that the best places to look for life might not be planets at all. Europa—one of Jupiter’s many moons—is thought to have conditions where life may exist. Whether it does or not remains a mystery for now.',
    groups: [
      {
        section: 'A',
        bookPage: 19,
        instruction: 'Read the information. The words “surfaces”, “conditions”, and “exist” appear in the video. Complete the definitions with the correct form of each word.',
        items: [
          fill(1, 'If something ______, it stays alive.', 'exists'),
          fill(2, 'The ______ of something is the outside part of it.', 'surface'),
          fill(3, 'The ______ of a place include things like its temperature or weather.', 'conditions'),
        ],
      },
      {
        section: 'B',
        bookPage: 19,
        instruction: 'Note your ideas. Then discuss with a partner.',
        items: [
          discuss(1, 'Why do you think scientists believe there might be life on Europa? What conditions might exist there?'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'while-you-watch',
    eyebrow: 'Moon Mystery · 观看时',
    title: 'While You Watch',
    groups: [
      {
        section: 'A',
        bookPage: 20,
        instruction: 'Watch the video. Choose the correct answer.',
        items: [
          choice(1, 'Why do scientists believe Europa is a good place to look for life?', [
            'It may have an ocean beneath its surface.',
            'Its surface temperature is similar to Earth’s.',
            'It is a similar size to Earth’s moon.',
          ], 'A', '留意视频中对冰层下方的描述。may 表示科学家的推测。'),
        ],
      },
      {
        section: 'B',
        bookPage: 20,
        instruction: 'Watch the video again. Complete the notes about Europa.',
        items: [
          fill(1, 'Discovered by Galileo in ______', '1610'),
          fill(2, 'Slightly smaller than ______', 'Earth’s moon', 'the moon', 'our moon'),
          fill(3, 'Surface covered in ______', 'ice'),
          fill(4, 'Life has been found on ______ in similar conditions.', 'Earth', 'the Earth'),
          fill(5, 'Future missions may send a(n) ______ to Europa.', 'robot'),
        ],
      },
      {
        section: '思考',
        bookPage: 20,
        instruction: 'Critical Thinking · Applying Ideas. Note your ideas or draw a picture. Explain your ideas to a partner.',
        items: [
          discuss(1, 'Consider what you know about the conditions on Europa. If scientists do find life there, what do you think it will look like?'),
        ],
      },
    ],
  },
  {
    type: 'exercises',
    id: 'vocabulary-review',
    eyebrow: 'Unit 1 · 单元自评',
    title: 'Vocabulary Review',
    description: 'Do you remember the meanings of these words? Look back at the unit and review any words you’re not sure of. * Academic Word List',
    groups: [
      {
        section: 'A+B',
        bookPage: 20,
        instruction: 'Write down the words you know. Then review the rest.',
        items: [
          discuss(1, 'Reading A · explore · knock · maybe · pass · speed · strange · technology* · thin'),
          discuss(2, 'Reading B · finally* · lost · natural · piece · purpose · report · sink · strike'),
        ],
      },
    ],
  },
]
