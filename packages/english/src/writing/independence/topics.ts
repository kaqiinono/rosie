import type { Grade, Genre } from '../types'

// Each prompt stands on its own. The stories and source cards are fictional.
export const delayedTopics: Record<Grade, Record<Genre, { title: string; prompt: string; goal: string }>> = {
  1: {
    description: {
      title: '手里的小贝壳',
      prompt: 'Picture a shell in your hand. Tell a friend how it looks and feels.',
      goal: '写一写贝壳的样子和摸起来的感觉，让朋友也能想象出来。',
    },
    narrative: {
      title: '轮到我了',
      prompt: 'Tell about a time you waited for a turn. What happened when it was your turn?',
      goal: '按顺序讲一件真事，从等候一直讲到轮到你以后的事。',
    },
    explanation: {
      title: '给玩偶铺张床',
      prompt: 'Teach a friend how to make a little bed for a doll. Put the steps in order.',
      goal: '用表示先后的词，让朋友跟着你一步一步铺好小床。',
    },
    persuasion: {
      title: '一起唱哪首歌',
      prompt: 'Pick a song. Tell your friends why it would be fun to sing it together. Invite them to sing.',
      goal: '说出想唱的歌和选它的理由，再友好地邀请大家。',
    },
    response: {
      title: '叶子下面',
      prompt: 'Read “A Dry Spot.”\n\nRain fell on Dot. She ran under a big leaf. Two wet ants ran by. Dot held up the leaf. In they came!\n\nTell a friend what Dot did. Which part did you like? Tell why.',
      goal: '讲讲朵朵做了什么，用故事里的一件事说清你喜欢的原因。',
    },
    creative: {
      title: '一朵想下雨的云',
      prompt: 'A little cloud wants to water a garden. The wind blows it away. Make up a story about how the cloud gets back.',
      goal: '写出小云朵的麻烦，让它想个办法回到花园。',
    },
    research: {
      title: '小马的生活',
      prompt: 'Read this page from “Hill Farm.”\n\nPip is a brown pony. He eats hay. He sleeps in a barn. A white star marks his nose.\n\nWhat does Pip look like? Where does he sleep? Write a little report in your own words.',
      goal: '从资料页找出小马的样子和睡觉的地方，再用自己的话写下来。',
    },
  },
  2: {
    description: {
      title: '幕布后的木偶',
      prompt: 'Imagine a puppet show. Describe one puppet in a paragraph so a friend can spot it by its looks, its voice, and a move it likes to make.',
      goal: '把木偶的样子、声音和常做的动作写在一段里，让朋友认出它。',
    },
    narrative: {
      title: '快要倒了',
      prompt: 'Tell about a time you built something with your hands. What happened at the trickiest part? Give that moment its own paragraph.',
      goal: '按顺序讲一次动手做东西的经历，把最难的那一刻单独写一段。',
    },
    explanation: {
      title: '桌上的小小展览',
      prompt: 'Teach a friend how to set up a tiny art show on a table. Explain what to gather, how to set it up, and how to tell when it is ready.',
      goal: '分段写清要准备什么、怎么布置和怎样知道可以开场了。',
    },
    persuasion: {
      title: '为故事选个主角',
      prompt: 'A writer wants ideas for a new story. Write a friendly letter asking the writer to choose a character you like. Explain why readers would enjoy that character.',
      goal: '给作家写封信，礼貌地推荐一个主角，说说读者会喜欢它的理由。',
    },
    response: {
      title: '会响的口袋',
      prompt: 'Read “The Pocket.”\n\nEach time Gus took a step, his coat went ding! He emptied both pockets. Out came a nut and a red string. He took one more step. Ding! A tiny door swung open under a button. A mouse rang a bell and called, “Next stop, the cheese shop!”\n\nWrite a short review for a friend. Share a favorite part and say why the story is worth reading. Save the surprise at the end.',
      goal: '介绍故事里的怪事和你喜欢的片段，给朋友一个阅读理由，把谜底留给朋友。',
    },
    creative: {
      title: '雪人的帽子',
      prompt: 'A snowman needs a hat that will stay on in the wind. Tell a story in which friends come along one at a time. Let the last friend try something surprising.',
      goal: '让朋友们一个个出场，各试一种办法，最后用意想不到的办法解决麻烦。',
    },
    research: {
      title: '面包推车去哪里',
      prompt: 'Read two notes about a town bakery.\n\nThe bakery sign says, “Our cart leaves at eight. It stops at the park and the dock.”\n\nIn an interview, the driver says, “I pack rolls on top. At the dock, the boat crews buy them all.”\n\nWhere does the cart go? What has the driver seen? Write a short report in your own words. Tell which note helped you with each part.',
      goal: '把告示上的路线和车夫亲眼看到的事分开写，告诉读者每条消息从哪里来。',
    },
  },
  3: {
    description: {
      title: '橱窗里藏着什么',
      prompt: 'Design a tiny shop window in your mind. Describe it for a friend, moving from one side to the other. Give each part its own paragraph and tell which detail you like most.',
      goal: '选定一个方向，分段带朋友看橱窗里的物品，最后点出你最喜欢的细节。',
    },
    narrative: {
      title: '我们一起完成的事',
      prompt: 'Tell about a time you made something with another person. Show what each of you did and how the two parts came together.',
      goal: '按事情发生的顺序写出两个人各自的动作，让读者看懂你们怎样合作。',
    },
    explanation: {
      title: '值得保留的习惯',
      prompt: 'Choose a habit you would like to keep as you grow older. Explain two ways it makes a difference in your life. Give an example of each.',
      goal: '说清想保留的习惯，每段用一个生活中的例子解释它给你带来的影响。',
    },
    persuasion: {
      title: '给小读者杂志的信',
      prompt: 'Write to the editor of a magazine for children. Ask for a new page you would enjoy. Give two different reasons why other readers would want it too.',
      goal: '给编辑写一封信，用两个不同的理由支持你的建议，结尾礼貌地提出请求。',
    },
    response: {
      title: '空着的那一小块',
      prompt: 'Read “The Last Square.”\n\nOur class painted a town on a wall of square tiles. Everyone wanted to finish by Friday. One tile stayed white. “Did we run out of paint?” I asked. Ben shook his head. “Luz gets back on Monday.” On Monday, Luz studied the houses, the school, and the river. Then she painted a bridge on the last tile.\n\nReview the story for a friend. Describe the puzzle, share a detail you like, and explain an idea the story gave you. Keep the last picture a secret.',
      goal: '说清故事开头的疑问，挑一处喜欢的细节讲讲你的发现，保留结尾的惊喜。',
    },
    creative: {
      title: '影子跑走了',
      prompt: 'One sunny morning, your shadow slips off your feet and runs ahead of you. Tell the adventure using “I.” Let something you find along the way help you solve a problem.',
      goal: '让“我”走进奇遇，借助场景里的一样东西解决影子带来的麻烦。',
    },
    research: {
      title: '钟楼的小秘密',
      prompt: 'Use two sources from the town of Moss Hill.\n\nThe town guide says, “The clock tower has four faces. A clock faces each street that meets at the square.”\n\nThe clock keeper writes, “I climb 60 steps every Friday. At the top, I turn a heavy key to keep the clock running for another week.”\n\nWho can see the time from the streets? How does the keeper keep the clock running? Answer in two short paragraphs. Use your own words and name both sources.',
      goal: '围绕两个问题分别整理资料，用自己的话分段作答，并标明消息来自哪里。',
    },
  },
  4: {
    description: {
      title: '走进一辆巡游花车',
      prompt: 'Imagine a parade float that carries a whole tiny world. Guide a visitor from the front to the back. Use sights, sounds, and smells along the way. Save a hidden feature for the last stop.',
      goal: '按照参观路线安排段落，调动不同感官，把一个隐蔽的细节留到最后。',
    },
    narrative: {
      title: '开口的那一秒',
      prompt: 'Tell a true story about a time you spoke up in front of others. Slow down just before you spoke. Use a few words of dialogue and show what your hands or face did.',
      goal: '把开口前的一刻写慢，用对话、动作和长短句让读者感受到你的心情。',
    },
    explanation: {
      title: '探险队里的我',
      prompt: 'An imaginary team is exploring an island. Choose a role for yourself. Explain its duties and use examples from your own life to show how your skills would help the team.',
      goal: '分段介绍一个队员的职责，用自己的经历说明你能怎样胜任这个角色。',
    },
    persuasion: {
      title: '午间电台等你来',
      prompt: 'Your class can make a short radio show at lunchtime. Persuade classmates to join the crew. Use examples to show what they could enjoy and tell a shy newcomer how to take the first step.',
      goal: '从同学的兴趣出发，用例子说明参加的乐趣，给第一次参加的人一个具体邀请。',
    },
    response: {
      title: '两张入场券',
      prompt: 'Read “Front Row.”\n\nIra had waited all week for a front-row seat at the puppet show. At the door she saw a little boy standing on tiptoe behind a row of tall coats. Ira looked at her ticket. She looked at the boy. “Can you read this number for me?” she asked him. “One,” he said. “Mine says twenty.” When the lights came on, the boy was in the front row. From seat twenty, Ira could see the puppets and a small pair of hands clapping over a head.\n\nWrite a review for your class. What does Ira’s choice tell you about her? Point to an action that supports your view. Explain how it affected your opinion of the story.',
      goal: '从一个选择和一个动作读出人物的性格，说说这怎样影响了你对故事的评价。',
    },
    creative: {
      title: '只剩一页的相册',
      prompt: 'A child is making a team scrapbook. There is room for just one more photo, and two teammates have each brought a picture. Write a realistic story. Make the decision harder before the child acts.',
      goal: '写一个生活中可能发生的故事，让问题逐步变难，用最后的选择表现人物性格。',
    },
    research: {
      title: '集市上的新路标',
      prompt: 'Use these records from the fictional Bay Market.\n\n“Market Minutes,” page 2. In May, twelve visitors asked for directions to the fruit stalls in one morning. In June, stall owners put up signs with pictures and arrows.\n\n“Visitor Log,” page 4. On the first Saturday in July, two visitors asked for directions to the fruit stalls. Three asked where to return baskets.\n\nReport on the problem, the change, and what visitors asked about afterward. Use your own words. Give the title and page for each source.',
      goal: '按问题、改进和后来的观察分组写，给重要事实标上资料名和页码。',
    },
  },
  5: {
    description: {
      title: '上场前的队长',
      prompt: 'Picture a team captain just before a match. Write a portrait for a sports magazine. Connect a detail of the captain’s appearance, a sound in their voice, and one small action so the reader can sense their character.',
      goal: '把外貌、声音和赛前的小动作连在一起，让读者从细节中读出性格。',
    },
    narrative: {
      title: '赶上最后一刻',
      prompt: 'Tell a true story about a time you finished something just in time. Trace the events in order, then slow down the moment you knew you would make it. Include a sound, a physical feeling, and a few spoken words.',
      goal: '按顺序写一次赶在最后一刻完成的经历，用声音、感受和对话放大关键一刻。',
    },
    explanation: {
      title: '一张点菜单的旅程',
      prompt: 'Imagine a busy café. Follow one order from the moment a customer chooses a snack until the right plate reaches the right table. Explain how each step gives the next person the information they need.',
      goal: '分步解释点餐流程，写清每个环节怎样让下一个人接着做。',
    },
    persuasion: {
      title: '出发前别忘了水壶',
      prompt: 'A walking club needs an easy way for everyone to remember their water bottles on trips. Propose a plan to the club. Give two different reasons it would work and support each with an example.',
      goal: '为徒步社团提出一个提醒大家带水壶的办法，分段说明两个不同的理由，每个理由配一个例子。',
    },
    response: {
      title: '地图上的第七条街',
      prompt: 'Read “Mapmaker.”\n\nEach summer, An drew a new map of the six streets on the island. This year a letter arrived for Number 4, Seventh Street. The baker said no such street existed. The oldest sailor said, “Wait till the tide goes out.” At dusk An watched a row of flat stones rise out of the water. A dog trotted across them with a newspaper in its mouth. An turned the map over, drew a second coastline, and wrote the hour beside it.\n\nReview the story for a reading club. Introduce the mystery, explore an idea through one early clue, and suggest who might enjoy the story. Save the ending for readers.',
      goal: '用开头的线索引出自己的解读，说明适合哪类读者，同时保留谜底。',
    },
    creative: {
      title: '没有电灯的村庄',
      prompt: 'Set a story in a coastal village long before electric lights. Families use oil lamps, handbells, and painted flags. A child must help a group of dancers find an outdoor stage as night falls. Make one detail of village life matter at the turning point.',
      goal: '用过去的生活用品和环境写出时代感，让一件当时有的东西在关键时刻派上用场。',
    },
    research: {
      title: '街角的第一间夜校',
      prompt: 'Investigate a teacher in a fictional town using these two records.\n\n“Mill Lane Diary,” May 1910. Teacher Nell Ames borrowed a bakery room after closing. Six apprentices came twice a week to practice reading signs and writing orders.\n\n“Apprentices Remember,” 1920. Two former students said they later kept the order books at work. One recalled teaching a younger worker to read a price list.\n\nWhat did Nell do, and what changes did her students report? Connect the accounts in your own words, credit each source, and list both titles at the end.',
      goal: '把人物的行动和后来学生讲述的变化连起来，区分具体经历和推测，并标明两份资料。',
    },
  },
  6: {
    description: {
      title: '陀螺倒下之前',
      prompt: 'Watch a spinning top or imagine one on a smooth table. Describe its last few seconds of motion for a reader who cannot see it. Zoom in on shifts in speed, sound, and balance. Let the rhythm of your sentences follow the movement.',
      goal: '把几秒钟的变化拆开，用准确的动词和句子的节奏写出陀螺怎样停下来。',
    },
    narrative: {
      title: '听完那句话以后',
      prompt: 'Tell a true story about a time a conversation changed your view of an activity you had been avoiding. Recreate the exchange and the action you took next. Bring back a detail from the opening to show what changed.',
      goal: '用一段对话和随后的行动呈现想法的转折，在结尾呼应开头的细节。',
    },
    explanation: {
      title: '整理声音档案',
      prompt: 'A podcast team has recordings of footsteps, rain, a door closing, a crowd, a bell, and a whisper. Choose one principle for sorting the clips. Explain each category in its own paragraph with examples. Show where a new clip of a train would fit.',
      goal: '用同一条标准给声音分类，分段举例，再用一条新录音说明怎样判断归属。',
    },
    persuasion: {
      title: '博物馆的安静时段',
      prompt: 'A fictional museum surveyed 20 families on Saturday. Eight wanted a quieter visit. Six said the live music was their favorite part. A musician worries about losing an audience. Write to the director proposing a short quiet period. Use the survey accurately, respond to the musician, and suggest a practical trial.',
      goal: '准确说明调查范围，用证据支持倡议，回应演奏者的顾虑，提出可试行的第一步。',
    },
    response: {
      title: '两次留白',
      prompt: 'Read “Room for a Line.”\n\nOn the first day of mural club, Jo painted the whole sky blue before anyone else arrived. “That saves time,” she told the others. Ravi closed his box of sunset colors.\n\nA month later, Jo found a note beside the unfinished river. “We saved the water for you.” She dipped her widest brush into blue paint. Then she looked at the box of colors on the windowsill. When Ravi arrived, the river was still white. Two brushes lay beside it.\n\nWrite a review that offers your own interpretation of the blank river. Connect a detail from each scene and explain how the two details support your reading.',
      goal: '提出自己对留白的解读，分别从前后场景找出细节，解释两处证据怎样共同支持你的看法。',
    },
    creative: {
      title: '明天的声音',
      prompt: 'In a future city, you collect sounds that are about to disappear. On your last day of training, two calls arrive at once and your recorder has room for one sound. Write a first-person story. Let the pressure build through sensory details and show how your choice changes what you value.',
      goal: '用感官细节创造未来场景，让难题逐步升级，用一次选择表现“我”的变化。',
    },
    research: {
      title: '雾中的渡船',
      prompt: 'Use both records from fictional North Bay to investigate one week of fog.\n\n“Ferry Log,” page 7. On Monday, Tuesday, and Thursday, thick fog delayed the first ferry by 40 minutes. The other four mornings were clear and the ferry left on time.\n\n“Market Notes,” page 3. Fish sellers using the first ferry opened their stalls late on Monday and Thursday. On Tuesday, two sellers had sent their supplies across the night before and opened on time.\n\nHow did the fog affect the market that week? Connect the sources, account for Tuesday, and separate documented events from your own conclusions. Cite both records and list them at the end.',
      goal: '围绕一周内雾对集市的影响综合两份资料，解释例外，区分事实和推论并注明出处。',
    },
  },
}
