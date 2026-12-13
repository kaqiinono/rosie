import type { CourseWeek } from './types'

// TE-34. Of the teacher choices, weeks 23 and 27 use the news report and how-to essay.
export const year3c: CourseWeek[] = [
  {
    title: '听出广告里的理由', pages: '178–183、356–363', genre: 'persuasion', project: '给班会的一分钟提议',
    reading: '两段模拟广播 · One Class, Two Ideas',
    model: 'Ad A\nEverybody wants a shiny new pencil case. Get one for each desk! You do not want to be the only class without one.\n\nAd B\nDo you spend half of art time looking for a green pencil? Let’s sort our colored pencils into cups by color. We could spot the right color fast. At cleanup time we could see just where each pencil belongs.',
    notice: '一段广播让听众担心自己落后，另一段设想了找笔和收笔的场景。听一遍，看看自己记住了什么。',
    days: [
      ['听到的是什么理由', '先听广播，或读完把视线挪开。写出两段各想让同学做什么，哪段给出了能在教室里观察到的好处？', 'Note each request. Which ad gives a reason you could check in class? Explain.', 'note'],
      ['找一个班里的小需要', '从用品、规则、活动三类中各想一个新主意。选一项，用一句话向同学说出你希望大家做的具体改变。', 'Choose your own classroom idea. Open with a sentence saying what the class should do.', 'write'],
      ['让两个理由各有用处', '先想这个办法能省去哪种麻烦，再想谁还会得到什么帮助。把两个不同的理由接在主张后面。', 'Add two different reasons. Show how the change could help in a real classroom moment.', 'write'],
      ['经得起追问吗', '把自己当成还没同意的同学。找找 everyone、always 这样的词，换掉说得过满的地方，最后邀请大家试一次。', 'Replace any overstatement with a fair example. End by asking the class to try your idea.', 'revise'],
      ['带着停顿试播', '观点说完停一停，每个理由后也停一下。检查 because 开头的理由有没有说完整，邀请大家行动的结尾该用什么标点。', 'Check for complete sentences and end marks. Read your proposal as a short announcement.', 'edit'],
    ],
  },
  {
    title: '给谁写，才可能有改变', pages: '184–189', genre: 'persuasion', project: '给学校或社区的一封建议信',
    model: 'School need — a dry spot for wet umbrellas\nCommunity need — signs at the forks in the park trail\n\nReader — park manager\nOpinion — Our park needs signs where paths split.\nReason 1 — New visitors could find the pond.\nReason 2 — Walkers could choose the shorter way back.',
    notice: '“公园需要改进”太大。缩小到岔路口的指示牌，就能想到负责的人、受益的人和两个不同的用处。',
    days: [
      ['学校和社区两栏', '纸条分成 School 和 Community 两栏，每栏想两件给大家带来不便的小事。可以为想象中的学校或社区设计。', 'List two needs at school and two in a neighborhood. Pick one you can explain well.', 'note'],
      ['把问题改成办法', '想想哪一个变化能解决你选的问题，地点越具体越好。拿两种办法比一比，选出最容易让人听懂的一种。', 'Note two possible fixes. Choose one and say where it would be useful.', 'note'],
      ['选一位能做决定的人', '想想老师、图书管理员或公园管理员谁有能力安排这件事。记下职务和对方可能想知道的问题，用虚构称呼即可。', 'Name the reader by job. Write one question that person might ask about your idea.', 'note'],
      ['从两个人的角度想', '想象两个不同的人遇到这个麻烦，或同一个人在两种场合使用你的办法。每行写一个理由，别把同一个词换个说法算两次。', 'List two or three reasons. Match each one with a person or situation it could help.', 'note'],
      ['把主张写进正文', '先在信纸中间放下最重要的一句话。说出哪个地方需要什么变化，下周会在它前后添上信的其他部分。', 'Write one opinion sentence for the letter. Say exactly what should change and where.', 'write'],
    ],
  },
  {
    title: '把主张变成能回答的请求', pages: '190–204、16–19', genre: 'persuasion', project: '给学校或社区的一封建议信',
    model: 'Dear Park Manager:\n\nI often walk to the pond with my grandpa. I think we need signs at the two forks in the park trail.\n\nNew visitors could follow a duck sign to the pond. A sign for the short path would also help tired walkers. Last Sunday we went the long way by mistake.\n\nWould you try a sign at the first fork? Thank you for considering my idea.\n\nSincerely,\nJo',
    notice: '一条理由为新来的人着想，另一条来自走远路的经历。结尾只问能否先试一块牌子，收信人知道如何回应。',
    days: [
      ['让收信人认识你', '在原来的主张前加 Dear 和职务或虚构姓名，用冒号结束称呼。另起一段，写一句自己与这件事的关系，再接上原句。', 'Add a formal greeting and introduce yourself as someone who knows the problem. Keep your opinion.', 'write'],
      ['用事实托住理由', '在新段落里展开两条理由。给其中一条加一次观察，或用 could 说清一个可能发生的场景。', 'Develop your reasons in a middle paragraph. Add an observation or a possible example.', 'write'],
      ['问一件能动手做的事', '结尾另起一段。把第一个可行的小步骤写成礼貌的问句，再感谢对方读信。另起两行写结束语和昵称。', 'Ask for one specific first step. Thank the reader, add a closing and sign with a nickname.', 'write'],
      ['交换座位想一想', '请伙伴或自己扮演收信人。读完后写下你以为要做的事，再问一件仍不确定的事。和上周预测的问题比较。', 'As the reader, restate the request and ask one question the letter still leaves open.', 'note'],
      ['换一个词，改变语气', '在合适的段落回答昨天的问题。把命令改成 Could you 或 Would you 开头的请求，合并讲同一件事的碎句，删掉夸大的保证。', 'Answer the question in the letter. Make the request courteous and smooth out choppy sentences.', 'revise'],
    ],
  },
  {
    title: '让信件整齐，也让人愿意听', pages: '205–213、222–224、344–349', genre: 'persuasion', project: '给学校或社区的一封建议信',
    model: 'May 8, 2026\nPark Office\nWillow Park\n\nDear Park Manager:\n\nCould we try a trail sign near the big oak on Saturday? Our walking club could draw a sample map for you. Thank you for your time.\n\nSincerely,\nJo',
    notice: '这是信头和收尾的示例。日期中日和年之间用逗号，正式称呼后用冒号，结束语后用逗号。只在作品里模拟写信。',
    days: [
      ['补上信头', '把日期和收信单位分行写在原信最上方。单位可虚构，练习时省去住址。月份、机构专名和人名的首字母需要大写。', 'Add a date and a fictional office or school above the greeting. Leave out home addresses.', 'write'],
      ['沿着左边读信', '从信头向下看每一部分的起点。核对日期里的逗号、称呼后的冒号、段落间的空行、结束语后的逗号和署名。', 'Check the letter layout, commas, colon and signature. Proofread names and spelling.', 'edit'],
      ['把信变成短发言', '在纸条上只留主张、最有力的理由和一句请求。先抬头讲，再回来看稿，想想哪一个词值得重读。', 'Make three speaking notes. Practice the request aloud and mark one word to stress.', 'note'],
      ['同一问题可以有不同立场', '独立试写。班级读书时间该由老师选书，还是让每个人自由选？选一边，用一段话给出两个理由，最后回应一种担心。', 'Who should choose books for reading time, the teacher or each student? Give two reasons and address one worry.', 'note'],
      ['挑出能打动人的理由', '对比信和昨天的小段。选一句让人愿意考虑建议的话，说明它照顾到了谁的需要，再想一个能使另一篇更具体的例子。', 'Quote a strong reason from either piece. Explain whom it helps and suggest a detail for the other piece.', 'reflect'],
    ],
  },
  {
    title: '社会课里的校园新闻', pages: '164–167', genre: 'explanation', project: '校报记者的一则报道',
    reading: '模拟采访手记 · A Visit to Room 3',
    model: 'Reporter’s notebook\n\nTuesday, 9:05 a.m. — Mapmaker Jo Lane visited Room 3 at Brook School. Grade 3 is learning how people find their way around town.\n\nJo showed two maps of the same street. One showed every house. The other showed bus stops and bus numbers. Jo wore green socks.\n\nStudents made maps for visitors. They marked the school gate, the office and the library.\n\nJo said, “Think about who will use your map.”\n\nNext Monday — The class plans to put a visitor map by the gate.',
    notice: '新闻开头先交代要紧的事。材料里的袜子颜色和两张地图的不同，哪一个更能帮助读者了解这次来访？',
    days: [
      ['从手记找五个要点', '在模拟手记中找谁、做什么、何时、在哪里和为什么。把来访当天已经发生的事与下周的计划分开记。', 'List who, what, when, where and why. Label the future plan separately.', 'note'],
      ['最先告诉同学什么', '假设读者只能读到前两句。用自己的话说清谁、何时、到哪里、做了什么、为什么来，先不写活动中的小细节。', 'Write a news opening in one or two sentences. Tell who visited, when, where, what happened and why.', 'write'],
      ['让两张地图说明问题', '中间一段先写两张地图有何不同，再写学生做了什么。按手记准确引用地图绘制员的一句话，标明谁说的。', 'Report how the maps differed and what the students made. Include Jo’s exact words.', 'write'],
      ['区分已经做和打算做', '结尾另起一段，用 plans to 写未来安排。回看正文，去掉无关细节和没有材料支持的判断，给报道选一个短标题。', 'End with what the class plans to do. Cut distractions and choose a headline.', 'revise'],
      ['当一次事实编辑', '逐字对照采访手记，查活动日、时间、人名、地点和引语。过去发生的事用过去时，别把计划写成已经实现。', 'Verify the names, time, quotation and verb tenses. Read the final news report.', 'edit'],
    ],
  },
  {
    title: '用三、二、一读一篇知识短文', pages: '246–251、344–349、264–266', genre: 'response', project: '给好奇同学的知识书评',
    reading: '课内原创读物 · The Secret of a Cube 与独立试写短文',
    model: 'The Secret of a Cube\nby the Shape Club\n\nA cube has six flat faces. Each face is a square. The line where two faces meet is an edge. A cube has twelve edges. A corner where edges meet is called a vertex. There are eight vertices on a cube.\n\nTry counting the edges on one face at a time. Make four marks for each of the six faces. You end up with twenty-four marks! You counted each edge twice because it belongs to two faces. At each corner, three faces meet. Even the corners are shared.\n\nFor the last day — A Shape That Rolls\nA cylinder has two flat, round ends and a curved side. A soup can is shaped like a cylinder. Set it on a flat end and it can stand still. Lay it on its side and give it a push. Now it can roll.',
    notice: '前四天读第一篇。把主要事实和令你意外的细节分开，留一个文中还没回答的问题。最后一天再用第二篇独立练习。',
    days: [
      ['三条事实，两处惊奇，一个问题', '第一遍读正方体的面、棱、顶点。再看为什么会数重。分三行记下三条事实、两个意外发现和一个还想知道的问题。', 'Make a 3-2-1 chart for the cube text. List three facts, two surprises and one question.', 'note'],
      ['让读者先认识这篇读物', '写出短文题名和团体署名，用自己的话介绍主题和三条主要事实。把相关的短句连起来，保留准确的数量。', 'Introduce the title and author. Explain three key facts in your own words.', 'write'],
      ['惊奇也要说出原因', '另起一段，说哪两个细节让你意外，选一个解释你起初怎么想。最后再空一行，用真正想追问的问题结尾。', 'Explain two surprising details and your reaction. End in a new paragraph with one open question.', 'write'],
      ['给同学讲一遍', '查一查 face 和 faces、vertex 和 vertices 的单复数，再核对三个数字。试着只看标题讲出最意外的发现，补清原文和自己想法的界线。', 'Check facts, plurals and punctuation. Make your own reaction clear and present the review aloud.', 'edit'],
      ['独立回应另一篇', '只读第二篇《A Shape That Rolls》。在纸条里写一段新回应，交代主题、两条有用的事实和读完还想问的一个问题。', 'Respond to “A Shape That Rolls” in a fresh paragraph. Give the topic, two facts and a question.', 'note'],
    ],
  },
  {
    title: '如果熟悉的东西忽然开口', pages: '270–276、280–281', genre: 'creative', project: '我走进了一件怪事',
    model: 'At midnight my slippers climbed onto my bed. “Wake up!” squeaked the left one. “The floor is turning into a lake!”\n\nI tossed down a pillow. It sank. The slippers floated in two slow circles.\n\n“Can you carry me?” I asked.\n\n“Get in!” they called.\n\nI put one foot in each slipper and paddled with a ruler until I reached the light switch.\n\nClick. The lake was gone. A very small fish was asleep in my sock.',
    notice: '拖鞋在水上打转，给后面划水的办法埋了线索。结尾只留下小鱼，让人继续想象。',
    days: [
      ['把时间和地点配成一对', '写两个熟悉的地方、两个特别的时间，换着搭配。让自己当主角，再挑一件会说话的物品，想想它急着告诉你什么。', 'Pair a place with a time. Note a talking object, its warning and the problem you face.', 'note'],
      ['从第一处不对劲写起', '用 I 讲故事。开头交代时间地点，写出物品平时绝不会做的动作。让它说一句让人不得不听下去的话。', 'Open in the first person. Set the scene and let the object speak in quotation marks.', 'write'],
      ['一次没成功的尝试', '换一段，写你想做什么和第一次为什么没能做到。让物品显出一种特别本领，给后面的办法留条线索。', 'Show a first attempt that fails. Drop a clue about something the object can do.', 'write'],
      ['让主角想出办法', '把线索变成行动。写你怎样利用物品的特点解决问题。换人说话时另起一段，用一两句对话推动行动。', 'Use the clue to solve the problem. Include a short exchange between you and the object.', 'write'],
      ['留下一件小证物', '故事回到日常了吗？最后一段先写难题解决后的变化，再留下一点声音、痕迹或物件，暗示这件怪事真的发生过。', 'Show what changed after the solution. Finish with one small trace of the adventure.', 'write'],
    ],
  },
  {
    title: '让故事经得起一次排演', pages: '277、16–19、278–279', genre: 'creative', project: '我走进了一件怪事',
    model: 'Characters — Jo, Left Slipper, Right Slipper\nSetting — A bedroom at midnight\n\nJo: My pillow sank!\n(Left Slipper spins in a circle.)\nLeft Slipper: Try us!\nRight Slipper: One foot at a time!\n(Jo reaches for a ruler.)',
    notice: '小剧本把说话者放在行首，动作用括号包起来。排演能发现，故事里有没有人物忽然到了另一个地方，却没写怎样过去。',
    days: [
      ['请听众重讲难题', '请伙伴说说故事里出了什么事、谁解决的，也可以自己读后复述。写下听众想再看清楚的一个瞬间。', 'Retell the problem and solution in two lines. Ask about one moment that needs more detail.', 'note'],
      ['在转折处补一个动作', '找到读者提出问题的地方。在原来的故事里补写一个具体动作或反应，让第一次尝试和最后的办法连得起来。', 'Write a missing action into your story. Show how it leads to the next event.', 'write'],
      ['谁在说话，谁在动', '逐个找出 it、they 和 them。两个角色都可能对得上时，改用角色名。再把一个 moved 换成更符合物品特点的动作。', 'Clear up a confusing pronoun. Choose a lively verb that fits the object.', 'revise'],
      ['把一小幕搬上台', '在纸条里把关键场景改成短剧。列角色和地点，再写三句台词，动作放在括号里。想保留故事形式也可以写三句朗读提示。', 'Draft a tiny scene with speaker names and a stage direction, or make three performance notes.', 'note'],
      ['从排演回到小说', '照纸条演一遍，再回到原故事。补齐漏掉的动作。正文里直接说的话要用引号，检查换人分段、感叹号和拼写。', 'Use the rehearsal to fix your story. Check dialogue, paragraph breaks, punctuation and spelling.', 'edit'],
    ],
  },
  {
    title: '写一篇能照着做的说明', pages: '170–171', genre: 'explanation', project: '教朋友玩一个纸笔游戏',
    model: 'Try Mirror Monsters with a friend. You will draw one monster together.\n\nYou need a sheet of paper and two pencils.\n\nFirst, fold the paper in half and open it flat. Draw half a monster on the left, right up to the fold. Next, pass the paper to your friend. Your friend draws the other half on the right to match yours.\n\nGive your monster a name. Do the two sides look like twins?',
    notice: '开头交代游戏成果，第二段列材料。步骤里明确说出什么时候换人，结尾提供了判断是否完成的办法。',
    days: [
      ['先在脑中玩一局', '选一个熟悉或自己设计的纸笔游戏。想不出时，可以设计两人轮流给怪物添五官的游戏。列人数、用品、动作和结束条件。', 'Choose a paper game. List players, supplies, turns and the stopping rule.', 'note'],
      ['为第一次玩的朋友开场', '给游戏起名，告诉读者玩完会得到什么或怎样才算赢。另起一小段，列出每人要准备的东西和数量。', 'Introduce the game and its goal. Add a short paragraph naming the supplies and amounts.', 'write'],
      ['一步只交代一个动作', '在新段落里从准备写到轮流进行。用 Fold、Draw、Pass 等动词开头。换人时直接写明谁动手，避免两个 you 指不同的人。', 'Write the steps in order. Tell each player what to do and when to switch.', 'write'],
      ['写清怎样结束', '补上什么时候停、怎样看结果。然后假装第一次玩，照文字一步步试，在哪儿不知道怎么办，就在那里补一句。', 'Add the ending rule and a final tip. Follow your own directions and fill in a missing step.', 'revise'],
      ['替读者检查每个指代', '逐个找出 it 或 them，确认读者知道该传纸还是传笔。检查动词开头的指令和并列句标点，再完整读一局。', 'Check pronouns, command sentences and punctuation. Read the directions from setup to finish.', 'edit'],
    ],
  },
]
