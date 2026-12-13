import type { CourseWeek } from './types'

// Write Source G6, Teacher’s Edition (2012), TE-35. Printed pages from the 2009 Student Edition.
// These classroom texts and records are fictional. Each week includes the sources it needs.
const gloveArticle =
  'A Second Chance for Single Gloves\nBy Mira Bell, Pine School News, 14 February 2025\n\n' +
  'By the end of January, the lost-and-found bin at Pine School held twenty single gloves. A yellow one with a tiny rocket on the thumb lay at the very bottom. Students looking for a glove had to empty the bin to see them all.\n\n' +
  'On February 3 the school council clipped those twenty gloves to a line by the lunchroom. A card on each clip showed where the glove had been found. New arrivals went into a separate basket.\n\n' +
  'According to the council log, owners claimed twelve of the original gloves in the first week. Four more went home the next week. The council will keep the line up for the four gloves still waiting for a hand.'

const ferrySources =
  'Fictional classroom sources • Alder Island\n\n' +
  'A. “First Ferry Log” by June Park, dock record, 6 May 2025\n' +
  'Usual departure from Bay Town, 8:10 a.m. Usual arrival at Alder Island, 8:30 a.m.\n' +
  '8:10 a.m. Thick fog hides the far end of the pier. The ferry stays at the dock.\n' +
  '9:40 a.m. The fog has lifted. The ferry leaves with the blue book crate on board.\n' +
  '10:00 a.m. The ferry reaches Alder Island.\n\n' +
  'B. Eli West, island librarian, phone interview by Jo Tran, 6 May 2025\n' +
  'Tran asked, “What happened at the nine o’clock book club?”\n' +
  'West replied, “The new books were still across the bay. I read the titles from my order form. The children drew covers for books they had never seen.”\n' +
  'Tran asked, “What happened when the crate arrived?”\n' +
  'West replied, “At 10:15 we put our drawings beside the real covers. Our dragon had six legs. The one on the book had none!”\n\n' +
  'C. “The Missing Pier” by Noi Lin, Bay Town News, 7 May 2025\n' +
  'Fog is a cloud near the ground. Tiny drops of water in the air made it hard to see across the bay on Tuesday morning. The ferry office reported a delay on the first crossing. The afternoon boats ran on time.'

