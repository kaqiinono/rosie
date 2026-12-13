import type { CourseWeek } from './types'

// Original classroom texts. Bylines, records, measurements and quotations in
// the practice files are fictional. Card labels are local source identifiers.
const seedArticle = 'Seeds on the Move\nby Fern Lee\n\nA plant cannot walk to a new patch of ground. Its seeds, however, can travel. Away from the parent plant, a seed may find more space and light to grow.\n\nSome seeds travel through the air. A dandelion seed hangs under a tuft of fine hairs. A puff of wind can lift this tiny parachute and carry the seed across a path.\n\nOther seeds get a ride on the outside of an animal. The little hooks on a burr catch on a passing dog’s fur. When the dog rubs against a fence, the burr may come off far from where it started.\n\nA bird may carry seeds on the inside. It eats a juicy berry and flies off. Some seeds pass through the bird and land in a new place in its droppings. A meal for the bird can be a ride for a seed.'

const sourceCards = 'Card A · Mina Cho · “A Crowded Return Slot” · Library diary · March 4\nAt lunch I found our book cart full. I had to lift the top book to read the label on the one below. Five books slid to the floor. I wanted a way to stand the books up and keep the labels in sight.\n\nCard B · Ravi Bell · “The First Book Fins” · Design club notebook · March 8\nMina folded stiff card into a row of triangles. We taped the bottoms to an empty cart shelf and stood one thin book between each pair of triangles. The books stayed upright. Thick books crushed the folds. Mina tried separate triangles with wider gaps. She called them book fins.\n\nCard C · Ana Cruz · “Two Cart Trials” · Library record · March 15\nOn Monday I sorted twelve books from a flat pile in six minutes. On Tuesday I sorted the same books from the new wide fins in four minutes. No books fell in either trial. I already knew the books on Tuesday. We have not tried a full cart yet.'

