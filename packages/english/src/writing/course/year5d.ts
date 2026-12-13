import type { CourseWeek } from './types'

// Write Source G5 (2012), Yearlong Timetable TE-35. Student Edition printed pages.
// Both the school article and the local history archive are original classroom simulations.
const gameArticle =
  'Back in the Game\nBy Max Bell, Room 5 News\n\n' +
  'On Monday, nine board games sat on the top shelf in Room 5. Each box was missing at least one piece. A jar on the windowsill held dozens of loose pieces, but nobody knew which ones went together.\n\n' +
  'At recess, the class made a card for each game. Students drew the missing pieces, using pictures on the boxes as a guide. Then they emptied the jar onto a purple towel and matched the pieces to the drawings.\n\n' +
  'By Friday, seven of the nine games were back on the play table. The last two cards hang beside the jar. Anyone who finds a stray piece can check the drawings.'

const theaterArchive =
  'Pine Bend Archive • Fictional records for practice\n\n' +
  'A. “A Stage on Wheels” • Diary of Rosa Lin, May 3, 1932\n' +
  'Families at the far end of the valley have a long walk to our theater. Today I built a little stage on an old wagon. The sides fold down to make a floor for the actors. We plan to take our play to four villages in June. I painted the wheels yellow.\n\n' +
  'B. “June Tour” • Tour log by Eli Moss, June 30, 1932\n' +
  'We put on one play in each of three villages. I counted 24 people at Oak Mill, 31 at Fern Hill and 15 at Little Ford. Some children followed the wagon to the next village to watch again. A broken wheel kept us from reaching Stone End.'

