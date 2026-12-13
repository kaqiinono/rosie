import type { CourseWeek } from './types'

// Write Source G4 (2012), Yearlong Timetable TE-33. Page numbers refer to the Student Edition.
// Kit Lake is a pen name for this original classroom story.
const lastBell = 'The Last Bell\nby Kit Lake\n\nOn Friday our school was moving to a new building. My job was to record one sound from the old school for our class to keep. Easy! I wanted the bell that sent us flying out to recess.\n\nOn Thursday I stood under the clock with my recorder. At ten, Mr. Green leaned out of his office and called, “Recess!”\n\n“The bell?” I asked.\n\n“Already packed,” he said.\n\nI tried the squeaky swing. A truck rumbled past just as I pressed the button. In the empty music room, all I could hear was the zip of my jacket.\n\n“Hello?” I whispered.\n\n“Hello,” the room whispered back.\n\nI ran for my class. We stood in a circle where the piano used to be. One by one, we called out our names. The room said every single one back to us, even the long ones.\n\nOn Monday, in our new classroom, I pressed PLAY. For a whole minute, the old school took attendance.'

const jobCards = 'Sound effects artist\nA sound effects artist makes sounds to fit the action in a film. The artist watches a scene, tries different objects, and records the best sounds. To match a giant’s footsteps, the artist might stomp in heavy boots. Timing means making each thump land just as a foot hits the ground.\n\nCostume designer\nA costume designer plans what actors wear. The designer reads the script, sketches outfits, and works with a team to choose fabrics. A swatch is a small sample of fabric. For a dancer playing a bird, the team might wave several swatches to see which one moves like a wing.'

