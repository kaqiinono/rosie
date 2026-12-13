import type { Grade, Genre } from '../types'

// Original cold prompts. All stories, people, source records and data here are fictional.
export const challengeTopics: Record<Grade, Record<Genre, { title: string; prompt: string }>> = {
  1: {
    description: {
      title: '往上飘的泡泡',
      prompt: 'Picture a big soap bubble in the sun. Describe it as it floats up.',
    },
    narrative: {
      title: '我听见了',
      prompt: 'Tell about a time you heard a sound and went to see what it was.',
    },
    explanation: {
      title: '两个人的餐桌',
      prompt: 'Tell a friend how to set the table for two people.',
    },
    persuasion: {
      title: '新门的颜色',
      prompt: 'Your class can paint the door a new color. Tell your class which color to pick and why.',
    },
    response: {
      title: '小小乐队',
      prompt: 'Read “The Band.”\n\nBo had a drum. May had a bell. Kit had no drum and no bell. Kit clapped. Now the band had three players!\n\nWhat do you think of Kit’s idea? Tell why.',
    },
    creative: {
      title: '跑掉的红色',
      prompt: 'Red slips out of a rainbow. Make up a story about what happens to Red.',
    },
    research: {
      title: '小猫的一天',
      prompt: 'Read this pet log.\n\nMoss the Cat\nMorning — naps in a box\nNoon — eats fish\nNight — plays with a ball\n\nWrite a short report about Moss’s day.',
    },
  },
  2: {
    description: {
      title: '送信机器人',
      prompt: 'Imagine a robot that brings letters to your door. Describe it in a paragraph so a friend could recognize it coming down the street.',
    },
    narrative: {
      title: '我送出了一份礼物',
      prompt: 'Tell the true story of a time you gave someone a gift. Make the moment they got it come alive.',
    },
    explanation: {
      title: '开一家玩具店',
      prompt: 'Teach a younger child how to turn a few toys and some paper into a pretend shop that is ready for customers.',
    },
    persuasion: {
      title: '给动物园的一封信',
      prompt: 'A zoo has room for one new animal on its welcome sign. Write a letter to the zoo asking it to choose your animal. Give reasons for your choice.',
    },
    response: {
      title: '看台上的纸条',
      prompt: 'Read “Go, Tia!”\n\nTia ran past the seats. Her dad held up a sign that said GO, TIA! At the end of the race, Tia took the sign. Three children were still running. Tia crossed out her name and wrote ALL OF YOU!\n\nWrite about the part you liked best. What did it make you think or feel?',
    },
    creative: {
      title: '镜子慢了一步',
      prompt: 'A child waves at a mirror. The child in the mirror waves back a minute late. Write a short play for these two children.',
    },
    research: {
      title: '修车摊的一天',
      prompt: 'Read two notes about a bike shop.\n\nShop sign\nOpen on Fridays. We fix flat tires and broken bells.\n\nFriday’s work log\nFive flat tires. One broken bell. Two bikes still waiting at closing time.\n\nWrite a report about what the shop offers and what happened this Friday. Name the source for each part.',
    },
  },
  3: {
    description: {
      title: '放大一张邮票',
      prompt: 'Imagine a stamp that shows a whole town in a space as small as your thumb. Describe the stamp for someone who cannot see it.',
    },
    narrative: {
      title: '久别重逢',
      prompt: 'Tell about a time you met someone again after being apart. Show what made the meeting memorable.',
    },
    explanation: {
      title: '为什么要排练',
      prompt: 'A class is getting ready to put on a show. Explain to the performers why rehearsing together matters. Give examples of what can change during a rehearsal.',
    },
    persuasion: {
      title: '下一款拼图',
      prompt: 'A toy maker wants children to choose the picture for a new puzzle. Write a letter persuading the maker to use your idea. Explain why children would enjoy solving it.',
    },
    response: {
      title: '那扇蓝门',
      prompt: 'Read “The Blue Door.”\n\nEvery morning, Ari drew a blue door on the sidewalk. Every night, the street sweeper washed it away. On Friday, Ari left a piece of chalk by the door and went to bed. In the morning the door was gone. A blue staircase ran all the way down the block. At the top was a note. “Your turn.”\n\nWrite a review for your class. What makes this story worth reading, or what would you change? Use a detail from the story to explain your view.',
    },
    creative: {
      title: '海底的电梯',
      prompt: 'You press the ground-floor button in an elevator. The doors open at the bottom of the sea. Tell the story of your trip in the first person.',
    },
    research: {
      title: '谁来照看菜园',
      prompt: 'Read the records from a school garden.\n\nClub calendar\nThe garden club meets on Tuesday and Thursday. It plants seeds and pulls weeds. Families care for the garden on weekends.\n\nCaretaker’s diary\nI water the garden before school on Monday, Wednesday and Friday. Last Saturday, two families picked beans for the school kitchen.\n\nHow is the work shared over the week? Write a report in your own words and give credit to both sources.',
    },
  },
  4: {
    description: {
      title: '山洞里的音乐厅',
      prompt: 'Imagine a concert hall inside a cave. Describe the trip from the entrance to a seat near the stage as the musicians begin to play.',
    },
    narrative: {
      title: '我弄错了',
      prompt: 'Tell a true story about a time you misunderstood something. Show how you discovered the mistake and what happened once you knew the truth.',
    },
    explanation: {
      title: '给新队员的说明',
      prompt: 'A team is entering a sandcastle contest. Explain how the team could divide the work so that everyone contributes to one finished castle. Write for members who have never worked together.',
    },
    persuasion: {
      title: '把旧物变成乐器',
      prompt: 'You want to form a band that plays instruments made from reused materials. Write an invitation that persuades classmates to join, including those who have never played music.',
    },
    response: {
      title: '第十颗纽扣',
      prompt: 'Read “Ten.”\n\nNell’s grandmother paid her one coin for every ten buttons she sorted. All morning Nell worked at the kitchen table. Nine red buttons lay in a row. In the sewing box she found one last red button, shaped like a strawberry. It was just the right size for the gap in her little brother’s coat. Nell looked at the jar of coins. Then she threaded a needle. That evening her grandmother counted the buttons twice. “Still nine?” Nell nodded. Her brother spun around in his coat.\n\nWhat does the last scene tell you about Nell? Write a response using details from the story. Explain how you feel about the ending.',
    },
    creative: {
      title: '提前打开的信封',
      prompt: 'The results of a class contest are supposed to be a surprise until Friday. On Wednesday, a student opens the wrong envelope. Write a realistic story about what the student decides to do.',
    },
    research: {
      title: '水杯怎样找回主人',
      prompt: 'Read two records from the fictional Cedar Sports Club.\n\n“Coach’s Notebook,” page 8\nAfter Monday practice, eight players took home the wrong cup. All the cups looked alike. On Tuesday the coach gave each player a different colored band to put around a cup.\n\n“Team News,” page 2\nTwo players still mixed up their cups on Wednesday. Their bands were both shades of green. On Thursday the players added different shapes to the bands. No mix-ups were reported on Friday.\n\nWrite a report explaining how the club’s solution changed during the week and what happened afterward. Cite both records by title and page.',
    },
  },
  5: {
    description: {
      title: '摊位前的手艺人',
      prompt: 'Imagine an artist at a crowded street market making a tiny figure from clay. Write a portrait that lets a reader sense the artist’s personality during the few minutes it takes to finish the figure.',
    },
    narrative: {
      title: '我没有放弃的东西',
      prompt: 'Tell the true story of a time you chose to keep something that someone else would have thrown away. Recreate the moment of your decision and show what the object meant to you.',
    },
    explanation: {
      title: '接力画册的规则',
      prompt: 'Four groups each start a picture book. Every Friday each group adds a page to the book it holds and passes the book to the next group in a circle. The project ends when each book returns to the group that started it. Explain how this project works to a visiting class. Account for the journey of one book and the number of Fridays needed.',
    },
    persuasion: {
      title: '海报上的两种语言',
      prompt: 'At a fictional arts festival, 18 of 60 visitors asked for help reading the signs. The organizers have money to print the same number of signs next year. Write to the organizers about whether to put two languages on each sign. Support your position and address a practical concern.',
    },
    response: {
      title: '最后一趟电车',
      prompt: 'Read “The Last Tram.”\n\nFor forty years, Grandma had punched tickets on the hill tram. On its final trip the town gave her a silver whistle. Nobody bought a ticket. Rides were free that day.\n\nHalfway up the hill, Grandma sat down. “First time I’ve seen the harbor from this seat,” she said. I looked out. The boats looked like paper hats in a sink.\n\nAt the top I tore a square from my notebook and handed it to her. Grandma took the old punch from her pocket. A tiny star fell into my palm.\n\nWrite a review for a school newspaper. Explore an idea the story raises and explain which readers might appreciate it. Leave the ending for them to discover.',
    },
    creative: {
      title: '铅字少了一枚',
      prompt: 'In a town long ago, printers arranged metal letters by hand, coated them with ink, and pressed paper against them. An apprentice must print a notice before the town meeting, but the shop has run out of one letter. Write a story that could happen in that time and place.',
    },
    research: {
      title: '缝纫室的创办人',
      prompt: 'Use these records from the fictional town of Elm Cross.\n\n“Town Gazette,” 1912\nLena Moss opened a sewing room with three machines. Workers could mend their clothes there after the factory closed. Moss taught four people to use the machines that winter.\n\n“Oral History Project,” 1932\nFormer worker Ada Lin recalled that she learned to sew from Moss in 1912. By 1915, Lin was teaching neighbors in her own home. She could remember the names of seven learners.\n\n“Room Ledger,” 1915\nThe sewing room had five machines. Twelve different workers signed in during March.\n\nWrite a short biography focused on Moss’s impact. Connect evidence from the records, distinguish memories from recorded counts, and list the sources you used.',
    },
  },
  6: {
    description: {
      title: '玻璃上的两滴雨',
      prompt: 'Two drops of rain travel down a window while the street beyond comes in and out of focus. Describe this brief scene for a literary magazine. Make the changing pace and scale of the scene felt in the writing.',
    },
    narrative: {
      title: '我承认了',
      prompt: 'Write a personal narrative about a time you admitted you did not know something. Bring the reader into the moment when you decided to speak and show how the experience influenced a later action.',
    },
    explanation: {
      title: '给展品分展厅',
      prompt: 'A small museum receives a compass, a violin, a railway ticket, a family photograph, a sailor’s diary, and a pocket watch. Write a guide explaining a system for grouping all six objects into exhibits. Defend the placement of an object that could fit in more than one exhibit.',
    },
    persuasion: {
      title: '露天影院的字幕',
      prompt: 'A neighborhood cinema can show four films outdoors. All four are available with or without captions at the same cost. Of 48 people who answered a survey, 19 preferred captions, 12 preferred no captions, and the rest had no preference. Some neighbors missed lines during last year’s windy evening. Others found the words distracting. Write a proposal for the cinema committee. Use the evidence fairly, address a competing view, and recommend a practical plan.',
    },
    response: {
      title: '有声的空白',
      prompt: 'Read “The Gap.”\n\nI kept a pair of scissors beside the tape recorder. Every time Grandpa paused in the story of his first week in town, I marked the tape. By supper I had cut the interview down to four crisp minutes. My teacher said the recording sounded professional.\n\nAt our family dinner, Grandpa listened with his eyes closed. “I used to know where the bakery was,” he said afterward. “It was in there somewhere.”\n\nI found the discarded strip marked BAKERY. For twelve seconds there was only the scrape of a chair, a bus going by, and a slow breath. Then, very softly, Grandpa named the woman who had given him his first job.\n\nAt the school exhibition, a visitor checked the headphones during the silence. I waited beside her until the voice came back.\n\nWrite a critical response to the story. Interpret the narrator’s final action and explain how details from at least two earlier moments shape your interpretation.',
    },
    creative: {
      title: '提前一天亮起的星星',
      prompt: 'In a future city, the night sky is a public screen. Each star marks a promise someone has kept. One evening a star lights up beside your name for a promise you have yet to keep. Write a story about the consequences. Make the rules of this world matter to the choice you face.',
    },
    research: {
      title: '沙丘移动之后',
      prompt: 'Investigate the fictional coastal town of Low Dune using the following records.\n\n“Shore Survey,” May 4, page 6\nAfter three days of strong wind, sand covered 80 meters of the east path to the beach. The west path was clear. Both paths had been clear on April 30.\n\n“Trail Office Log,” May 5–11, page 2\nThe east path was closed for the week. A temporary shuttle ran to the west entrance on Saturday and Sunday. Counters at the west entrance recorded 420 visits for the week, compared with 260 the week before. The east entrance had no counter.\n\n“Seafront Interviews,” May 12, page 4\nOf ten people interviewed at the west entrance, six said they usually took the east path. Two of those six said they had used the shuttle on Sunday.\n\nWrite a report on how the moving sand affected access to the beach. Evaluate whether the records show that total beach visits increased. Cite each source and explain the limits of the evidence.',
    },
  },
}
