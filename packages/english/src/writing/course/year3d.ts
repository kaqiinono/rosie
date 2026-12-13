import type { CourseWeek } from './types'

// Write Source G3 (2012), TE-35. Weeks 28–36 use Student Edition printed pages.
// The school, records and interview are fictional. Keep both sources with each week of the report.
const lostAndFound = 'Pine School • A practice case\n\nReturn Log\nWeek 1: Ten items came in. We put them in a box by the office. By Friday, three were back with their owners.\nWeek 2: Ten new items came in. We put them on a table by the office. By Friday, seven of these items were back with their owners.\n\nInterview with Kit, a student helper\nWhat changed in Week 2?\n“We spread things out. You could see every hat and glove at once. We also put a sign by the lunchroom.”\nWhat did you notice?\n“One boy spotted his green glove on the way to lunch. He knew it by the yellow star on the thumb.”'

export const year3d: CourseWeek[] = [
  {
    title: '用书目和索引找答案', pages: '296–307', genre: 'research', project: '雨天课间查找指南',
    reading: '模拟图书馆 · 下雨时去哪里玩？',
    model: 'Hill School Library\n\nCatalog A • The Rainy Day Club • Fiction\nA story about three friends who build a boat.\n\nCatalog B • Hill School Guide • Nonfiction\nContents: Our School Map / Daily Life / Clubs\nIndex: clubs — Clubs, lunch — Daily Life, recess — Daily Life\nGlossary: Recess is a short break between lessons.\n\nDaily Life\nOn wet days, grades 1 and 2 play in the gym at recess. Grades 3 and 4 meet in the art room for board games.\n\nSchool Map • Caption\nThe art room is across from the library.',
    notice: '书名里有 Rainy Day 的是故事书。查学校安排可以先看资料类型，再用索引里的 recess 找到讲课间的章节。',
    days: [
      ['先替新同学提问', '三年级新同学听见了雨声，担心课间走错地方。把他想知道的事写成问题，挑两个能用来查找的词。', 'Ask where a third grader should go on a rainy day at recess. List two search words.', 'note'],
      ['给同学指一本书', '书目里的 Fiction 表示虚构故事，Nonfiction 表示介绍事实的读物。开头告诉同学先找哪本，为什么。', 'Start a guide for the new student. Name the useful book and explain your choice.', 'write'],
      ['从词义找到章节', 'Glossary 解释生词，Index 告诉你去哪里读。用自己的话讲清 recess 的意思，指出下一步要翻到哪一节。', 'Explain the word recess. Use the index to point your reader to the right section.', 'write'],
      ['把两条线索接起来', '先查 Daily Life 中适合三年级的活动，再查地图说明。写出活动地点和从图书馆出发怎么认出它。', 'Tell where to play, what to play and how to find the room from the library.', 'write'],
      ['试着照指南走', '假装只看你的指南。读者会不会跟着低年级去了体育馆？说准年级，核对书名、章节名和方位词。', 'Make the grade clear. Check the book title, section name and directions against the guide.', 'edit'],
    ],
  },
  {
    title: '把一则校报消息缩成一段', pages: '308–311', genre: 'explanation', project: '会旅行的书架',
    reading: '模拟校报 · Books on Wheels',
    model: 'Books on Wheels\n\nAt Brook School, the library was closed for two weeks while workers fixed the floor. Children could still borrow books. The librarian, Mr. Reed, turned a lunch cart into a tiny library. He painted a blue fish on the side.\n\nEach morning he filled the cart with books and rolled it to a different classroom. Children left requests in a yellow envelope. On his next visit, Mr. Reed brought the books they had asked for.\n\nBy the time the library opened again, the cart had visited all twelve classrooms.',
    notice: '想象删掉车上的蓝鱼，读者还能明白借书的办法。再试试删掉推车，哪条信息必须留下就清楚了。',
    days: [
      ['给消息找中心', '图书馆遇到了什么麻烦？孩子们还能做什么？先合上眼睛说一遍，再各记几个词。', 'Note the problem and the solution. Pick one detail you can leave out.', 'note'],
      ['主题句先说大事', '把困难和办法装进一句话。试着用 While 或 When 开头，在前半句讲清当时的情况。', 'Begin your summary with one sentence that connects the closed library and the book cart.', 'write'],
      ['用自己的话压缩', '想象你给缺课的朋友转述新闻。说清书怎么到班上，孩子怎样得到想看的书。最后一句写出这项办法帮助了多少个班。', 'Add two sentences about how the cart worked. End with its reach across the school.', 'write'],
      ['给每句找工作', '从头读一遍。让送书、点书、下次带书的顺序清楚。把重复的地方合并，拿掉自己对推车的评价。', 'Keep one paragraph. Put the events in order and cut an extra detail or a repeated idea.', 'revise'],
      ['回到消息查事实', '分清关闭的周数和班级的数量。过去发生的事要留意 brought、left 这样的动词。核对学校和人名，再给摘要取个短标题。', 'Check the numbers, past verbs and names. Give your summary a short title.', 'edit'],
    ],
  },
  {
    title: '从两份记录整理研究提纲', pages: '312–323', genre: 'research', project: '失物招领处的小调查',
    reading: '虚构校园调查 · 归还记录和小帮手访谈',
    model: lostAndFound,
    notice: '记录能回答每周有几件物品回到主人手里。采访还能告诉我们，一个孩子凭什么认出了手套。',
    days: [
      ['缩小研究范围', '从校园想到办公室，再想到没人认领的东西。写两个问题，一个问两周的归还数量，一个问小帮手改变了哪些做法。', 'Write a question about the weekly counts and a question about the changes at the desk.', 'note'],
      ['同一把尺子', '给 Return Log 做两行笔记。每行都记新收到几件、到周五归还了几件。别把上周没领走的也算进第二周。', 'Label your notes Return Log. For each week, record items in and items returned by Friday.', 'note'],
      ['让采访多说一点', '从 Kit 的回答找出两处改变。试拟一个以 How 或 What 开头的追问，让小帮手能讲出更多细节。没有回答的地方留空。', 'Note both changes from the interview. Write one open question you would ask Kit next.', 'note'],
      ['资料分到两栏', '给提纲列两个小标题。每个标题下写一条发现、一个细节和出处。试试把手套上的星星归到最合适的一栏。', 'Outline two sections. Put a finding, a detail and a source under each heading.', 'note'],
      ['搭好两段的开头', '起一个暂定题目。把两个研究问题的答案各写成一句主题句，分别放在两个段落开头，留到下周展开。', 'Write a working title and two topic sentences in separate paragraphs, one for each finding.', 'write'],
    ],
  },
  {
    title: '用数字和见闻写研究报告', pages: '324–333、16–19', genre: 'research', project: '失物招领处的小调查',
    reading: '虚构校园调查 · 写作时回查两份资料',
    model: lostAndFound,
    notice: '可以把一只手套当作开场，也可以从两周的数字差别说起。选一种办法，再让两个中间段各讲清一个发现。',
    days: [
      ['请读者走进办公室', '在题目和原来两段之间加一段开场。可以问读者有没有丢过东西，再点明这是对虚构学校两周记录的调查。', 'Insert an opening before your two paragraphs. Draw the reader in and introduce the practice case at Pine School.', 'write'],
      ['让读者比一比', '找到写数量的主题句。在它后面交代来源、两周各自收到和归还的数量。用 both 或 but 把相同处和不同处说清楚。', 'Expand the paragraph about counts. Name the log and compare both weeks using the numbers.', 'write'],
      ['把采访放回现场', '接着写另一段。先介绍 Kit 的身份和提到的两处变化，再用男孩找手套的细节说明他是怎样认出失物的。', 'Build the other paragraph with Kit’s account of the changes. Retell the glove story in your own words.', 'write'],
      ['分清发现和猜想', '用一小段收尾。第二周同时换了摆法又放了牌子，能说一定是其中一项起作用吗？先写能确定的发现，再留一个问题。', 'End with a finding the records support and a question the two sources cannot answer.', 'write'],
      ['听同伴复述', '请同伴说出记住的一点和没弄懂的一点，或自己当听众。若听到“所有人都看见了牌子”，就回查原话，缩小范围。', 'Read as a partner. Keep a strong detail and clarify one point with evidence from the log or interview.', 'revise'],
    ],
  },
  {
    title: '核对调查报告，准备口头展示', pages: '334–337、338–341', genre: 'research', project: '失物招领处的小调查',
    reading: '虚构校园调查 · 终稿核对用的原始记录',
    model: lostAndFound,
    notice: '正文写完整的发现，展示时可以只说重点。比如屏幕上并排放两组数字，讲解时补充这是谁记的、数字代表什么。',
    days: [
      ['给读者留出处', '在结尾后另起一行写 Sources，下面分别列出记录名和访谈对象。注明是课堂模拟资料，让读者知道它们从哪儿来。', 'Add a Sources section. List the log and the interview and label them as practice materials.', 'write'],
      ['查一遍事实和题目', '逐一核对两周的数字、手套颜色和标记。如果写成“全校的失物都找到了”，把结论改到证据能支持的程度。再定下标题。', 'Check each claim against the sources. Narrow any claim that goes too far and choose a final title.', 'revise'],
      ['逐句读清样', '看清 Kit’s 和 items 的区别。读到两句挤在一起的地方就断开，检查单复数和动词搭配，再给标题与各段留出空行。', 'Check possessives, verbs and spelling. Fix any run-ons and space the sections of your final report.', 'edit'],
      ['给讲解配画面', '另写两张展示卡的设想。每张记一个短标题、一幅想给大家看的图和一句要说的话。也可以给其中一张配音效。', 'Plan two slides in your notes. Give each a heading, a picture idea and a line to say.', 'note'],
      ['一场小型发布会', '看着展示卡讲一遍，自己也能当听众。回想哪份资料让你把哪件事说得更清楚，下次还想调查什么。', 'Give a short talk. Tell how one source helped your writing and what you would investigate next.', 'reflect'],
    ],
  },
  {
    title: '让两对韵脚带出心情', pages: '282–289', genre: 'creative', project: '听得见的四行诗',
    model: 'Popcorn Dance\nA tiny drum inside the pot\nGoes pop, pop, pop! The beat gets hot.\nA puff of white flies through the air\nAnd lands inside my sister’s hair!',
    notice: '听听 pot 和 hot，再听 air 和 hair。前两行听见小鼓，后两行看见爆米花落在了哪里。',
    days: [
      ['从心情挑一个瞬间', '各想一件让你高兴和失落的小事。选一件，记下当时眼睛、耳朵或手捕捉到的两个细节。', 'List a happy moment and a sad one. Choose one and note two sensory details.', 'note'],
      ['用耳朵找词', '挑出能放在行尾的词，给每个找一个读起来押韵的伙伴。像 blue 和 shoe，拼法可以不同。再找一个拟声词。', 'Collect two pairs of rhyming words for your moment and one word that sounds like a noise.', 'note'],
      ['把声音放进画面', '前两行用第一对韵脚写出当时的动作和声音。再换一对韵脚写两行，用最后一个画面透露你的心情。', 'Write four lines. Rhyme lines one and two, then three and four. Let the last image show your feeling.', 'write'],
      ['拍着手读一读', '一边拍手一边念。试着删一个只为了凑韵才加的词，或把一个笼统的动作换成更有声音的动作。', 'Read to a beat. Trim a crowded line or sharpen a sound. Keep both rhyme pairs.', 'revise'],
      ['从诗里挑标题', '挑一个有趣的声音或动作做标题。逐行核对拼写、行首大小写和停顿处的标点，读出你想让人听见的心情。', 'Title your poem. Check spelling, capitals and pauses, then perform it aloud.', 'edit'],
    ],
  },
  {
    title: '四种写法，四首动物诗', pages: '290–293', genre: 'creative', project: '袖珍动物诗集',
    reading: '四首原创小诗 · 听节奏，看每行的位置',
    model: 'Toast Hill • Limerick\nThere once was a sheep from the coast\nWho loved to make mountains of toast.\nShe spread them with jam\nAnd said to her lamb,\n“It’s the hill on the left I like most!”\n\nDot • Clerihew\nMy little hen Dot\nSleeps in a flowerpot.\nShe dreams of spring showers\nAnd wakes up with flowers.\n\nStay • Five Ws\nOur old dog Pip\nhides a sock\nevery morning\nunder my chair\nso I have to stay for breakfast.\n\nGarden Crew • Alphabet Poem\nBusy\nCats\nDig\nEvery\nFriday.',
    notice: '第一首的第 1、2、5 行押同一个韵，第二首用名字起韵。后两首分别靠五个问题和连续的首字母把词排成诗。',
    days: [
      ['五行打油诗', '想一只做傻事的动物。先找三个押韵的词放在第 1、2、5 行末尾，再让较短的第 3、4 行互相押韵。末行藏个笑点。', 'Write a funny five-line limerick about an animal. Use the rhyme pattern AABBA.', 'write'],
      ['四行趣味小传', '空一行，给另一只动物起个好押韵的名字。第一行末尾报名字，第二行和名字押韵，后两行换一对韵脚讲它的怪习惯。', 'Add a four-line clerihew. Rhyme with the pet’s name, then use a new rhyme pair.', 'write'],
      ['一行回答一个问题', '接着写五行。每行只回答谁、做什么、何时、何地、为什么中的一个，不必押韵。试试把原因留到最后。', 'Add a Five Ws poem. Give each answer its own line and save a surprise for the end.', 'write'],
      ['字母接力', '从任意字母开始，选连续四五个字母。每行一个词，首字母依次往后走。大声连读，听听能不能读出一个小场面。', 'Add an alphabet poem. Put one word on each line and start the words with consecutive letters.', 'write'],
      ['诗集装订前', '给四首诗各取个题目。读前两首听韵脚，数第三首有没有五个答案，再从上到下读末首的首字母。改正拼写和分行。', 'Title all four poems. Check the rhymes, five answers, letter order and line breaks.', 'edit'],
    ],
  },
  {
    title: '读出诗里的声音，写出自己的看法', pages: '258–263', genre: 'response', project: '我想再读一遍的诗',
    reading: '两首原创诗选读 · 诗人署名为虚构笔名',
    model: 'Night Shift\nby Jo Lin\n\nA little red clock\nwhispers tick, tick, tick\nall night\nbeside my bed\nto keep the dark company.\n\nOne Last Wave\nby Kit Bell\n\nThe bus rolls slowly down the street.\nMy grandpa waves from his seat.\nI wave a red scarf overhead.\nA window blooms with matching red.',
    notice: '留意第一首里小钟在陪谁，或第二首里两处相同的红色。引用几个原词，读者就能跟着你找到这幅画面。',
    days: [
      ['挑出想重读的诗', '读两首诗，选其中一首。可以逐行寻找五个问题的答案，也可以听行尾有没有成对的韵脚。记下判断依据。', 'Choose a poem. Note the title, poet, kind of poem and one clue to its form.', 'note'],
      ['介绍作品', '开头一段写诗题和诗人笔名。向没读过它的人解释这种诗怎么写，用诗中行与行的关系来说明。', 'Introduce the poem and poet. Explain how the lines make a Five Ws poem or a rhyming poem.', 'write'],
      ['引用最喜欢的词', '另起一段，给喜欢的几个原词加上引号。闭眼想想听到的声音或看到的颜色，再写这些词让你有什么感受。', 'Quote a few favorite words in a new paragraph. Explain the image or sound and how it makes you feel.', 'write'],
      ['猜一猜写诗的用意', '最后一段可以用 I think 或 Maybe 开头。想想作者希望读者留意什么，找一处诗里的线索支持你的猜想。', 'End with a possible reason the poet wrote the poem. Support your idea with a detail.', 'write'],
      ['让理由更贴近诗句', '读到 nice 或 good 时，试着换成更具体的感受。对照原诗逐字查引文，检查两边的引号、诗题和署名。', 'Sharpen a word about your reaction. Check every quotation, the title and the poet’s name.', 'edit'],
    ],
  },
  // TE-35 leaves the last SE cell blank. Portfolio and journal pages below are supporting references.
  {
    title: '自由创作和学年回顾', pages: 'TE-35、复习 38–41、350–355', genre: null, project: '我的年度作品和作者手记',
    model: 'The Last Crumb\nGrandma split the last cookie. I got the bigger half. I broke off a corner and slipped it onto her plate. She winked.\n\nAuthor’s Note\nI found this idea in my journal. My first note just said, “Grandma is kind.” Now you can see us sharing a cookie.\n\nI like the word “winked” because Grandma can say thank you without a sound. Next year I want to tell a whole story with no talking.',
    notice: '新作和手记之间空了一行。作者用早期记录和今天的一个动作作比较，最后给下一年留下了具体的挑战。',
    days: [
      ['翻翻自己的收藏', '回看一篇早期作品，想起日记或学习记录里的一个点子。挑出想继续写的事，决定写给谁、用诗、故事、信还是其他形式。', 'Recall an early piece and a journal idea. Pick a topic, a reader and a form for a new piece.', 'note', 'earlyWork'],
      ['写一篇自己选的作品', '给新作起个名字。想想读者读完后应该记住的一个画面、发现或想法，围绕它完成整篇短作。', 'Write and title your short piece in the form you chose. Give your reader something to remember.', 'write'],
      ['给作品做最后一次修改', '读给想象中的读者听。找一个讲得太快的地方补关键细节，或拿掉抢走注意力的一句。保留你最满意的一处。', 'Revise for your reader. Add one telling detail or cut a distraction and keep your favorite line.', 'revise'],
      ['另写作者手记', '留着新作，空一行写 Author’s Note。第一段把早期作品和今天的一个例子放在一起，说说变化。第二段说最得意的写法和下一年想试的事。', 'Below your piece, add a two-paragraph author’s note. Compare an early example with a new one, then name a strength and a goal.', 'write', 'earlyWork'],
      ['为作品集定稿', '分别读一遍作品和手记。确认手记里举的例子能在作品中找到，改好引号、拼写和句末标点。让两个标题各占一行。', 'Check your examples, headings and punctuation. Read the finished piece and note together for your portfolio.', 'edit'],
    ],
  },
]