export const year6d: CourseWeek[] = [
  {
    title: '换一双眼睛写动物诗', pages: '353–359', genre: 'creative', project: '同一只动物，两首诗',
    model:
      'Heron\nOn one thin leg\nI pin the pond in place.\n\nA silver tail slips\nbetween my toes.\n\nSnap!\n\nI lift my beak\nand let the pond go.\n\n' +
      'Reflection\nOn one leg I wait\ntill a fish beneath my feet\nsplits the sky in two.',
    notice: '第一首把 Snap! 单独放一行，长长的等待突然结束。第二首用 5、7、5 个英语音节写同一个瞬间，最后才让人发现天映在水里。',
    days: [
      ['如果我是它', '想三种你愿意变成的动物。选一种，把视线移到它眼睛的高度，记下身体碰到的东西、耳边的声音和眼前的动静。', 'Choose an animal to become. List three sensations and one action from its point of view.', 'note'],
      ['用分行控制速度', '用 I 让动物自己说话。自由诗可以不押韵。让一个动作跨过两行，把突然发生的变化留到下一行。', 'Write a free-verse poem in the animal’s voice. Build up to one quick change, then show what follows.', 'write'],
      ['让耳朵选词', '用拟声词模仿动作，或让相邻的词以相同的辅音开头，如 soft steps。朗读两遍，试着把停顿移到另一个词后面。', 'Try a sound word or repeated opening sounds. Adjust a line break to match the way the animal moves.', 'revise'],
      ['同一刻，另一首诗', '保留自由诗，空一行另写三行英文俳句。按本课的 5、7、5 数音节，beneath 就占两拍。也可以用三个表示位置的短语写一首短语诗。', 'Below your first poem, capture one instant in a 5–7–5 haiku or in three linked phrases of place.', 'write'],
      ['给两首诗配音', '给两首诗各取一个题目。换行不一定要加句号或大写。看清哪些停顿靠标点，哪些靠留白，检查缩写里的撇号。', 'Title both poems. Check spelling, capitals and pauses. Read the pair aloud before saving it.', 'edit'],
    ],
  },
  {
    title: '从原始记录读到校报摘要', pages: '363–376、441–448、377–378', genre: 'research', project: '失物招领处的校报摘要',
    reading: '模拟校报、值日记录和广告',
    model:
      gloveArticle + '\n\n' +
      'Council Log • Sam Lee, student on duty\n3 Feb. We put up 20 gloves.\n7 Feb. I counted 8 still on the line.\n14 Feb. I counted 4.\n\n' +
      'ClipCo ad • Buy our clips! Every glove on the line will find its owner within one week!\n\n' +
      'Sample summary of the log\nSam Lee tracked the gloves on the council line. The count fell from twenty to eight in the first week and to four in the second. Most of the change came early.',
    notice: '最后一段只概括值日记录。读校报时还能找到学校为什么挂手套、怎样处理新来的手套。两个文本能回答的问题不同。',
    days: [
      ['把问题变成检索词', '你想知道手套挂出来后还有多少没被领走。在模拟校报资料库里，单搜 gloves 会遇到广告。加上学校名、月份或记录类型试试。', 'Write a search question and three useful search terms. Find the dated entry where the student on duty recorded the final count.', 'note'],
      ['追到记录的人', '亲自清点的同学留下了一手记录。报道者再使用这些数字来解释一件事。比较两份材料怎样说明第一周的变化。', 'Name the primary and secondary sources. Show how one count in the log supports a statement in the article.', 'note'],
      ['用日期整理听记', '听材料或朗读值日记录，先记主题和日期，再用箭头串起三次数量。回读原文，给每个数字补上它在数什么。', 'Make a three-date timeline from the log. Label what each number counts and add one question the log leaves open.', 'note'],
      ['广告能证明什么', '看写作者想让你做什么。圈出广告里的时间和数量承诺，看看第一批手套挂了两周后，记录里还有几只。资料里有没有比较不同夹子的效果？', 'Quote the ad’s promise. Use the log to challenge it and name one comparison you would need to judge the clips.', 'note'],
      ['拆开一则短摘要', '读末尾的记录摘要。首句指出观察对象，中间压缩数字，结句概括趋势。算一算两周分别少了几只，看看结句是否有根据。', 'Explain the jobs of the first and last sentences. Use both weekly changes to check the ending. Note one idea only the article adds.', 'note'],
    ],
  },
  {
    title: '用一个段落讲清校报报道', pages: '379–380', genre: 'research', project: '失物招领处的校报摘要',
    reading: '模拟校报全文与一句改写示范',
    model:
      gloveArticle + '\n\n' +
      'One possible paraphrase\nStudents could check the tag beside each glove to learn where someone had picked it up.',
    notice: '改写示范把主语从卡片换成了找手套的学生，意思仍能回到原文核实。写整段摘要时，还要选择哪些信息最值得保留。',
    days: [
      ['三段各留下什么', '这次概括整篇校报报道。用困难、做法、结果三个小标题各记一条事实。找一处容易记住却不影响大意的描写。', 'Take brief notes on the problem, the change and the result. Identify one colorful detail you can omit.', 'note'],
      ['一句话抓住变化', '假设同学只能听到第一句。带上作者或篇名，把学校的做法和结果连起来。只说文章写了手套，读者还不知道发生了什么。', 'Begin a one-paragraph summary. Credit the article and state the main change and its outcome in your own words.', 'write'],
      ['把关键事实接上去', '先不看原句，用笔记解释旧办法的困难和新办法。交代数字时，说明统计的是最初那一批。结尾换个说法点明结果。', 'Continue the same paragraph. Explain the old problem, the new display and what happened to the original gloves. Finish with the main result.', 'write'],
      ['检查有没有说过头', '逐句回到报道。挂出之后有人来领，并不能单凭这件事证明哪一种夹子更好。删去广告、个人评价和与原文过近的句子，保留必要事实。', 'Check each claim against Bell’s article. Remove unsupported opinions, rephrase borrowed wording and cut repeated details.', 'revise'],
      ['读者能核对吗', '核对日期、数字和名字。若写 Mira Bell, a reporter for Pine School News, …，中间补充身份的短语两侧都需要逗号。最后单读摘要。', 'Verify names and numbers. Check commas around extra information, then read the paragraph without the article and file it.', 'edit'],
    ],
  },
  {
    title: '自然现象怎样改变岛上的一天', pages: '381–391', genre: 'research', project: '雾中的渡船研究报告',
    reading: '虚构研究资料 A–C 与笔记示范',
    model: ferrySources + '\n\nSample note\n1. What could people see? At the usual sailing time, even the end of the pier was out of sight. Source A, Park, 8:10 a.m.',
    notice: '码头日志能核对时间，采访留下亲历者的声音，报道解释雾和能见度。示范笔记保留了资料编号和作者，便于回查。',
    days: [
      ['题目要多大', '给同学写一篇模拟研究报告。把“大自然”缩到一个地方的一次起雾，再聚焦一群人。准备三个小问题，分别追问现象、交通和人的活动。', 'Frame one focused question about how fog affected the trip to Alder Island on May 6. Add three smaller questions the sources could help you answer.', 'note'],
      ['让问题和来源相遇', '每个小问题占一行，后面记能回答它的资料字母和关键词。试找一个能同时用日志与报道作答的问题，比较它们的精确程度。', 'Match each question to a source and a fact. For one question, compare what two sources tell you and what only one adds.', 'note'],
      ['时间表里的两个时间', '同一张卡上要区分计划与实际，也要区分开船与靠岸。分别记下两组时间。用同一地点的两个时刻计算晚了多久。', 'Make a numbered note card for source A. List scheduled and actual times, calculate the arrival delay and credit the record keeper.', 'note'],
      ['保留受访者的声音', '从 B 选一句能让人想象现场的回答，原样抄录并加引号。再替采访者设计一个不能用 yes 或 no 回答的追问，留作问题。', 'Copy one exact sentence from West’s reply with quotation marks and credit. Add an open follow-up question without inventing an answer.', 'note'],
      ['把资料写回自己的话', '合上眼想想 C 怎样解释看不清码头，再用自己的话写下。另列资料清单，记录三份材料的作者或受访人、标题或类型、日期。', 'Paraphrase the explanation of fog and credit Lin. Start a source list for all three fictional records with names, titles or interview type, and dates.', 'note'],
    ],
  },
  {
    title: '用论点和出处串起报告', pages: '392–400', genre: 'research', project: '雾中的渡船研究报告',
    reading: '虚构研究资料 A–C 与两种引证写法',
    model:
      ferrySources + '\n\n' +
      'Sample paraphrase\nBy afternoon, the ferry service was back on schedule (Lin).\n\n' +
      'Sample quotation\nIn a phone interview, Eli West recalled, “Our dragon had six legs.”',
    notice: '两句都交代了来源。第一句用括号标明作者，第二句直接点出受访者的名字。三张卡都没有页码，照实引用即可。',
    days: [
      ['从问题走向回答', '重读上周的问题。分别试写一句侧重渡船的回答和一句侧重读书会的回答。比较哪一句能把自然现象和人的活动连得更紧。', 'Try two thesis statements for your fictional case study. Mark the stronger one and explain which facts could support it.', 'note'],
      ['先写段落的骨架', '为中间两段各写一个完整的主题句。第一段解释天气和交通，第二段追踪影响怎样传到岛上。每句下面安排两个带来源的细节。', 'Outline two body paragraphs in sentences. Give each a main point and two supporting details labeled A, B or C.', 'note'],
      ['开篇和第一组证据', '用一个小疑问或具体时刻吸引读者，说明这是虚构个案，写出中心句。另起一段，综合 C 的解释和 A 的时间，在相应的句子中注明来源。', 'Draft an opening for a fictional case study and state your thesis. Add a paragraph explaining the fog and the ferry delay. Cite Lin and Park as you go.', 'write'],
      ['把影响写到人身上', '想想九点时箱子在哪里。另起一段，引用 West 的一句原话，再解释它怎样回答你的问题。末段回到开头，只就这一天作结。', 'Continue with the book club’s response. Introduce one exact quote from West and explain its significance. Add a conclusion limited to this case.', 'write'],
      ['文末也能找到资料', '在原稿末尾另起一行写 Works Cited。按姓氏字母顺序列出用过的来源，姓在前。采访按受访人登记，报道写上刊名，各条写明日期。', 'Append a Works Cited section to the report. Alphabetize the sources you used. Include the record title, interview type or article and newspaper title as appropriate, plus dates.', 'write'],
    ],
  },
  {
    title: '逐段核实，再整理成稿', pages: '401–410', genre: 'research', project: '雾中的渡船研究报告',
    reading: '虚构研究资料 A–C 与修改片段',
    model:
      ferrySources + '\n\n' +
      'Early draft\nEverything on the island shut down for the whole day.\n\n' +
      'Revision\nThe first ferry arrived ninety minutes late (Park). At the library, however, the club met at nine as planned. West turned the list of titles into a drawing lesson.\n\n' +
      'Sample entry\nWest, Eli. Phone interview by Jo Tran. 6 May 2025.',
    notice: '初稿的 everything 和 the whole day 都超出了证据。改稿把船的晚点和读书会的准时放在一起，读者看得出两件事之间的联系。',
    days: [
      ['倒着读一次提纲', '单读开头的中心句和各段首句。哪个主题句在重复前一段？换成这一段要回答的问题的答案，再调动细节，让每段只做一件事。', 'Read the thesis and topic sentences together. Sharpen a paragraph’s focus and move or cut a detail that distracts from it.', 'revise'],
      ['检查结论的范围', '把时间、地点和人名逐一对回资料。遇到 everyone、always 等词就追问证据。比较读书会开始、船到岸、展示书封三个时刻。', 'Check the timeline and narrow any claim that reaches beyond the records. Make the ending answer the opening question precisely.', 'revise'],
      ['谁在行动', '读者能分清 they 指孩子还是船员吗？让具体名词做主语。尝试用一个短句接在解释雾的长句后，再用过渡语带出图书馆的变化。', 'Clarify a pronoun, vary the length of two neighboring sentences and smooth the move from the dock to the library.', 'revise'],
      ['从引文找到原卡', '逐字核对引号内的内容。把括号中的姓或文中的姓名和 Works Cited 逐项对应，句末括号放在句号前。核对采访对象与采访人。', 'Compare the quotation with West’s words. Match each credit to a listed source, check punctuation and remove any unused entry.', 'edit'],
      ['交给第一位读者', '给报告取能看出研究重点的标题。确认开头标明模拟个案，段落与资料表隔开。朗读检查过去式、主谓一致、专名拼写和时间单位。', 'Title the report and keep the fictional case label visible. Proofread verbs, names and times. Separate the paragraphs and Works Cited before filing the report.', 'edit'],
    ],
  },
  {
    title: '让图像和声音替报告说话', pages: '411–415', genre: 'research', project: '岛上读书会的三页展示脚本',
    reading: '虚构研究资料 A–C 与一页分镜示范',
    model:
      ferrySources + '\n\n' +
      'Storyboard example • Slide 2\n' +
      'On screen — Ninety minutes late\n' +
      'See — Two clock faces labeled “Expected arrival, 8:30” and “Actual arrival, 10:00.” Credit June Park for the times and Eli West for the club meeting.\n' +
      'Hear — Three ticks, then silence.\n' +
      'Say — “At nine, the club was ready. Where were the books?”',
    notice: '画面负责比较到达时间，滴答声让人感到等待，讲解把听众引到下一页。这份脚本单独收录，原来的报告可以保留。',
    days: [
      ['先问听众需要什么', '为没读过报告的同学设计三页展示，只写分镜和讲解稿。用三行分别规划天气、渡船和读书会。为每个要点找一幅能说明它的图。', 'Plan three slides for classmates. Give each a point, a visual idea and a source from the fictional case.', 'note'],
      ['第一页先让大家看见', '用 On screen、See、Hear、Say 分开写屏幕短句、画面、声音和讲解。首页标明故事为模拟个案，写出码头上能看见什么，口头解释为什么。', 'Write slide one as a script. Label the case as fictional, describe a view of the pier and add a sound cue, a spoken explanation and a credit.', 'write'],
      ['让时间和书封接上', '在同一份脚本下续写两页。让第二页用可比较的时间说明晚点，第三页把两幅书封放在一起。讲解最后一句点出这场雾怎样改变了读书会。', 'Add slides two and three. Show the delay and the club’s response. Include a spoken link, source credits and a final takeaway.', 'write'],
      ['遮住讲稿试讲', '想象每次换页只剩图片和标题。先讲一次，再对照 Say。把照念标题的话换成解释，给重要画面留一小段安静的时间。', 'Rehearse from the visual cues. Revise a repeated line, a slide transition or a sound that competes with your voice.', 'revise'],
      ['从最后一页读回来', '倒着查三页的画面说明和署名，尤其别把开船时间写成靠岸时间。再从头试讲，看每个声音是否都能按提示出现。', 'Proofread labels, source names and times. Perform the script in order and save the finished storyboard.', 'edit'],
    ],
  },
  {
    title: '把小烦恼写得让人发笑', pages: '261–266', genre: 'persuasion', project: '我和一件小事过不去',
    model:
      'The End of the Tape\n\n' +
      'My brother holds the wrapping paper flat. I have the easy job. All I need is three inches of clear tape. I have been looking for the end of the roll since breakfast.\n\n' +
      'I turn the roll under the lamp like a jeweler inspecting a diamond. There! My nail catches a tiny ridge. I pull, and a thread of tape as thin as a hair curls around my finger. My brother sneezes. The paper springs open.\n\n' +
      'By the time I get a whole strip, the birthday party is probably over. I stick it to the edge of the table for later.\n\n' +
      'Next year I’m giving my brother the roll. If I can find the end, I’ll wrap it.',
    notice: '找三英寸胶带本来是个小任务。珠宝匠的比喻放大了寻找的动作，最后一句又让麻烦绕了回来。',
    days: [
      ['烦恼有多小', '从起床一路想到放学，随手写几件常遇到的小麻烦。选一件能让别人也会心一笑的事，给它配一个比喻和一个明显的夸张。', 'Freewrite about everyday annoyances. Pick one small pet peeve and try a comparison and an exaggeration for it.', 'note'],
      ['先写最平常的一刻', '开头写你原本只想做什么，紧接着让麻烦出现。用一个确切的数量、地点或动作，让读者知道事情为什么特别惹你烦。', 'Start a humorous essay for classmates. Show one ordinary task going wrong and make your complaint clear.', 'write'],
      ['让麻烦顺着理由长大', '另起一段说第一次耽搁带来什么后果，再写补救时发生的新麻烦。把第一天想的比喻或夸张用在最有画面的动作上。最后给一个好笑或管用的办法。', 'Continue with two connected reasons the problem bothers you. Work in a comparison or an exaggeration, then offer a funny or practical fix.', 'write'],
      ['笑点留到最后', '把最有趣的一句提前读一次，再放回结尾试试。合并重复的动作，删去解释笑话的句子。检查笑点是否落在事情本身。', 'Try a different order for the punch line. Tighten repeated actions and keep the joke focused on the situation.', 'revise'],
      ['听听哪里该停', '短句前留一口气，检查有没有把两句完整的话只用逗号连在一起。遇到 it’s，换成 it is 或 it has 试读，表示所属时用 its。', 'Read for comic timing. Check sentence boundaries and easily confused words. Give the essay a title that saves the surprise.', 'edit'],
    ],
  },
  // TE-35 lists no student pages for week 36. The portfolio and journal pages below are supplementary.
  {
    title: '自选作品和学年反思', pages: 'TE-35（参考 65–69、431–433）', genre: null, project: '我的学年作品集终章',
    model:
      'Late Practice\n\n' +
      'The gym lights blink.\nI bounce the ball once,\nwait for the empty room\nto bounce it back.\n\n' +
      'Author’s Note • Learning to Leave Space\n\n' +
      'I chose a poem to close my collection because I wanted to see how much of a place I could build with sound. In my first journal entry I wrote, “The gym was big.” Even I couldn’t tell which gym I meant.\n\n' +
      'This time I tried to hear it. My draft ended with “There was a long echo.” I cut that line and moved “wait” to the start of a new one. Now I have to pause when I read it, just as I do on the court.\n\n' +
      'I still rush through the endings of stories. Next time I’ll read the last paragraph into an empty room and listen for a place to slow down.',
    notice: '前面是一首自选小诗，后面的作者手记是一篇独立的反思短文。作者拿旧日记和新诗作证，还指出了下一次准备怎样练习。',
    days: [
      ['翻一翻自己的日记', '回看早期作品和一条日记或学习笔记，也可以回想最早写过的一句话。选一个还想写的片段，自己定读者和形式，记下这次想试的写法。', 'Recall a journal idea and an early line of your writing. Choose a subject, audience and form for a new piece. Name a skill to try.', 'note', 'earlyWork'],
      ['今天你来出题', '可以写诗、微型故事、短评、信，或自己喜欢的其他形式。把昨天选的写法用在一处关键位置。让作品有一个读者能感受到的结束。', 'Write a complete short piece in your chosen form. Give it a title and try the technique you picked for your reader.', 'write'],
      ['留下一处修改的证据', '先读昨天的初稿。试着移动一句话、换一个动作或删去多余的解释，再读两版。保留更适合读者的版本，旧句可以从课上记录里找回。', 'Revise a specific passage for your audience. Compare it with the first draft and keep the version that works best.', 'revise'],
      ['在作品后写作者手记', '保留作品，另起一节写 Author’s Note。第一段说明为什么选它压轴，第二段用旧作和新稿的具体细节说明自己的变化，末段写一个仍想解决的问题。', 'Append a short reflection essay under “Author’s Note.” Explain your choice, compare an early example with a specific revision and set a goal you can practice.', 'write', 'earlyWork'],
      ['把两部分一起收好', '先看手记中的例子是否真的支持你说的进步，给未来的目标加一个能执行的动作。再核对引用的原句、标题、分段和拼写，让两部分清楚分开。', 'Check the evidence in your reflection and make the next step specific. Proofread both sections and file the piece with its author’s note.', 'edit'],
    ],
  },
]