export const year5d: CourseWeek[] = [
  {
    title: '从校报里筛选要点', pages: '308–324', genre: 'research', project: '九盒游戏的摘要',
    reading: '模拟校报 · Back in the Game',
    model: gameArticle,
    notice: '把自己当成校报编辑。下一期只有一小块空白，哪些信息能让没读过原文的人明白发生了什么？',
    days: [
      ['先认清消息来源', '读署名和第一段。作者报道的是一间教室里的事。要了解全校的情况，还可以向谁提问？', 'Record the article title, writer and publication. Name a second source for a schoolwide story.', 'note'],
      ['带着问题再读', '先通读一遍，再为每段写几个关键词。想想第二段为什么夹在困难与结果之间。', 'Make three short notes under Problem, Method and Result. Use a few key words for each.', 'note'],
      ['决定哪些值得保留', '拿走毛巾的颜色，读者还能明白过程吗？再试着拿走图卡。说说两次删减带来的不同。', 'Pick one essential detail and one you can leave out. Explain each choice.', 'note'],
      ['和记者聊两句', '文章只写到周五。想继续了解这个办法有没有用，可以问 What happened after Friday? 让对方举例，别替他回答。', 'Write two open questions for the reporter. Label them as questions the article leaves unanswered.', 'note'],
      ['把三段合成一个中心', '回看三组关键词。想象同学只来得及听一句话，在摘要首句点出文章名、谁想了什么办法、解决了什么问题。', 'Start your summary with one sentence naming the article and explaining its main idea in your own words.', 'write'],
    ],
  },
  {
    title: '写成一段忠于原文的摘要', pages: '321–324', genre: 'research', project: '九盒游戏的摘要',
    reading: '重读校报 · Back in the Game',
    model: gameArticle,
    notice: '比较 nine games、seven games 和 two cards 的含义。摘要可以比原文短，三个数之间的关系要保持准确。',
    days: [
      ['让陌生读者看懂难处', '读上周的首句。罐子里有不少散件，为什么大家仍然没法玩？紧接着说明这个困难，避免把首句再抄一遍。', 'Keep your opening. Add a sentence explaining why the jar of loose pieces did not solve the problem.', 'write'],
      ['用自己的话说办法', '移开视线，试着把两步讲给同学听。比如用 used the box pictures to… 引出图卡的来历，再讲大家怎样使用它。', 'Continue the paragraph. Explain how the class made the cards and used them to sort the pieces.', 'write'],
      ['写到报道停止的地方', '用周五的结果收尾。把仍挂着的卡片和它们的用途联系起来，给未来的发现留出余地。', 'Finish with the result by Friday and the purpose of the two remaining cards. Stay with the reported facts.', 'write'],
      ['读一遍长文和短文', '原文每一段能在摘要中找到位置吗？删掉个人评价或预测。连续几句都用 The class 开头时，试让其中一句从 By Friday 开始。', 'Compare the two texts. Restore a missing point, cut side details and vary a sentence opening where useful.', 'revise'],
      ['核对数字和标点', '对照原文逐个检查数量，尤其留意 of the nine。看看文章标题的引号是否成对，整篇是否排成一个段落。', 'Check the numbers, the quoted title and sentence endings. Read your final paragraph as a news brief.', 'edit'],
    ],
  },
  {
    title: '用两份档案研究一个人', pages: '329–336、375–380', genre: 'research', project: '罗莎的巡演舞台',
    reading: '松湾镇模拟档案 · 日记与巡演记录',
    model: theaterArchive,
    notice: '人物和档案均为课堂虚构。日记写在出发前，记录写在巡演后。留意两位作者当时各能知道什么。',
    days: [
      ['把人物题目缩小', '罗莎的一生太大，两份档案只记录了两个月。把问题缩到她造的舞台和山谷里的观众，再提出两个能查到答案的小问题。', 'Ask how Rosa Lin changed access to theater in Pine Bend. Add two smaller questions the records can answer.', 'note'],
      ['把问题和资料排成表', '每行写一个小问题，后面分 A、B 两栏记关键词。例如查日期时可以记 A — May 3，B — June 30。某栏找不到答案就留空。', 'Make a row for each question. Add brief notes from A and B wherever the records offer evidence.', 'note'],
      ['一张卡片只记一件事', '分别为舞台的设计和巡演的结果做卡片。每张写作者、篇名、日期，再换自己的说法记一条事实，便于日后核对。', 'Make two source cards, one per record. Keep the writer, title, date and one fact in your own words on each.', 'note'],
      ['计划与结果能对上吗', '日记里的 plan 提醒你，那是打算去的村子数。找出记录里实际到达的村子和没去成的原因，试写一句带 but 的比较。', 'Compare the planned route with the actual tour. Mark which record supports each half of your sentence.', 'note'],
      ['让提纲回答大问题', '先给研究问题写一句暂定答案。下面用两个完整句子领起两组材料，一组说设计，一组说影响。各配一条带来源的笔记。', 'Plan a focus statement and two body paragraphs. Give each a topic sentence and a supporting note marked A or B.', 'note'],
    ],
  },
  {
    title: '让证据进入研究报告', pages: '337–346、39–42', genre: 'research', project: '罗莎的巡演舞台',
    reading: '写作时查阅 · 松湾镇模拟档案',
    model: theaterArchive,
    notice: '两份档案没有页码。转述后可以在句号前标作者姓，如 The cart had folding sides (Lin). 文末要能按这个姓找到资料。',
    days: [
      ['从观众的难处开场', '回看提纲。用一个问题吸引读者，再交代虚构的 Pine Bend、年代和罗莎。首段末句给出你对她的贡献的判断。', 'Open your report with the audience’s problem. Introduce the fictional setting, the year and Rosa, then state your main finding.', 'write'],
      ['用动作说明设计', '另起一段。把 A stage was built 换成 Rosa built a stage，读者就能看见谁做了什么。用自己的话解释车如何变成舞台，标出日记来源。', 'Add a paragraph on Rosa’s design and how it helped the actors travel. Credit the diary with (Lin).', 'write'],
      ['让两位记录者相遇', '再开一段，用日记交代原计划，用巡演记录写实际结果。若直接借用一小段原话，用引号圈住，转述也要标来源。', 'Compare the plan with the stops and attendance. Cite (Lin) and (Moss) beside the facts each supplied.', 'write'],
      ['回答问题并列出出处', '结尾解释舞台给哪些人带来改变，保留一条限制。空一行写 Works Cited，按姓氏字母顺序列出作者、篇名、档案类型、日期和虚构档案名。', 'Conclude with the change and one limit. Add a Works Cited list for both records from the fictional Pine Bend Archive.', 'write'],
      ['让读者追问一个数字', '设想读者问，三场人数相加就是不同观众的人数吗？重读 Moss 的最后两句，检查你对人数的说法。再看各段首句能否串成回答。', 'Read as a skeptical classmate. Clarify what the counts measure and improve the link between the design and its effect.', 'revise'],
    ],
  },
  {
    title: '从核对引文到展示成果', pages: '347–355', genre: 'research', project: '罗莎的巡演舞台',
    reading: '校对底本 · 松湾镇模拟档案',
    model: theaterArchive,
    notice: '核对时先从正文的括号找到文末条目，再从条目找到档案中的原句。展示用的小纸条单独保存，正文保留整篇报告。',
    days: [
      ['读者找得到原话吗', '沿着每个括号核对作者和条目。逐词比较引号内的内容，若换过说法就去掉引号并保留出处。两条档案都要注明是模拟材料。', 'Match citations to entries and records. Check any direct quotes word for word and label the sources as fictional.', 'edit'],
      ['用时间线校对动词', '从五月读到六月，圈出过去发生的动作。注意 build 的过去式是 built。再查村名大写、数字和日期逗号。', 'Proofread past-tense verbs, place names, attendance figures and dates against the records.', 'edit'],
      ['把报告排给读者看', '给文章起一个点出人物和改变的标题。检查各段之间的空行，区分结论与资料表，文末每条资料单独起行。', 'Choose a title for the report. Set off the paragraphs, conclusion and Works Cited list so each is easy to find.', 'edit'],
      ['为两幅画面配讲词', '在纸条上设计两页展示。第一页画折叠的车，第二页画巡演路线。用不同记号区分到过和未到的地点。每页配一句讲词和来源。', 'Plan two slides. Describe each image, add a short spoken line and name the record behind it.', 'note'],
      ['回答展示后的追问', '照着两页提示讲一遍。想象听众问 Stone End 后来有没有看上戏。说清资料能回答到哪一步，再说还需要哪一种记录。', 'Rehearse your presentation. Write a reply about Stone End that separates the evidence from a question for future research.', 'reflect'],
    ],
  },
  {
    title: '把说明文讲给听众', pages: '361–366', genre: 'explanation', project: '一分钟教你看懂',
    model: 'Can you get from the front of a paper strip to the back without crossing an edge? (Pause and hold up the strip.) Watch my hands. I’ll show you how.\n\nFirst I bring the ends together. See the circle? Now I turn one end halfway around before I join the ends with tape. (Hold up the twisted loop.)\n\nHere is the surprise. I put a dot on the paper and draw a line down the middle. After one trip around the loop, my pencil is right behind the dot. One more trip takes me back to the dot itself!\n\nA half twist gives me a strip with just one side. Who would like to trace it next?',
    notice: '开头先请听众猜，括号里是讲者的动作提示，不用读出来。试着只看 circle、turn、draw 三个词，口头复述中间的演示。',
    days: [
      ['先找能演示的一点', '可以把写过的说明文改成演讲，也可以选熟悉的本领，如折纸扇。想想听众容易卡在哪一步，什么实物或手势能帮上忙。', 'Choose a process you know, an audience and one tricky step. Plan a prop or gesture to make that step clear.', 'note'],
      ['开场先让听众猜', '用眼前的小物件或听众熟悉的情景发问。留一拍让他们想，再说这段演讲会帮大家弄明白什么。', 'Write a question for your listeners, mark a pause and tell them what you will explain.', 'write'],
      ['把看和听配在一起', '分两三步写讲解。需要大家看时，先说 Look at… 再用括号记下动作。收尾回到开头，给听众一次自己尝试的机会。', 'Add the steps and a cue in parentheses for your demonstration. End by answering your opening question and inviting a try.', 'write'],
      ['先听自己的声音', '边做动作边读稿。动作还没完成就读到下一步时，拆短长句或加停顿。听众看不到的 it 可以换成物品名。', 'Rehearse with gestures. Adjust the pace, replace an unclear pronoun and check the question mark at the start.', 'revise'],
      ['抬头讲完一分钟', '先写一张提词卡，开头结尾各写一句，中间只留关键词。抬头讲一次，再在卡片下记下哪一处要放慢或提高音量。', 'Make a cue card with your first line, key words and last line. Give the talk and note one change for your next delivery.', 'reflect'],
    ],
  },
  {
    title: '让一个地方在诗里出声', pages: '299–307、361–366', genre: 'creative', project: '我喜欢的地方有声音',
    model: 'At the Laundromat\n\nRound windows,\nround moons.\nMy red sock swims past\nlike a tiny fish.\n\nThump.\nThump.\nA shoe in the dryer\nis knocking to get out.',
    notice: '第一节的袜子像鱼，第二节的鞋像在敲门。两个 Thump 各占一行，读者会在两声之间等一等。',
    days: [
      ['闭眼再去一次', '想一个愿意多待一会儿的地方。分别记下看见的颜色、听见的动静、皮肤感到的温度，再选一个最意外的细节。', 'Choose a favorite place. Collect a sight, a sound and a touch. Star the detail that surprises you.', 'note'],
      ['从最清楚的画面写起', '让一个会动的东西先出现。用 like 或 as 把它和另一件形状或动作相似的东西连起来。自由诗的行可以长短不一。', 'Write the first few lines of a free-verse poem. Show movement and try a comparison with like or as.', 'write'],
      ['给声音留出位置', '第二节换到耳朵听见的事。试试 rustle、clink 或自选的拟声词。让声音带出一个动作或感受，在印象最深的地方停笔。', 'Add a second stanza with a sound word. Let the sound lead to an action or feeling in your last line.', 'write'],
      ['向菱形诗借一对反义词', '菱形诗能从一个词走到它的反面。给自己的场景找一对相反的词，如 rush 和 rest。试着让诗从一端转到另一端，朗读后选最自然的分行。', 'Try a shift between opposites in your free verse. Keep the strongest version and adjust the line breaks by ear.', 'revise'],
      ['安排一次小朗诵', '检查容易混淆的词和标题。决定哪里连读，哪里停一拍。把最后一行读给想象中坐得最远的听众听。', 'Proofread the title, spelling and punctuation. Perform the poem and make sure your final line can be heard.', 'edit'],
    ],
  },
  {
    title: '从三个诗行读出春天', pages: '268–273', genre: 'response', project: '读《Spring Thaw》',
    reading: '原创小诗 · Spring Thaw',
    model: 'Spring Thaw\n\nOne thin thread of blue\npulls at winter’s woolen coat.\nThe creek comes undone.',
    notice: 'thaw 指冰雪融化。先只读前两行，把想象中的画面留住，再读第三行。你会怎样重新理解那根蓝线？',
    days: [
      ['读三遍，各看一点', '第一遍轻拍音节，第二遍挑出能放在一起的词，第三遍想整首诗在说什么。把发现记在形式、选词、含义三栏里。', 'Read the poem three times. Note its form, two related phrases and a possible message.', 'note'],
      ['介绍这首短诗的形式', '这首英语俳句有三行，可以按 5、7、5 拍出音节。首段写出带引号的诗名和这种安排，再说最后一行揭开了什么。', 'Introduce “Spring Thaw” as a haiku. Describe its syllable pattern and what the last line reveals.', 'write'],
      ['让两处原词互相解释', '另起一段，选两处短语用引号引出。想想怎样的水像一根线，冬天的外套可能是什么。每处引文后都写自己的理解，最后另起一段说说诗意。', 'Quote and explain two phrases. Show how the pictures fit together. End with a short paragraph about the poem’s meaning.', 'write'],
      ['从画面走到意思', '重读末段，哪处原词最能支持你对季节变化的理解？回到中段，把 It is nice 一类评价换成具体的阅读感受，让它能引出结论。', 'Connect your interpretation of the changing seasons to a phrase in the poem. Replace any vague praise with a specific observation.', 'revise'],
      ['照着题目逐项读', '假如题目要求谈形式、词语和含义，读者能逐一找到吗？补上遗漏，对照原诗核对引号内的拼写和 winter’s 的撇号。', 'Check that your response covers form, word choice and meaning. Complete any missing point and proofread your quotations.', 'edit'],
    ],
  },
  {
    // TE-35 assigns no student pages for week 36. These are companion sections for the review.
    title: '自选作品与年度回望', pages: 'TE-35（参考 43–49、367–374）', genre: null, project: '我的年度自选篇',
    model: 'Last Ride\n\nThe moving van was full. I had time for one more ride down our street. At each driveway I rang my bell. At the last one, a bell rang back. Ben was waiting on his bike.\n\nWe rode home the long way.\n\nWriter’s Reflection\nIn my first journal I wrote, “I felt sad.” This time I let two bells do the talking. I cut the sentence that explained why Ben came. Next time I want to try telling this moment through Ben’s eyes.',
    notice: '前面是自选短篇，后面是作者的回顾。回顾里有早期原句、这次的改动和下次想试的写法。你的回顾会单独留在纸条里。',
    days: [
      ['翻翻最早的作品', '读一篇早期作品，或回想日记里的一句话。从今年的写作中选一种想再用的办法，记下它能帮哪位读者理解什么。', 'Quote or recall an early line. Choose a skill to use again, a new topic, a form and a reader.', 'note', 'earlyWork'],
      ['今天由你出题', '根据纸条写一篇完整的短作。故事可以锁定一个转折，说明文可以回答一个问题，诗也可以留下一幅画面。给作品取名。', 'Draft a complete piece in your chosen form. Give it a title and try the skill you selected.', 'write'],
      ['做一次能说清理由的修改', '找一处读者可能迷惑或失去兴趣的地方。试着提前一个线索、换掉笼统的动词或删掉已经说过的意思。比较改前改后。', 'Revise one important passage for your reader. Compare it with yesterday’s version and keep the stronger wording.', 'revise'],
      ['准备放进年度作品集', '先连读整篇听语气，再从最后一句往前逐句看拼写和标点。检查段落或诗行有没有把你想强调的地方分出来。', 'Read for voice, then check each sentence or line for spelling and punctuation. Finish the layout of your piece.', 'edit'],
      ['给下一年的自己写篇回顾', '在纸条上另写一篇短文。先对照早期的一句话和新作中的一处写法，再说一次修改怎样帮助了读者。最后定一个下次能实践的目标。', 'Write a short reflection comparing early and recent lines. Explain one revision and its effect. End with a specific writing goal.', 'reflect', 'earlyWork'],
    ],
  },
]