// Write Source G4 (2012), TE-35. Week 36 has no assigned student pages.
// The portfolio and journal pages there are review references.
export const year4d: CourseWeek[] = [
  {
    title: '从一个问题找到有用的资料', pages: '308–320、321–324', genre: 'research', project: '种子旅行指南摘要',
    reading: '模拟检索结果 · 选出能解释种子怎样离开的材料',
    model: 'Library index: Plants → Seeds → Seed travel. See also Fruit, Wind, Animals.\n\nShop sign: Buy our flying seeds! Every seed lands in the perfect spot. Order today!\n\nScience shelf · Classroom nature article\n\n' + seedArticle,
    notice: '索引帮你找到主题，广告想让你购买，科普短文解释了过程。对广告里 every 这样的保证，要找证据再决定能不能采用。',
    days: [
      ['缩小搜索范围', 'plants 可以找到花、叶、根等许多资料。把问题缩小到种子怎样离开原处。从索引中再选一条线索，想两组检索词。', 'Write a focused question about seed travel and two search phrases using different index clues.', 'note'],
      ['谁写的，为什么写', '比较商品广告和科普短文。分别判断它们想让你做什么。用文章里的一个例子判断，广告能否保证每颗种子都找到好地方。', 'Compare the two purposes. Name the source you would use and one claim you cannot confirm.', 'note'],
      ['给资料做名片', '记下真正要概括的文章标题、署名和材料类型。想追问作者时，用 How 或 What 提出文中没有直接回答的问题。', 'Record the title, author and kind of source. Write an interview question that goes beyond the article.', 'note'],
      ['第二遍只记关键词', '给后三段各留一行。用很短的词组记乘什么走、什么结构或动作帮了忙、可能停在哪里。别抄整个句子。', 'Make three rows of notes. Match each seed or fruit to a carrier and a detail that explains the ride.', 'note'],
      ['给摘要定中心', '比较三种旅行方式的共同点。第一句要能罩住所有例子，可以用 In 加篇名和作者引出主旨。把它放在正文开头。', 'Start your summary with the article title, the writer and an idea that covers all three journeys.', 'write'],
    ],
  },
  {
    title: '合上材料也能讲明白', pages: '321–324', genre: 'research', project: '种子旅行指南摘要',
    reading: '摘要原文 · Seeds on the Move',
    model: seedArticle,
    notice: '第二、三、四段写了三种旅行方式。想想哪些例子可以合在一起，哪些细节一删就看不懂种子是怎样移动的。',
    days: [
      ['试着只讲给同学听', '回看上周的主题句。暂时移开视线，用自己的话说一遍。把最容易漏掉的两种动物搭车方式并排记下来。', 'Without copying, contrast a ride on fur with a ride inside a bird. Choose an order for your summary.', 'note'],
      ['压缩第一段例子', '保留已经写好的中心句。接着用一句说明风怎样带走种子。蒲公英像降落伞的比喻可以换成简短的结构说明。', 'Keep your opening. Add one sentence explaining what helps a dandelion seed travel by air.', 'write'],
      ['一类里面还有区别', '用 also 引出动物。接着用 while 或另一句区分两种搭车办法。最后回到种子离开原地可能得到的好处。', 'Add both animal rides and a closing point about space or light. Keep the summary in one paragraph.', 'write'],
      ['小词也会改变事实', '原文中的 may 和 some 留出了例外。把摘要里的 always、all 或 will 与原意对照。保留有用的限制，删掉重复场景。', 'Correct any overstatement. Combine related ideas and cut an example that repeats the same point.', 'revise'],
      ['核清出处和句子', '核对作者姓名、标题、burr 和 fur 的拼写。把主题句和末句连起来读，再逐句检查中间部分的逗号和句号。', 'Verify the byline and title. Check spellings and punctuation, then read your paragraph for a clear main idea.', 'edit'],
    ],
  },
  {
    title: '把三个研究问题变成提纲', pages: '329–336、375–380', genre: 'research', project: '图书车上的小发明',
    reading: '模拟研究资料 · 图书馆日记、设计笔记与试用记录',
    model: sourceCards,
    notice: '这是虚构的课堂研究案例。三张卡分别记录麻烦、设计变化和试用结果。A、B、C 是材料编号。日期和数字都可以从卡片找回。',
    days: [
      ['给研究划个范围', '图书馆太大，一个三角形又太小。把研究对象定在图书车的 book fins 上，围绕难题、设计经过和试用效果各提一问。', 'Write three research questions about the book fins. Match each question to a card that could help.', 'note'],
      ['把问题和证据对上', '用三行整理卡片，每行先写问题关键词，再记两条事实和来源字母。没有答案的格子可以留问号。', 'Make a three-row grid. Record two facts for each question with A, B or C beside each fact.', 'note'],
      ['一张卡只讲一件事', '把试用记录分成“测到了什么”和“还不知道什么”两栏。保留数字和单位，另记三个作者、材料标题、类型和日期，供文末使用。', 'Separate results from limits in two columns. Save source details for all three cards under your notes.', 'note'],
      ['能被证据托住的观点', '中心句要写出发明和你最想说明的一点。只试过两次就说永远更快太绝对。可以强调书怎样摆，或这一次有什么变化。', 'Draft a thesis for a classroom case report. Name the invention and make one claim the records support.', 'write'],
      ['给主体搭三层提纲', '把正文里的中心句先留着。纸条上用三个完整主题句分别回答研究问题，每句下方放一条证据和出处。', 'Outline the problem, redesign and trial in three topic sentences. Attach a supporting detail and card label to each.', 'note'],
    ],
  },
  {
    title: '把笔记写成有出处的报告', pages: '337–346、39–42', genre: 'research', project: '图书车上的小发明',
    reading: '报告资料 · Book Fins 三份原始记录与引用示例',
    model: sourceCards + '\n\nExample of a paraphrase: When Cho tried to check a hidden label, five books slipped off the cart (Cho).\n\nExample of a short quotation: The first design had a weakness. “Thick books crushed the folds” (Bell).',
    notice: '两种写法都标明出处。转述可以重组句子，直接引用要把原话放在引号内。这些卡片没有页码，括号内用作者姓氏。',
    days: [
      ['先把难题摆出来', '让读者想象书标被遮住的情形，在原有中心句前补一两句引入语，说明是课堂案例。另起一段用 A 卡的证据讲清问题。', 'Build an introduction around your thesis. Add a problem paragraph in your own words and credit Cho.', 'write'],
      ['说清第一次为何不行', 'B 卡里有两次设计。按尝试、受阻、改进的次序铺开。用主动句让读者看清谁改变了间距，并用姓氏注明资料来源。', 'Explain how the first fins worked, what went wrong and what Mina changed. Credit Bell after the evidence.', 'write'],
      ['把试用结果放到同一把尺子上', '把同样十二本书、两次用时放在一个段落里。再照实交代第二天的优势和还没试过的条件，给 C 卡标出处。', 'Compare the two trials with numbers and units. Cite Cruz and explain why one quick trial leaves a question open.', 'write'],
      ['收束发现，列出来源', '结尾回应中心句，提出下一次能怎样试。空一行写 Works Cited，按 Bell、Cho、Cruz 排列用到的记录。每条写姓、名、标题、类型、日期。', 'End with a finding and a possible next trial. Append an alphabetical Works Cited list using the details on the cards.', 'write'],
      ['当一回挑剔的读者', '请同伴或自己追问“怎么知道的”。从结论倒查证据，把跳着讲的改进过程接好，删去不能由三张卡证明的断言。', 'Trace one claim back to its source. Clarify a missing link, soften an unsupported claim and check paragraph order.', 'revise'],
    ],
  },
  {
    title: '核对报告，准备图文展示', pages: '347–350、351–355', genre: 'research', project: '图书车上的小发明',
    reading: '校对所需记录与展示提示卡',
    model: sourceCards + '\n\nSample slide plan\nTitle: Flat or Standing?\nPicture: Two stacks of twelve small book symbols, one flat and one upright.\nCaption: Six minutes on Monday, four on Tuesday (Cruz).\nSpoken note: The sorter already knew the books on Tuesday.',
    notice: '示例把画面、说明和要说的话分开。资料里的限制条件也要让观众听到。展示计划放在纸条上，正文保留完整报告。',
    days: [
      ['让每个姓氏都找得到家', '按正文出现顺序找括号里的姓氏，再到文末逐个核对。直接引用逐字对照，改写也要标明来源。没有的资料不要自行补出。', 'Match every citation to a Works Cited entry. Check quoted words and correct missing or unused credits.', 'edit'],
      ['数字和标点分两轮', '先核对星期、数量和分钟。再看括号与句号的位置，如 It took four minutes (Cruz). 比较两次结果时，两个完整句子可以用分号连接。', 'Verify quantities, units and dates. Check parentheses and sentence endings in the comparison.', 'edit'],
      ['题目和版面带路', '取一个点明小发明与研究问题的标题。检查首段、三段主体、结尾和文末资料是否一眼能分开。将含糊的 was changed 改成谁改了什么。', 'Add a clear report title. Separate the sections and make the designer’s actions easy to follow.', 'revise'],
      ['把证据分成三个画面', '在单独纸条上规划三张展示页。每页只留一个要点，配一幅可以画出来的图和一句短说明。数字旁仍需署来源。', 'Storyboard three slides for the problem, design and trial. Give each a picture idea and a short caption with credit.', 'note'],
      ['从画面回看定稿', '按三张图的顺序口头讲一遍，再读报告。检查图上的事实在正文里有没有交代，局限是否仍在，最后逐行校对资料表。', 'Proofread the full report against the storyboard and cards. Keep the trial limit and final source list in the manuscript.', 'edit'],
    ],
  },
  {
    title: '把说明文章讲给一屋子人听', pages: '361–366', genre: 'explanation', project: '请跟着我做一遍',
    model: 'Can a sheet of paper stand up all by itself? Watch this. (Hold up a sheet.)\n\nFirst, fold the paper in half like a greeting card. Press the fold flat with your thumb. (Show the crease.)\n\nNow open the card a little. Set the two short edges on the table so the fold points up. From the side, it looks like a tent.\n\nHands off! You have just made a sign that can stand on its own. What would you write on yours?',
    notice: '听众先听到挑战，再看到示范。括号提示演讲者做什么。最后的问题又回到了起初那张站立的纸。',
    days: [
      ['选一件能当场示范的事', '可以把以前写过的说明改成讲稿，也可以选一件会做的小事，比如让纸站起来。列出听众、材料和坐在后排也得看清的动作。', 'Choose a skill to demonstrate. List the audience, materials and one move everyone must see.', 'note'],
      ['先让耳朵感到好奇', '听众看不到文章标题。用问题、简短挑战或一件道具吸引注意，接着讲清演示结束时大家会做什么。', 'Write the exact words of your opening. Hook the audience and promise a visible result.', 'write'],
      ['手慢一点，话短一点', '把每个大动作分开写。说完一步，再用括号提醒自己展示哪个部位。听众跟不上的地方加一个暂停。', 'Add the steps in speaking order. Include two action cues and a pause for the audience to catch up.', 'write'],
      ['结尾回到开场', '用一句话点出完成的标志，回应开头的挑战。站起来试讲，发现一口气说不完的地方就拆开。', 'Write a closing that answers the opening. Rehearse and divide any line that is hard to say in one breath.', 'revise'],
      ['用提示卡抬起头', '在纸条上把中间步骤缩成关键词，保留首尾关键句。照提示试讲一次。抬头、音量、道具位置，选一项写下下次怎么改。', 'Make a cue card, give your talk to a listener or a mirror and record one delivery change for next time.', 'reflect'],
    ],
  },
  {
    title: '把一个熟悉的人写成自由诗', pages: '299–307、361–366', genre: 'creative', project: '一听就知道是谁',
    model: 'Aunt June at the Door\n\nBefore I see her\nI hear her keys,\na pocketful of bells.\n\nBefore I see her\nI smell the rain\nthat rode home on her coat.\n\nThen two cold hands\ncover my eyes.\n“Guess who?”\n\nAs if I need to.',
    notice: '两节都从还没看见她写起。钥匙声、雨味、冰凉的手一一出现，最后独占一行的回答让人听出亲近。',
    days: [
      ['只凭声音能认出来吗', '想一位熟悉的人。暂时不写姓名和长相，搜集三个辨认得出的细节，可以是脚步声、衣料的触感或常挂在嘴边的话。', 'List three sensory clues to a person you know. Add a phrase that person often says.', 'note'],
      ['让一句话回来两次', '选一个会重复出现的短语。每次回到这个短语时就给读者一个新线索。自由诗的行可以长短不同，不必强求押韵。', 'Write two short stanzas. Repeat an opening phrase and bring in a different clue each time.', 'write'],
      ['声音也能画画', '试试让钥匙 jingle 或鞋底 squeak，再把一样东西比作另一件东西。加上一个动作或原话，让读者发现你们的关系。', 'Add a sound word and a comparison. Finish with a gesture or a line of speech that shows your connection.', 'write'],
      ['同一个人，另一种节奏', '在纸条上试写两行。可以先长后短，让行尾押韵，长行读出五个重拍，短行两个。也可以用 I’m from 开头写两行共同回忆。和原诗比一比，哪种节奏更像这个人？', 'Try two rhyming lines with five beats and then two, or two “I’m from” lines. Compare with your draft. Which rhythm fits better?', 'note'],
      ['在哪里停一拍', '回到自由诗。把一个值得多停一拍的词移到行尾，读两次听效果。检查分节和引号，选个标题，按自己的节奏朗诵。', 'Adjust a line break, proofread names and speech marks, and title the poem. Perform it with deliberate pauses.', 'edit'],
    ],
  },
  {
    title: '诗的样子、用词和意思', pages: '268–271、272–273', genre: 'response', project: '三行诗里的大世界',
    reading: '原创英语俳句 · After the Rain',
    model: 'After the Rain\n\nA small muddy pond\nholds the whole sky in its hands.\nOne frog breaks the moon.',
    notice: '这是按英语课堂常用的五、七、五音节写的三行短诗。先想象水面平静时的倒影，再想象青蛙碰到水面以后发生的变化。',
    days: [
      ['轻拍音节读三遍', '第一遍看画面，第二遍轻拍音节，第三遍听语气从哪儿变了。标题单独放着，不计入诗行。', 'Note the form, the syllable count for each line and the moment when the picture changes.', 'note'],
      ['开头写清形式和题材', '写给没读过这首诗的同学。第一段点出篇名、haiku 和描写对象，再用一句告诉他三行怎样排列。', 'Introduce the poem by title, form and subject. Explain the pattern of its three lines.', 'write'],
      ['让原词为你作证', '另起一段，挑一个出人意料的词或短语，加引号准确引出。比如想想池塘为什么会有手，或青蛙怎么能打碎月亮。', 'Quote a short phrase exactly. Explain the picture it creates and why that word surprised you.', 'write'],
      ['从画面走到意思', '重读 small 和 whole。结尾说说你从大小对比或动静变化中读到了什么，再联系一个词说明这种读法从何而来。', 'Close with your reading of the poem’s main idea. Link it to a contrast or a change in the last line.', 'revise'],
      ['按一道诗评题检查', '把形式、用词、意思分别指给自己看。对照原诗检查引文，确认读者能分清哪些是诗人的话，哪些是你的理解。', 'Check that the review covers form, language and meaning. Verify the title, quotation and end punctuation.', 'edit'],
    ],
  },
  {
    title: '自由选题和学年回望', pages: 'TE-35、复习 47–49、367–374', genre: null, project: '我的年度作品集后记',
    model: 'A Tiny New Piece\n\nAt the top of the slide I could see the whole park. At the bottom I could see only my brother, holding both thumbs up.\n\nA Note from the Writer\n\nIn September I might have written, “The ride was fun.” Now I want the reader to see my brother’s hands. I tried that in my new piece.\n\nMy journal helped me make the change. I used to save only the big events. One day I wrote down the sound of a zipper catching on my coat. That tiny sound brought back a whole morning.\n\nNext year I want to give two characters different voices. I’ll start by writing an argument without saying who is speaking.',
    notice: '前面是一篇自选小作，后记里比较新旧写法，找出日记怎样帮上了忙。最后把愿望变成下一次可以尝试的练习。',
    days: [
      ['翻到早期的一页', '回看一篇早期作品或记得的一句话，再想一篇近作和一张日记纸条。摘出早期一句话，写下现在最想尝试的变化。', 'Save an early line and a recent detail from a draft or journal. Name one way your writing has changed.', 'note', 'earlyWork'],
      ['自选一件小作品', '题材和体裁由你决定。用一段故事、一首短诗、一段描写或几句有理由的主张，展示昨天发现的变化。给它一个小标题。', 'Write and title a short piece in a form you choose. Try the craft move you noticed yesterday.', 'write'],
      ['在作品下面写后记', '保留自选作品，空行写 A Note from the Writer。第一段引用早期的一句话，再指向新作中的一处用词、安排或动作，说明效果有何不同。', 'Append a writer’s note. Compare an early line with one in your new piece and explain the difference for a reader.', 'write'],
      ['找到变化的原因', '再写一段，讲一次记纸条、听建议或改稿怎样帮你进步。另起结尾段，给下一年的自己布置一个可以动笔的小挑战。', 'Describe one habit or revision that helped you improve. End with a specific writing experiment for next year.', 'write'],
      ['为下一次翻阅整理好', '从后记回到小作品，核对你谈到的变化在文中看得见。检查两部分的标题、引用和分段。最后读给未来的自己听。', 'Check the evidence for your reflection. Proofread both sections, read aloud and save them together in your portfolio.', 'edit'],
    ],
  },
]
