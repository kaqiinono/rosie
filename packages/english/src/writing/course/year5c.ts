import type { CourseWeek } from './types'

// Write Source G5 (2012), TE-34，第 19–27 周。页码为学生版印刷页。
// 年表的活动宣传、现实题材故事、传记书评，分别结合学生版的健康观点文
// (187)、历史小说 (287) 和小说书评方法 (245)。阅读材料均为课程原创。
// 作家资料见 249、251–253 页。小传据 322、326–327 页改写，署课程名。
const booneProfile =
  'A Trail with Many Footsteps\nBy Rosie Writing\n\n' +
  'Long before Daniel Boone led a group across the mountains, he was a boy who liked to explore. Born in Pennsylvania in 1734, he moved south with his family to North Carolina as a teenager. Later, a hunter told him about the country to the west called Kentucky.\n\n' +
  'Boone made several trips there. In 1775, he took on a different job. This time, other people were counting on him to lead the way. His party went through the Cumberland Gap, a low place in the Appalachian Mountains. The trail they marked became known as the Wilderness Road.\n\n' +
  'For settlers coming from the east, the road offered a way into Kentucky. The land was already familiar to Native people who hunted there. Many more settlers followed the trail in the years ahead.\n\n' +
  'Boone himself kept moving west. He died in the Missouri region in 1820. By then, people who had never met him had traveled the road he helped mark.'