export const year4b: CourseWeek[] = [
  {
    title: '把笑点留到后面', pages: '71–74', genre: 'narrative', project: '一段真实的趣事',
    model: 'One morning I got up early to surprise Dad with breakfast. I lined up two bowls and poured cereal into each one. Then I opened the fridge, took out a carton, and filled both bowls. Dad came in just as I took a bite. “Well?” he asked. I handed him a spoon. “How do you feel about orange juice on your cornflakes?”',
    notice: 'a carton 只透露是个纸盒。读到最后一句，读者才发现孩子拿错了饮料。再读一遍，看看前面哪些动作给结尾埋了线索。',
    days: [
      ['按地点找趣事', '分别想想在家、在学校和出门时闹过的小笑话。挑一件亲身经历、现在想起来自己也会笑的事。', 'List two funny memories with their places. Star the one you want to tell your classmates.', 'note'],
      ['倒着找线索', '先记下最好笑的瞬间，再往前想。旁人要知道你原本打算做什么、哪里出了岔子，才能听懂笑点。', 'Note the funniest moment. Work backward to find your plan and two actions that led to the surprise.', 'note'],
      ['像给朋友讲那样写', '回到事情的开头，用第一句带出当时的打算。按实际顺序写动作，把意外和你的反应留到段尾。', 'Write one paragraph about your plan, what happened next and how you reacted. Save the surprise for the end.', 'write'],
      ['让手脚来表演', '只说 I felt silly 很难逗笑人。回想那一秒你的手脚在干什么，用 grabbed、froze 或 slipped 这样准确的动词写出来。', 'Show one reaction with a precise action verb. Move any detail that gives away the surprise too soon.', 'revise'],
      ['给听众留一拍', '大声读这段话，在笑点前停一下。事情已经发生，叙述里要留意 take 变成 took 这样的变化。人物说的话可以保留当时的时态。', 'Check the past-tense verbs in your narration, capitals and end marks. Read the paragraph with a pause before the funny part.', 'edit'],
    ],
  },
  {
    title: '从一串回忆选出一个瞬间', pages: '75–84', genre: 'narrative', project: '我一直记得的那一天',
    model: 'I remember the first time I floated on my back. It was a Saturday at the pool. My swim teacher, Luz, held me up while I counted the blue tiles on the ceiling. I could feel the tip of her finger under my back. Or so I thought. “How many hands do you see?” she asked.',
    notice: '一个指尖交代了“我”以为有人在托着自己。老师的问题让人想知道接下来发生了什么。试着找出这段里能看见和能感觉到的细节。',
    days: [
      ['我还记得……', '用 I remember 起头连续记三件真事。可以是第一次做成某件事，也可以是一次重逢、告别或扑空。挑出画面最清楚的一件。', 'Finish “I remember …” three ways. Choose the experience you can still picture best.', 'note'],
      ['用五个问题检查回忆', '想象同学问 who、what、when、where、why。最后一问可以想想当时为什么要那样做。只记确实记得的事。', 'Note who was there, what happened, when, where and why. Name the moment that matters most.', 'note'],
      ['给时间线打个结', '按先后列出四个动作，在最难忘的那个旁边加星号。用 just then 标出紧接着的变化，用 later 跳过一段时间。', 'Make a four-event timeline. Star the key event and add a time phrase where the pace changes.', 'note'],
      ['回到那一秒', '回到星号旁的动作。先找一个眼睛看到的东西，再找一个声音、气味或身体的感觉。把它们和当时的心情放在一起。', 'Collect two details from different senses at the key moment. Add a word for how you felt.', 'note'],
      ['哪句话推动了事情', '选一句让你接着做出动作的话，记下谁说的。原话记不清就用 She asked me to … 转述，也可以记当时的心里话。', 'Note a line you remember or report its meaning. Say who spoke or thought it and what happened because of it.', 'note'],
    ],
  },
  {
    title: '让读者陪我走过那一刻', pages: '85–106、39–42', genre: 'narrative', project: '我一直记得的那一天',
    model: 'I learned to float by counting tiles. On Saturday my swim teacher, Luz, asked me to lie back in the pool and count the blue squares on the ceiling.\n\nBy the time I got to twelve, I could feel just one finger under my back. Water tickled my ears.\n\n“How many hands do you see?” Luz asked.\n\nI looked up. Two hands waved at me. Two! I was holding myself up.\n\nNow I can float all the way through a song. I still start by finding that twelfth blue square.',
    notice: '从数天花板上的方砖到数老师的手，问题变了，“我”才发现自己会漂了。结尾又出现第十二块方砖，把今天的本领和那天连在了一起。',
    days: [
      ['试一个出人意料的开头', '翻看上周的五问笔记。用一个让同学好奇的动作或发现开头，再交代谁和你在一起、当时在哪里。', 'Use your notes to write an opening paragraph. Catch our attention, then place us in the scene with you.', 'write'],
      ['走到星号前后', '沿着时间线往下写。重点时刻把动作拆开，在两个动作间插入感官细节和一句话或一个念头。换人说话时另起一段。', 'Continue in time order. Slow down at the starred moment with an action, a sensory detail and words spoken or thought.', 'write'],
      ['落在一个变化上', '告诉读者事情怎样收场。再想想如今有什么不同，或现在看到什么还会想起那天。可以让开头的一个物件再次出现。', 'Finish the action. Add a closing paragraph about what changed or what brings the memory back now.', 'write'],
      ['听众在哪里想追问', '请人听故事，或自己当第一次听的同学。找一处听不清的跳跃，补上遗漏的动作。把关键处的一串长句换成有长有短的句子。', 'Answer one listener’s question in the story. Vary the sentence lengths to give the key moment a beat of its own.', 'revise'],
      ['认清谁在说话', '两个人都能用 she 时，读者可能猜错，必要时换回名字。核对过去的动作和现在的感想。直接呼唤时留出逗号，如 “Look, Luz!”', 'Clarify pronouns. Check verb tenses, quotation marks and commas around names in dialogue. Give the story a title.', 'edit'],
    ],
  },
  {
    title: '读题、试写，再讲给人听', pages: '108–112、361–366、122–124', genre: 'narrative', project: '我主动迈出的一步',
    model: 'I almost let the new kid eat alone. At lunch I saw him balancing a tray and looking from table to table.\n\nI wanted to wave, but what if he was looking for someone else? I scooted over anyway. “There’s room here,” I said.\n\nHe sat down and pulled two spoons out of his pocket. “Want to help me finish this pudding?”\n\nI thought I was making room for him. He made room for me, too.',
    notice: 'scooted over 把犹豫后的决定写成一个小动作。最后两句都说到让出位置，第二次却是说新同学也接纳了“我”。',
    days: [
      ['先做一次小评审', '按内容、顺序、语气、用词、流畅和书写规范六项读这两句。I did something. It was good. 哪一项最需改进？试着用一个具体动作替换第一句。', 'Choose one trait to improve in “I did something. It was good.” Rewrite the first line and explain your choice.', 'note'],
      ['题目要我写几件事', '这次独立写一件起初有点犹豫、后来主动去做的事，还要说出收获。只列犹豫、行动、结果三个节点，给完稿后读题留一点时间。', 'Plan a true story about a time you hesitated but took the first step. Note the result and what you learned.', 'note'],
      ['一口气写完整', '按昨天的计划分段。开头说清哪里让你犹豫，中间放慢写出决定的那一瞬，结尾说明你从中发现了什么。先靠自己写完。', 'Write a short personal narrative for your class. Show your hesitation, the step you took and the lesson you learned.', 'write'],
      ['用三个词试讲', '挑三个词提醒自己先后顺序，试着抬起头讲一遍。听众在哪儿需要多一点背景？回到原稿，补一条能让人读懂决定的细节。', 'Retell the story aloud using three cue words. Strengthen one spot where a listener might miss why you acted.', 'revise'],
      ['对照题目收稿', '分别找到犹豫、行动和收获。读到每个句末都停下，看看长句有没有把两件事挤在一起。最后核对名字和引号。', 'Check that your story answers the whole prompt. Fix sentence breaks, names and any dialogue marks before saving it.', 'edit'],
    ],
  },
  {
    title: '读出主角藏在动作里的性格', pages: '245–250', genre: 'response', project: '给同学的小说书评',
    reading: '原创短篇小说 · The Last Bell',
    model: lastBell,
    notice: '故事用 I 讲述，Kit Lake 是这篇练习小说的作者笔名。读到 “Hello?” 时先停一停。你猜接下来会发生什么？读完再想，哪些发现来自主角的细心？',
    days: [
      ['为书评挑一篇小说', '可以用本周的完整短篇，也可以选一本熟悉的小说。记下标题、作者、大意和吸引你的一点。书评的读者还没读过它。', 'Choose the class story or a novel you know. Note the title, author, main idea and one thing that caught your interest.', 'note'],
      ['找出主角遇到的难处', '第一人称故事里的 I 不一定是作者。主角没有名字时可以称为 the narrator。想想谁要做什么，又是什么挡住了主角。', 'Identify the main character. Note what the character wants, where the story takes place and what gets in the way.', 'note'],
      ['画一张情节图', '把开头的任务、中间三件要紧事和结局分行记。每件事写出谁做了什么。标出打算留给读者自己发现的惊喜。', 'Map the opening, three important events in order and the ending. Mark the surprises you will keep out of your review.', 'note'],
      ['给形容词配证据', 'persistent 表示遇到挫折还愿意再试，observant 表示能留意到小细节。自己选两个贴切的形容词，各配上一个动作或一句话。', 'Choose two adjectives for the character. Match each one to something the character does or says in the story.', 'note'],
      ['说清我的判断', '比较昨天的两组证据，挑出最能说明主角性格又不泄露结尾的一组。想象自己遇到同样的麻烦，会怎样做？', 'Choose one trait and a clue you can share. Explain how you might act in the same situation and how that affects your opinion.', 'note'],
    ],
  },
  {
    title: '说出自己的看法，保留故事的惊喜', pages: '251–260', genre: 'response', project: '给同学的小说书评',
    reading: '重读 The Last Bell · 附一段书评示例',
    model: lastBell + '\n\nSample review paragraph\nI admire the narrator’s patience. After a truck spoils one recording, the narrator tries a room that looks completely empty. I would have gone home with a recording of the truck!',
    notice: '最后的示例先说自己的判断，再拿故事中的两次尝试作证。换成“我”会怎么做，让同学听到了评论者自己的声音。',
    days: [
      ['先让同学好奇', '想想读故事时最先冒出来的疑问。用它或一个意外的发现开篇，在首段写出作品名、作者以及主角要解决的问题。', 'Open your review with a question or an intriguing detail. Include the title, author and the character’s problem in the first paragraph.', 'write'],
      ['让情节停在合适的地方', '另起一段，从情节图中挑三件事，按顺序简述。用一般现在时讲书中的事，如 The narrator tries …。到谜底揭晓前就停。', 'Add a plot paragraph with three events in order. Use present-tense verbs and keep the ending secret.', 'write'],
      ['从讲故事转到评人物', '下一段先说你对主角的判断。写一个能支持它的细节，再说明这个细节为什么让你这样想。末段说你是否推荐这篇作品和理由。', 'Write a character paragraph with a trait, evidence and your explanation. Finish with a separate paragraph giving your recommendation and reason.', 'write'],
      ['读者听见我的声音了吗', '把概括情节的句子和表达看法的句子分开找。若连着好几句只在叙述，合并两句，把篇幅让给自己的发现或与主角的比较。', 'Combine two related plot details. Strengthen a personal response and remove any hint that gives away the ending.', 'revise'],
      ['标题也要校对', '给书评起个标题。英文短篇名用引号，如 “The Last Bell”，书名手写时可加下划线。对照原作核对大小写、作者名、引文和现在时动词。', 'Title your review. Check the work’s title, the author’s name, any quotations and present-tense verbs. Read it once as a classmate.', 'edit'],
    ],
  },
  {
    title: '说明我为什么喜欢这件事', pages: '127–130、131–134', genre: 'explanation', project: '我的拿手活动',
    model: 'I love making sound effects because I can turn a room into a whole world. I tap a pencil on a cup, and a tiny knight knocks at a castle gate. I shake a sheet of paper, and a storm blows in. Best of all, when I slowly crunch a bag of chips, a dragon wakes up in its cave. All that adventure fits in my desk drawer!',
    notice: '第一句说能把一个房间变成整个世界。随后出现骑士、风暴和巨龙，每一个幻想都有一个在家能做的动作来解释。',
    days: [
      ['从四种情景找活动', '把室内、室外、独自一人、和朋友在一起当作四个提示。选一项最想介绍的活动，问问自己到底喜欢它的哪一点。', 'List an activity for each setting. Pick one and finish “I enjoy it because …” in three different ways.', 'note'],
      ['一句话定方向', '把活动和喜欢它的理由写进主题句。Because I can invent things. 单独放着还没说完，要和前半句连起来。接着写第一个例子，明天还会用到。', 'Write a complete topic sentence naming your activity and why you like it. Follow it with one example.', 'write'],
      ['让例子排出轻重', '问问第一个例子怎样解释“我喜欢”，把离题的地方换掉。再补两个例子，把最精彩的放在最后，用一句话把它们和开头的理由连起来。', 'Sharpen your first example and add two more. Put the strongest last, then close the paragraph with a thought about your activity.', 'revise'],
      ['因为……然后呢', '朗读每句，尤其留意 because 后面有没有只写了半句话。再看看 to、too、two，表示“也”用 too，表示数量“二”用 two。', 'Repair any sentence fragments. Check capitals, end marks and the spelling of to, too and two wherever you use them.', 'edit'],
      ['把爱好连到职业', '试想有人在工作中也用到你享受的本领。喜欢模仿声音的人也许会为电影做音效。另记一张纸条，区分你已知道的事和还想问的问题。', 'On a separate note, connect your hobby to a possible job. List a skill they share and a question about the work.', 'note'],
    ],
  },
  {
    title: '用两个主体段介绍理想职业', pages: '135–158、39–42', genre: 'explanation', project: '长大后我想试试的工作',
    reading: '原创职业资料卡 · 电影里的声音和服装',
    model: jobCards,
    notice: '两张卡各介绍一种职业、三项工作和一个专门用语。读到 timing，回看巨人的脚步。读到 swatch，再看下一句里像翅膀一样飘动的布料。',
    days: [
      ['先弄清这份工作', '选一张卡，或选自己有可靠资料的职业。用自己的话记下三项职责，再把一个行内词讲给没接触过这项工作的同学听。', 'Pick a job from the cards or one you can document. Note three duties and explain one special term in everyday words.', 'note'],
      ['把资料和自己分开想', '先试写一句总领全文的话，点明职业和吸引你的原因。再给中间两段各拟一句主题句，一句管工作职责，一句管自己的特点。为后者找件真事。', 'Plan a focus sentence and two topic sentences about the work and your strengths. Note a real experience that shows one strength.', 'note'],
      ['从观众看得见的东西写起', '开头可以先问一个关于作品或工具的问题，再用中心句点出职业和兴趣。另起一段解释职责，举一个例子讲明专门用语。', 'Write an opening paragraph ending with your focus. Add a paragraph that explains the duties and uses an example to teach one job term.', 'write'],
      ['用一次经历说明自己', '接着写第二个中间段。选一个工作需要的特点，把亲身经历和一项具体职责连起来。结尾另起一段，想象自己将来做出的一件作品或完成的一件事。', 'Continue with a paragraph showing why the job suits you. Connect a true example to a duty. End with a short paragraph about a future goal.', 'write'],
      ['回应一位好奇的同学', '请同学说出最懂的一处，再问一个问题。也可以自己扮演同学追问“这一步为什么重要”。把答案放在相关的主题句旁，移走答非所问的内容。', 'Ask for feedback or read as a classmate. Answer a likely question in the right paragraph and cut a detail that wanders off topic.', 'revise'],
    ],
  },
  {
    title: '把工作细节讲给外行听', pages: '147–168、361–366、178–180', genre: 'explanation', project: '长大后我想试试的工作',
    model: 'Who decides what a bird should wear in a play? I want to be a costume designer because I like making a character come alive with cloth.\n\nA designer reads the script, draws outfits, and helps choose the fabric. A swatch is a little piece of cloth. If a bird needs to fly across the stage, the designer might test how different swatches float.\n\nI like trying things out, too. Last spring I made a cape for my little brother. The first one dragged, but the next one sailed behind him when he ran.\n\nSomeday I hope to sit in a theater and watch a whole flock take off.',
    notice: '第二段用 if 解释哪种情形下需要试布料。第三段用 but 把两次试做斗篷的结果连在一起，说明作者愿意动手改进。',
    days: [
      ['让名词再具体一点', '读两个中间段，检查最有力的解释是否放在显眼的开头或结尾。把 things、stuff 一类泛指词换成确切的工具、材料或动作名称。', 'Put your strongest explanation first or last in its paragraph. Replace a vague word with a specific noun and add a useful detail.', 'revise'],
      ['听出句子之间的关系', '有转折的两个完整句可用逗号和 but 连接。要说某个动作在什么条件下发生，试用 If …, …。读给自己听，保留最能讲清关系的写法。', 'Join two related ideas with and or but. Try a sentence with if or when to explain how part of the job works.', 'revise'],
      ['分清日常工作和过去经历', '介绍职业时留意 A designer draws 和 Designers draw 的区别。讲自己的旧事时留意 make 变为 made 一类动词。核对职业用语拼写，再给全文取名。', 'Check subject–verb agreement in the job description and past-tense forms in your example. Proofread key terms and add a title.', 'edit'],
      ['讲完后给自己一条评语', '用职业名、一项职责、一件亲身经历作提示，试着不看全文介绍这份职业。再回看原稿，从内容或顺序中选一项，用文中的例子说明效果。', 'Give a short talk from three cues. On a note, quote one effective line, explain why it works and name one goal for your next explanation.', 'reflect'],
      ['换个题目独立说明', '另用纸条练习新题。选一件常用物品，先说明为什么舍不得换掉它，再分两点举例。读回题目，确认写出了自己的理由。', 'On a separate note, explain why you would keep one everyday object even if you could get a new one. Give two reasons with examples and a closing thought.', 'note'],
    ],
  },
]
