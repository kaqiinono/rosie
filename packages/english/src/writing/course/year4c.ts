import type { CourseWeek } from './types'

// Original short biography for the review and the letter. The byline is a
// classroom pen name. Background on the invention: Student Edition pp. 326–328.
const biography = 'A Handle on the Inside\nby Jo Lane\n\nOn a snowy day in New York City, Mary Anderson rode a streetcar. The driver had a choice. He could open part of the front window and let the snow blow in, or he could stop, go outside and clear the glass. Anderson noticed how often he had to stop.\n\nShe began to draw. On the outside of the glass she pictured a strip of rubber on a wooden arm. On the inside she put a handle. The driver could move the arm without leaving his seat. A spring would pull the arm back.\n\nSome people thought a moving arm would get in the way. Anderson went ahead and had a model made. She received a patent for her design. She tried to sell it, but buyers were hard to find.\n\nToday, when the rain begins, a driver can clear the glass with a flick of a finger. Think of the passenger who took a good look at the driver’s problem.'

// Write Source G4 (2012), TE-34 lists eight weeks. Week 27 extends the
// biography review with the related response and assessment on SE pp. 262–267.
export const year4c: CourseWeek[] = [
  {
    title: '读懂一篇非虚构短文', pages: '274–277、278–279', genre: 'response', project: '影子怎么忽大忽小',
    reading: '科普短文 · A Mouse as Big as a Cat',
    model: 'A paper mouse can grow as big as a cat during a shadow show. The paper stays the same size. What changes is the patch of light it blocks on the screen.\n\nImagine a small light shining on a white screen. Light spreads out as it travels from the lamp. Hold the mouse close to the screen. It blocks a patch just a little bigger than the mouse itself.\n\nNow move the mouse toward the lamp. It blocks light that would have spread out over a much wider part of the screen. The shadow grows. Move it back toward the screen and the shadow shrinks again.\n\nA puppeteer can use this trick to make one paper animal look like a baby and then a giant.',
    notice: '读第二、三段时，把灯和幕布想成固定的两端。移动的是纸老鼠，改变大小的是影子。末段举例说明这种变化有什么用。',
    days: [
      ['找出说明对象', '标题很像童话。读完全文再想一想，作者实际解释了哪个现象？把观察到的变化和原因分开写。', 'Write the question the article answers. Note what changes and what stays the same.', 'note'],
      ['把细节围在中心旁', '在纸条中间写 shadow size，下面分别记靠近灯和靠近幕布的结果。再找一句能解释两种结果的原理。', 'Make two position-and-result pairs. Add a short note on how the light spreads.', 'note'],
      ['用自己的话答题', '设想同学只看得到你的摘要。先用一句概括位置和影子大小的关系，再用两种位置说明，最后带出用途。', 'Summarize the article in one paragraph. Include the cause, both positions and one use.', 'write'],
      ['辨清它指谁', '文章里有灯、纸偶、幕布和影子。如果一句有两个 it，读者可能以为纸偶长大了。在容易误解处重说名词。', 'Clarify what moves and what grows. Replace a confusing pronoun and cut a minor detail.', 'revise'],
      ['两次对读', '先对着原文逐一核对方向，再只看自己的段落，检查 grows、shrinks 的主语及单复数。题目只要求摘要，别添新猜想。', 'Check both directions, verb endings and spelling. Read the summary without the article.', 'edit'],
    ],
  },
  {
    title: '在一段话里说服读者', pages: '183–186', genre: 'persuasion', project: '校园日历上该留哪一天',
    model: 'Our school should keep Family Puzzle Night. Children and grown-ups get to trade jobs for once. Last year I taught Dad how to find the corners, and he showed me how to sort the sky by shade. Even a family with just ten minutes can help finish the giant puzzle by the door. Please save a Friday for us to puzzle together!',
    notice: '先表明想保留什么，再用“我”和爸爸互教的经历解释好处。第二个理由照顾到了时间不多的家庭。',
    days: [
      ['日历只剩一个空格', '想象学校只能保留一项特别活动。列出两三个候选，分别想想学生或家长会在意什么，选一个最值得争取的。', 'List two school events. Pick one to keep and name the readers you hope to persuade.', 'note'],
      ['观点要能让人表态', '“学校有运动会”只在报告安排。试着用 should keep 或 deserves a place 说出希望校方作出的选择。', 'Begin your paragraph with a clear opinion about keeping the event.', 'write'],
      ['给理由配一件小事', '想想这个活动让谁有机会做平时做不到的事。可以用真实经历，也可以用 could 描绘可能发生的片段。', 'Give one reason and show it with a brief example. Use could for a possibility.', 'write'],
      ['替犹豫的人想一想', '有人担心太难或太忙。把能打消顾虑的好处作为第二个理由，结尾请读者采取一个行动。', 'Add a different benefit for a hesitant reader. End with a request that fits your opinion.', 'revise'],
      ['声音够坚定吗', '朗读时用语气表达热情。陈述理由时用句号，只有真正发出强烈招呼时才考虑感叹号。检查理由都指向同一活动。', 'Check that both reasons support the opening. Proofread end marks and read your appeal aloud.', 'edit'],
    ],
  },
  {
    title: '先了解想邀请的人', pages: '187–196', genre: 'persuasion', project: '一份让人想参加的邀请',
    model: 'Event: A lunchtime sock puppet show in the library on Friday.\nAudience: Students who think acting is scary.\nOpinion: Give our puppet show a try, even if you hate the spotlight.\n\nEasy start — borrow a puppet and a line card.\nA job for each talent — make rain sounds or tell a joke.\nBest reason — try a speaking part from behind a curtain.\n\nFirst move: Put your nickname on the library sign-up sheet by Thursday.',
    notice: '怕上台的读者最关心会不会被大家看见。把能躲在幕布后说话的理由放在最后，接着给出报名办法。',
    days: [
      ['把活动说具体', '为同学策划一次可以自由选择参加的活动。可以虚构时间和场地。写清到场后具体能做什么，别只记一个活动名称。', 'Plan an optional event. Note its name, time, place and one thing a newcomer could do.', 'note'],
      ['找一个会犹豫的人', '想象最想邀请的那位同学。把一句顾虑写成他的口气，再写一句主办人真能做到的回应。', 'Write a possible worry in the reader’s voice. Pair it with something the event offers.', 'note'],
      ['三种不同的收获', '把理由写成三个短句。好玩和有趣其实很接近，试着分别从学本领、认识朋友、帮助别人等角度找例子。', 'Draft three different reasons to join. Attach a concrete example to each.', 'note'],
      ['先写最想说的话', '把活动和主张合在一个句子里。直接对那位读者说，用 you，给后面要写的理由留一点悬念。这句先放进正文。', 'Write your invitation as one strong opinion sentence. Address the reader directly.', 'write'],
      ['整理劝说顺序', '先让人愿意试，再讲更多收获，最能回应顾虑的一条放在最后。另记一句用动作词开头的参加办法。', 'Order your three reasons from a good start to the strongest point. Plan a final action with a deadline.', 'note'],
    ],
  },
  {
    title: '让理由变成读者能想象的场面', pages: '197–214、39–42', genre: 'persuasion', project: '一份让人想参加的邀请',
    model: 'Does your voice disappear when people look at you? Try our lunchtime puppet show this Friday in the library.\n\nGetting started is easy. Pick a puppet from the basket. A card in its pocket gives you your first line.\n\nThere is room for other talents, too. Shake a box of dry beans and you can make it rain on a sunny day.\n\nBest of all, the audience will see only your puppet. Imagine telling a joke to a room full of people while a striped sock takes the bow!\n\nAdd your name to the list in the library by Thursday. We could use a good rainstorm.',
    notice: '每个中间段先说好处，再给读者一个能尝试的动作。结尾又提到用豆子制造的那场雨，为报名添了一点趣味。',
    days: [
      ['给主张加一个入口', '保留上周的主张，在它前面加一个正好问到顾虑的问题，或一小幕场景。首段就让人知道活动的时间和地点。', 'Build an opening around your opinion sentence. Add a hook, the time and the place.', 'write'],
      ['一段做好一件事', '取出前两个理由，各写一个主题句，再紧跟能说明它的例子。换到第二个好处时另起一段。', 'Write two body paragraphs. Give each reason its own example and a link to the event.', 'write'],
      ['把重要的留到后面', '用最能打动读者的理由单独成段。可以讲真实小事，也可以用 Imagine 开头写设想。最后另起一段发出行动邀请。', 'Develop your strongest point with a tiny scene. Close with exactly how and when to join.', 'write'],
      ['让听众挑一处', '读给同伴听，或扮作第一次看到邀请的人。哪句话最有吸引力？哪里用了 everyone loves 之类拿不出证据的保证？', 'Quote the most convincing line. Note one doubtful claim or one question a newcomer might ask.', 'note'],
      ['收住夸张，拆开长句', '把空泛保证换成活动能提供的具体安排。碰到一长串 and 时，在意思转弯处分句。检查 Because 开头的理由有没有接上完整意思。', 'Revise the doubtful spot. Split a rambling sentence or complete a fragment. Vary one sentence opening.', 'revise'],
    ],
  },
  {
    title: '读出邀请的语气，再做最后校对', pages: '215–218、220–224、361–366、236–238', genre: 'persuasion', project: '一份让人想参加的邀请',
    model: 'Before: Its easy to join. Put you’re name on the list at the librarians desk.\n\nAfter: It’s easy to join. Put your name on the list at the librarian’s desk.\n\nSpeaker’s card: Picture the curtain. Pause. Ask for a volunteer. Point to the list.',
    notice: '把 It’s 展开成 It is 仍说得通。your 指读者的名字，librarian’s 表明是哪位工作人员的桌子。演讲提示只留关键动作。',
    days: [
      ['听见撇号里的词', '把稿子中的缩写读成两个词。you’re 要能还原成 you are，your 后面则常跟读者拥有的东西。检查 it’s 和 its 也用这个办法。', 'Expand contractions aloud. Correct any mix-ups between contractions and words that show ownership.', 'edit'],
      ['谁的东西，谁来行动', '一个队的桌子是 the team’s table，几个队共用的桌子可以写 the teams’ table。再顺着 they 和 we 往前找，明确各指谁。', 'Check possessive nouns and pronouns. Make clear who provides materials and who signs up.', 'edit'],
      ['把邀请念给后排听', '用一张小纸条记住开场、最有力的理由和参加办法。试讲一遍，看看在哪里停一下能让听众记住时间。', 'Write three speaking cues. Mark a pause, rehearse and jot down one line that needs work.', 'note'],
      ['改一个听不清的地方', '先处理试讲时发现的问题。把公开邀请当成一道写作题，分别核对立场、三个不同的理由、可执行的结尾。', 'Sharpen the line you flagged. Check that the request follows from the reasons and proofread the event details.', 'revise'],
      ['换一位读者试写', '假设要向校长争取场地。纸条上换成适合校长的称呼和理由，再写一句这次最有效的劝说办法。保留原来的同学版正文。', 'Draft a two-sentence appeal to the principal on your note. Name one technique worth using again.', 'reflect'],
    ],
  },
  {
    title: '让小麻烦一步步变大', pages: '287–293、39–42', genre: 'creative', project: '一件真可能发生的事',
    model: 'Jules could fix anything with tape. At least, that was what he told his little sister.\n\n“Even this?” Nia held out a library book. A corner of the cover hung loose.\n\nJules pulled off a long, clear strip. It curled back on itself. He tried a second strip. This one stuck to his sleeve. Outside, the library bus turned the corner.\n\n“Well?” Nia asked.\n\nJules put down the roll. “I know where to take it.”\n\nAt the bus door, Jules showed the librarian the loose corner. “Could you teach us how to fix this?” he asked. A tail of tape waved from his elbow.',
    notice: '爱逞能的 Jules 遇上了不能随便修补的书。车快到了，他必须作决定。结尾还粘在手肘上的胶带提醒读者刚才有多狼狈。',
    days: [
      ['拼出一个新人物', '替虚构人物挑一个习惯、一件常带的东西和一个性格特点。想一个在学校、家里或小区真会遇到的小问题，让性格影响处理办法。', 'Invent a character with a habit, an object and a trait. Choose a problem that will test that trait.', 'note'],
      ['画一条情节线', '用四小格写下开端、加重的困难、必须作决定的一刻和后果。检查后果能从这个决定自然发生。', 'Plan four beats. Show how the first attempt makes the choice harder and how the choice affects the ending.', 'note'],
      ['从正在做的事写起', '在熟悉的地点让主角先做一件显出性格的事。第二个人带来问题。写一句能听出两人关系的话。', 'Open in a specific place. Show the habit, bring in the trouble and give another character a line.', 'write'],
      ['给决定留出一秒', '写第一次尝试和意外后果。在最紧张的一刻，先让读者看到人物的手或脸，再让人物作选择。补上选择带来的结果。', 'Write the failed attempt, a pause, the decision and what happens next. End on a small action.', 'write'],
      ['替读者补上因果', '请听众说说主角为何这样选，或自己读到决定前停一下。若找不到原因，在前面添个线索。让对话和动作各做一部分工作。', 'Plant a clue that explains the decision. Trade a flat feeling word for an action or a spoken line.', 'revise'],
    ],
  },
  {
    title: '校好故事，试演一场戏', pages: '293、295', genre: 'creative', project: '一件真可能发生的事',
    model: 'A Sticky Problem\n\nScene: A sidewalk near the library bus stop.\nCharacters: Jules and Nia.\n\nNia: (Holding up a book) Even this?\nJules: Easy. Just give me a second.\n(The tape twists around his sleeve. A bus slows down.)\nNia: You have about three seconds.\nJules: (Putting down the tape) Come on. We need a teacher.',
    notice: '故事中的车转弯，在小戏里变成能演出来的动作。Nia 的一句话给观众报了时间。括号里的提示由演员做出来。',
    days: [
      ['分清叙述和说话', '把上周的叙述动词连起来读，检查时间是否一致。人物可以在过去发生的故事里说现在的话。换人开口时另起一段。', 'Proofread the story for tense shifts. Check quotation marks and begin a new paragraph for each speaker.', 'edit'],
      ['给故事一个名字', '从道具、人物的一句话或重复的声音各想一个标题。选能引发好奇又不提前说破结局的一个。顺手查查同音词。', 'Place your chosen title above the story. Check sound-alike words and the spelling of names.', 'edit'],
      ['选取能演的一刻', '把最关键的一分钟挑出来。在纸条上记出地点、出场人物、必要道具。把一个心里的想法转成舞台上看得出的动作。', 'List the setting, cast and prop for one scene. Turn a private thought into a visible action.', 'note'],
      ['在原稿后附短剧', '保留故事，空一行写 On Stage，列出场景和角色。写四行台词，行首用人名加冒号，台词不用引号。用括号注明至少两处动作。', 'Keep the story. Append an On Stage section with a setting, a cast, four lines of dialogue and at least two stage directions.', 'write'],
      ['分角色念一遍', '换声音试演，不念括号里的字。检查观众能否从台词和动作看出难题。最后区分故事里的引号和剧本里的人名冒号。', 'Act out the scene. Fix any missing cue, speaker label or punctuation mark. Keep both versions together.', 'edit'],
    ],
  },
  {
    title: '用一个决定读懂传记人物', pages: '245–260、39–42', genre: 'response', project: '给同学看的小传书评',
    reading: '原创小传 · A Handle on the Inside',
    model: biography,
    notice: 'Jo Lane 是这篇课堂小传的笔名。Mary Anderson 是传主。先找她看见的问题，再找她面对质疑时做了什么。两件事可以支持不同的性格判断。',
    days: [
      ['分开作者和传主', '读完小传，分别记下篇名、作者、写的是谁。用动词短语记三件事，按发生顺序排列。', 'List the title, author and subject. Put three important events in time order.', 'note'],
      ['给性格找证据', '从 observant、persistent、practical 中选一个，或自己想词。找出传主的一个具体决定。再想想，哪段文字最帮你理解她？', 'Match a trait to a choice Anderson made. Note what the writer did to help you picture it.', 'note'],
      ['让没读过的人跟上', '在开头介绍篇名和作者，再概括传主遇到的难题。讲文章用 The writer shows，讲过去的事情用过去时。', 'Open your review with the title and byline. Summarize the problem and Anderson’s response in a few sentences.', 'write'],
      ['从事实走向评价', '另起一段用传主的选择解释性格。结尾评价作者的一处写法，说清什么样的同学会喜欢这篇小传。', 'Support a trait with an event. Explain how one writing choice affected you and recommend the piece to a reader.', 'write'],
      ['让同伴追问“凭什么”', '试着让读者指出证据，也可以自己遮住性格词，看事件能否让人猜到它。补足联系，核对姓名、标题、时态和引号。', 'Tighten the link between a trait and its evidence. Check names, title marks and verbs against the text.', 'edit'],
    ],
  },
  {
    title: '从书评转向给作者的信', pages: '延伸 262–267', genre: 'response', project: '写给小传作者的一封信',
    reading: '重读小传 · A Handle on the Inside',
    model: biography,
    notice: '收信人是笔名为 Jo Lane 的作者。可以问作者如何决定写哪个镜头，也可以请作者谈谈想继续了解的部分。这封练习信只收进个人作品集。',
    days: [
      ['这次直接对作者说', '重读小传，做一张三栏纸条，写喜欢的原因、最想细说的一处和一个文章还没回答的问题。', 'Note a reason you enjoyed the piece, a favorite passage and a question for Jo Lane.', 'note'],
      ['让主题行认得出文章', '用 Subject 加篇名作第一行。接下来称呼作者，简单介绍自己是四年级读者，再说出阅读兴趣。不写真实联系信息。', 'Write a subject line, greet Jo Lane and introduce yourself as a reader. Say what drew you to the biography.', 'write'],
      ['说明哪个细节抓住了你', '用自己的话讲一处动作或设计，再说它让你想起什么或改变了什么想法。用 your description 把话说给作者听。', 'Describe one moment from the biography. Explain to the author why that moment stayed with you.', 'write'],
      ['提出能聊下去的问题', '文章已经交代了司机遇到的麻烦。可以追问作者怎样取舍资料、为什么用某个画面收尾。检查问题和前一段是否相连，再署昵称。', 'Close with a question the text leaves open. Connect it to your favorite part and sign with a nickname.', 'revise'],
      ['按题目逐项校对', '把喜欢的原因、具体例子和提问分别找出来。核对称呼后的逗号、篇名大写、末尾问号，保留为一封模拟邮件。', 'Check the reason, example and question. Proofread the email format and save the letter in your collection.', 'edit'],
    ],
  },
]