export const year5c: CourseWeek[] = [
  {
    title: '从人物报道里读出一个问题', pages: '274–279、249、251–253', genre: 'response', project: '给作家的一封读者信',
    reading: '读人物短文，分清作家和她笔下的女孩',
    model: 'Two Newcomers in One Year\n\nIn 1947, Bette Bao Lord moved from China to the United States with her family. Years later, the writer gave a girl in a novel a trip much like her own. The book is called In the Year of the Boar and Jackie Robinson.\n\nShirley, the girl in the book, arrives in Brooklyn in 1947. At first, even talking to her classmates is hard. As she learns English, she also learns to play baseball. She makes a friend and follows the games of Jackie Robinson, a player for the Brooklyn Dodgers.\n\nThe year and the move link the writer to her character. To learn which adventures came from Lord’s own childhood, we would have to ask her.',
    notice: '第一段写作家搬家，第二段写小说人物学英语、打棒球。读者知道两人有相似经历，还不知道哪些故事真的发生在作家身上。',
    days: [
      ['给事实贴上名字', '找出第一段的作家和第二段的小说人物。读到 she 或 her 时，回头找它指的是谁。把短文能证实的事分成 Lord、Shirley 和 Both 三行。', 'List one fact about Lord, one about Shirley and one they share.', 'note'],
      ['向作者说说新发现', '在文稿里模拟一封信。以 Dear Ms. Lord, 开头，另起一段用 you 称呼作家，告诉她你刚了解到的事。', 'Greet Ms. Lord. In your own words, tell her what you learned about her life and her novel.', 'write'],
      ['从细节追问', '挑一个令你好奇的情节。先说它为何吸引你，再问作者一个文中找不到答案的问题，如小说中的朋友是怎样构思出来的。', 'Start a new paragraph with a detail about Shirley. Explain your interest and ask the author a question.', 'write'],
      ['读者的最后一句话', '读一遍问题。把你猜的事留在问句里。结尾另起一段，说说听到答案后你会怎样重新看待这个故事。', 'Turn any guess about Lord into a question. End with a thought about what her answer might change for you.', 'revise'],
      ['信纸上的小标点', '直接提问用问号。若用 I wonder how… 陈述自己的疑惑，末尾用句号。核对书名大写，在结束语后加逗号，下一行签昵称。', 'Check the title, greeting and question marks. Add a closing and sign with a nickname.', 'edit'],
    ],
  },
  {
    title: '用一段话推荐一个习惯', pages: '183–186', genre: 'persuasion', project: '同学们，试试这一招',
    model: 'We should pack our water bottles when we pack our schoolbags. For one thing, the bag is hard to miss. Yesterday I left my bottle by the sink and walked right past it. A bottle in the side pocket is also easy to reach. I can grab mine on the way to the playground. Tonight, give your bottle a ride in your bag!',
    notice: '忘在水池边的经历说明为何要提前装包，出门时顺手一拿说明侧袋方便。结尾用 give your bottle a ride 邀同学今晚就试试。',
    days: [
      ['从普通的一天选题', '沿着起床、到校、放学、睡前写一串小习惯。想一想，哪件事自己做过，还能举例说明它为什么有用？', 'Jot down three healthy habits from your day. Choose one you could recommend to classmates.', 'note'],
      ['两条理由能分开吗', '“容易做”和“做起来不难”说的是同一件事。试着分别从方便、快乐、能和别人一起做等角度找理由。', 'Give two different reasons for your choice. Match each reason to a small example.', 'note'],
      ['让意见站在段首', '用 We should 加一个明确的动作写出主张。接着回答第一个 why，用亲身经历说明理由。', 'Start your paragraph with a should statement. Support it with your first reason and a real example.', 'write'],
      ['从第二个理由走到行动', '用 also 引出另一个好处，让它也带上例子。最后请同学在一个明确的时刻做出第一步。整篇保留一段。', 'Add a second reason and example. Close the paragraph with an action your reader can try today.', 'write'],
      ['听听像不像朋友的邀请', '把 everyone always 这样的夸张保证改成能做到的事。检查每句开头、句末和拼写，用语气表达热情，少用感叹号。', 'Read as a classmate. Soften any overstatement and check capitals, spelling and end marks.', 'edit'],
    ],
  },
  {
    title: '为一场班级活动备好理由', pages: '187–196', genre: 'persuasion', project: '让好习惯变成班级活动',
    model: 'Our class should try a Friday Rhythm Break after lunch.\n\nFirst, we already have all the equipment we need. Hands, knees, feet.\n\nNext, everyone can help invent the beat. One leader per round.\n\nBest of all, a child who feels shy can join in quietly. A finger tap at a desk counts too.',
    notice: '每组先用完整句写理由，再用短语或例子记细节。作者最在乎害羞的同学也能参加，所以把这条排在最后。',
    days: [
      ['把习惯变成一次活动', '想想怎样让同学在一天中多动一动。比如办一次模仿动物动作的课间活动。给计划起名，定好时间、地点和一种简单玩法。', 'Plan a short class event that gets people moving. Note its name, time, place and one activity.', 'note'],
      ['找出还在犹豫的人', '想象有人说“不想比赛”或“我不会跳舞”。把想说服的同学和他们的顾虑写在一起，再想一个能让他们参加的小调整。', 'Describe one hesitant classmate’s concern. How could your event make room for that person?', 'note'],
      ['为主张找三个支点', '想想同学为什么愿意来、怎样容易参加、来过一次为什么还想再来。用不同的理由回答，每条旁边记一个看得见的细节。', 'List three reasons to hold your event. Give an example of what would happen for each one.', 'note'],
      ['最有力的一条放在哪儿', '设想听众只会记住最后一个理由。把最能打动他们的理由放到最后，将三条理由分别写成可以带领一段的完整句。', 'Order your three reasons, strongest last. Write one topic sentence for each and keep its example nearby.', 'note'],
      ['用一句话提出主张', '从提纲走进正文。用 Our class should… 点出活动、时间和要养成的习惯。明天的读者只读这一句也应该知道你在倡议什么。', 'Write the opinion sentence for your essay. Name the event, say when to try it and show how it gets the class moving.', 'write'],
    ],
  },
  {
    title: '让理由变成读者能想象的场景', pages: '197–214、39–42', genre: 'persuasion', project: '让好习惯变成班级活动',
    model: 'Can you make music without an instrument? Our class should try a Friday Rhythm Break to get moving after lunch.\n\nFirst, there is nothing to bring. We can clap twice, tap our knees and start again.\n\nWe can also take turns inventing rhythms. At the end of each round, a new leader could change just one sound.\n\nMost importantly, even a quiet classmate can take part. Imagine a row of desks with one finger tapping on each. That could be the start of our loudest song!\n\nOn Friday, meet by the classroom rug after lunch. Bring your hands and your best beat.',
    notice: '开头问能否徒手演奏，中间用拍手、换领队和轻敲桌面的画面一一回答。结尾的 hands 呼应第一句里的 instrument。',
    days: [
      ['在主张前留一个悬念', '在上周的观点句前插入读者熟悉的场景或一个问题。另起一段，接上第一条理由，用具体动作说明活动如何进行。', 'Put a hook before your opinion. Write the first body paragraph with a reason and an example in action.', 'write'],
      ['第二段要带来新消息', '只看第一个主体段的主题句。下一条理由增加了什么？另起一段，用 another 或 also 带出不同的好处，再写一位参加者会怎么做。', 'Develop your second reason in a new paragraph. Use a transition and show what one participant could do.', 'write'],
      ['替担心的同学想一步', '把最有力的理由留给第三个主体段。写下可能遇到的一个困难，解释活动中的哪项安排能帮忙。想象的场景用 could 或 imagine。', 'Add your strongest reason. Show how a feature of your event could solve a classmate’s problem.', 'write'],
      ['结尾让人知道去哪儿', '单独写一个短结尾。换个说法提醒大家活动的好处，交代集合时间、地点和第一步。读者能不能直接照着做？', 'Finish with a short invitation. Remind readers why to come and tell them when, where and how to start.', 'write'],
      ['听一位挑剔的听众', '请同学听一段，或自己扮演犹豫的听众，追问“怎么做到”。删掉答不上来的空话，用具体细节作答。连续用 and 串了太多动作时就拆句。', 'Find a claim that needs a better answer to “How?” Revise its example and untangle any rambling sentence.', 'revise'],
    ],
  },
  {
    title: '从校对到一分钟倡议', pages: '215–218、220–224、361–366、236–238', genre: 'persuasion', project: '让好习惯变成班级活动',
    model: 'Pass the Beat\n\nIf you can tap a finger, you can join our band. At Friday’s Rhythm Break, we’ll clap, tap and stomp together. Each leader gets one turn. Then the next beat is yours.\n\nAfter lunch on Friday, come to the classroom rug. What will your first sound be?',
    notice: '这是一段口头倡议。开头把听众带进活动，yours 把下一轮交给听众。Friday’s 中的撇号和 we’ll 中的撇号作用不同。',
    days: [
      ['停顿有自己的位置', '找到 For example 之类的句首过渡语，以及放在句首的 If 从句，检查后面的逗号。再读三项并列的动作，确认各项分得清。', 'Check commas after opening transitions and if-clauses. Check any list of three or more actions.', 'edit'],
      ['谁的回合，谁会来', 'our class’s plan 里的 ’s 表示所属，we’ll 缩去了字母，yours 自己就能表示“你的”。检查文中每个代词指谁，给定稿取个有节奏的标题。', 'Check apostrophes and pronouns. Fix a confusing reference and give the essay a memorable title.', 'edit'],
      ['把五段话装进提示卡', '用三个提示词串起开头、最能说服人的例子和邀请。试着只看提示词讲一分钟，加入一个听众能跟做的动作。提示留在纸条里。', 'Write three cue words and one action. Try a one-minute pitch using only those clues.', 'note'],
      ['临时换个提案', '学校打算每周留一个课间给同学自选活动。你支持吗？在纸条上独立写一个短回应，明确立场，给出两个理由，最后说说你的建议。', 'Should students choose their own activities for one break each week? Write a short argument with two reasons and a closing suggestion.', 'note'],
      ['为说服力找证据', '回到活动倡议。想想理由是否充分、顺序是否清楚、语气是否尊重听众。找一句最能打动听众的话，解释它好在哪里，再给下次写作定一个目标。', 'Quote one convincing line from your event essay. Explain its effect and set one goal for your next opinion piece.', 'reflect'],
    ],
  },
  {
    title: '把想象放进过去的一天', pages: '287–293、39–42、322、327', genre: 'creative', project: '山路上的故事与一幕剧',
    reading: '史实卡和虚构故事',
    model: 'History Card\nIn 1775, Daniel Boone led a group through the Cumberland Gap into Kentucky. The trail they marked came to be called the Wilderness Road. Other travelers followed it in the years that came next.\n\nFiction · A Bell for Two\nOne foggy morning in 1780, Ruth and her brother Will were walking behind a packhorse on the Wilderness Road. Every step made a little bell on the horse’s neck ring.\n\nThen the bell stopped. Will reached for Ruth’s hand. “Did we lose the horse?”\n\nA warm breath tickled Ruth’s ear. The horse was right beside her! The bell hung upside down, caught in a fold of the blanket. Ruth freed it and gave it a shake.\n\n“Now I can hear him,” said Will. “But how will I find you?”\n\nRuth took his hand again. Together they sang all the way up the hill.',
    notice: '资料卡说明山路的来历。姐弟、雾和马铃是虚构的。铃声突然消失造成麻烦，耳边的热气给出线索，最后的歌声回应了弟弟的担心。',
    days: [
      ['把史实和想象分栏', '读史实卡，把已知的年代和地点记在 Fact 下。在 Fiction 下设想后来路过这里的两个孩子，给他们一个想完成的小目标。', 'Separate fact from fiction. Record the time and place, then invent two young travelers and a goal for them.', 'note'],
      ['一件物品牵动四步情节', '给孩子一件当时可能有的东西，如布袋或绳子。用四个短语串起出发、麻烦、最紧张的选择和结果。解决办法要用得上这件东西。', 'Choose a period object. Plan four beats around it — a start, a problem, a crucial choice and an outcome.', 'note'],
      ['从脚下的山路写起', '选定 1775 年之后不久的一天。先让读者知道人物在何时何地赶路，再用一个动作引出物品。让一种声音或触感预告麻烦。', 'Open your story on the trail. Set the time and place, introduce the travelers and hint at trouble through a sound or touch.', 'write'],
      ['让选择改变事情', '把困难写到非做决定不可的时刻。让一个人开口，另一个人用行动回答。留一个安静的画面，交代这个选择带来的变化。', 'Build to a difficult choice. Add dialogue, show what the children do with the object and end with the result.', 'write'],
      ['沿着线索往回走', '请人听结尾或自己扮演读者，问“他们怎么想到的”。回到开头埋下缺少的线索，换掉不合时代的物品，再选一个贴合路况的动作词。', 'Trace the solution back to an earlier clue. Strengthen that clue, remove anything out of place in time and sharpen a verb.', 'revise'],
    ],
  },
  {
    title: '把关键一刻搬上舞台', pages: '293、295', genre: 'creative', project: '山路上的故事与一幕剧',
    model: 'The Silent Bell\nCharacters: Ruth and Will\nSetting: A foggy trail, 1780\n\n(A bell rings twice, then falls silent.)\nWill: Ruth? Where’s the horse?\nRuth: (turning her head) Something just breathed on me!\nWill: (pointing) Look! His bell is caught in the blanket.\n(Ruth pulls the bell free. It rings.)\nWill: Now I can hear him. How will I find you?\n(Ruth takes his hand. They sing as they walk off.)',
    notice: '铃声、呼吸声和牵手都能在台上演出来。故事中由叙述者解释的铃铛问题，在剧本里由 Will 指出来。',
    days: [
      ['先校好故事', '给上周的故事取个暗示关键物品的标题。叙事部分检查过去时，对话按人物当时的意思选时态。换人说话另起一段，核对引号和句末标点。', 'Title your story. Check past-tense narration, quotation marks and paragraph breaks between speakers.', 'edit'],
      ['选一个能演的瞬间', '保留上面的完整故事。在文末空行另起一幕剧，写剧名、Characters 和 Setting。选一个地点，让角色不必换景就能碰到难题。', 'Keep your story. Below it, start a play with a title, a cast list and one setting for the central problem.', 'write'],
      ['把叙述分给演员', '用角色名和冒号领出台词，不加引号。想一想谁先察觉麻烦，谁还没听懂。让观众从两人的问答里听出问题。', 'Write at least four lines of dialogue. Let one character spot trouble and the other ask about it.', 'write'],
      ['让观众看见决定', '把心里想的话换成舞台上能做的动作，用括号和现在时写出来，如 (Jo grips the rope.)。让观众在最后一个动作或声音中知道结果。', 'Add stage directions for the choice and the result. Finish the scene with a visible action or a sound.', 'write'],
      ['两种声音试演', '一人分饰两角，遇到括号就做动作。听不清是谁说话时补角色名，演不出来的提示改成小动作。校对剧本冒号、括号和台词末尾的标点。', 'Act out both parts. Fix unclear cues and check speaker labels, parentheses and end marks before saving both versions.', 'edit'],
    ],
  },
  {
    title: '读小传，沿时间线找主题', pages: '245–251、259–260、322、326–327', genre: 'response', project: '给历史读书角的传记短评',
    reading: '课程原创小传，署名 Rosie Writing',
    model: booneProfile,
    notice: '从跟家人搬迁的少年，到带队穿越山口的领路人，再到后来走这条路的陌生人，留意作者每一段把目光放在了谁身上。',
    days: [
      ['第一次见到传主', '看标题猜 many footsteps 会指谁，再读全文。分别记下文章标题、署名和传主。想想哪一处改变了你最初的猜测。', 'Record the title, author and subject. Compare your first guess about the footsteps with what you learned.', 'note'],
      ['画一条人物时间线', '按先后收集四个节点。原文没给年份的地方用 as a teenager 或 later。概述书中内容时可用现在时，如“The family moves south.”', 'Put four events in order. Use present-tense verbs to outline the text and keep only dates the profile gives.', 'note'],
      ['从地名读到人的变化', '山口是地点，带队是事件，两者都还没说出主题。问问自己，文章把少年时的兴趣和后来别人的脚步放在一起，想让人看到什么？', 'Write a sentence about the message you see in the profile. Find two details from different paragraphs that support it.', 'note'],
      ['看看还有谁在路上', '同一片土地对迁来的定居者和已在这里狩猎的原住民意味着什么？写下正文说过的两点，再留一个你希望作者多解释的问题。', 'Contrast what the text says about settlers and Native people. Note one question the author leaves open.', 'note'],
      ['用一个问题邀请同学', '为历史读书角写开头。可以问 How far can one person’s footsteps reach? 接着写出小传标题、署名和人物，让没读过的同学也能跟上。', 'Open your review with a question or surprising detail. Introduce the profile by title, credit its author and name its subject.', 'write'],
    ],
  },
  {
    title: '从介绍人物到评价写法', pages: '252–260、39–42、322、326–327', genre: 'response', project: '给历史读书角的传记短评',
    reading: '重读小传，为短评核对证据',
    model: booneProfile,
    notice: '作者用一个爱探索的孩子开篇，最后写到从未见过他的行路人。你可以评价这样的首尾安排，也可以指出想再听到谁的声音。',
    days: [
      ['用三句话走过几十年', '接在开头后面另写一段，从时间线挑出能说明人物变化的三件事。用自己的话按顺序概述，把不影响理解的年份留在纸条里。', 'Continue your review with a three-sentence summary. Select events that show how Boone’s role changes over time.', 'write'],
      ['解释例子为什么重要', '另起一段提出你读到的主题。用一早一晚两处细节支撑它，再用 This matters because… 解释联系。直接引用短语时对照原文加引号。', 'Develop a theme paragraph. Link an early detail to a later one and explain how the pair supports your interpretation.', 'write'],
      ['推荐给怎样的读者', '想想作者选了哪些镜头，哪处写得有力量，哪处还留下疑问。挑一点作评价，再给某一类同学推荐这篇小传，说清理由。', 'End with a judgment about the writer’s choices. Say who might enjoy this profile and why.', 'write'],
      ['听听评论里的两种声音', '请同伴找出哪句是原文事实、哪句是你的判断，也可自己分两遍找。若两者混在一起，用 The writer describes… 或 I think… 分清，再删去重复的事件。', 'Distinguish the writer’s account from your opinion. Revise an unclear line and trim repeated details.', 'revise'],
      ['校准时间和名字', '定一个体现自己看法的短评标题。核对小传题名、人名、地名和年份。介绍文章可用现在时，直接叙述已发生的史实用过去时。最后看引号是否成对。', 'Give your review a title. Check names, dates, tenses and any quoted words against the profile. Read the finished review aloud.', 'edit'],
    ],
  },
]
