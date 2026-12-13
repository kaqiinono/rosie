import type { CourseWeek } from './types'

// Write Source G4 (2012), TE-32. The opening activities are on TE-64 in
// this copy. Page 76, listed in the timetable, introduces narrative goals.
export const year4a: CourseWeek[] = [
  {
    title: '从一个点子到一封信', pages: 'TE-64、3–8', genre: 'explanation', project: '给新笔友的写作小窍门',
    model: 'Dear Kit,\n\nI heard you sometimes get stuck on the first line. So do I! I start in the middle. Yesterday I wrote about a puddle inside my shoe. Then I went back and explained where all that water came from.\n\nWhich part do you write first?\n\nYour friend,\nBee',
    notice: 'Bee 先说遇到的困难，接着用鞋里的小水洼解释自己的办法。写完中间再回头补开头，也能写成一封顺畅的信。',
    days: [
      ['笔友卡在哪一步', '想象一位笔友正在找题材、写初稿或改句子，遇到一个麻烦。回忆自己怎样过这一关。', 'Name one writing problem and a trick that helps you.', 'note'],
      ['先开口打招呼', '把写信当成对话。用昵称称呼笔友，接着点出共同的困难，让对方知道你理解他。', 'Greet your pen pal and describe the moment when you get stuck.', 'write'],
      ['把办法演给人看', '用一次小经历演示你怎样做。“我列清单”后面可以接清单里的两个点子。', 'Explain your trick. Show it in action with a real or imagined example.', 'write'],
      ['从结尾回到开头', '试着从结尾往前找，例子能说明办法吗？办法能解决最初的困难吗？在落款前给笔友留一个可回答的问题。', 'Make the example fit the problem. Add a question, a closing and a nickname.', 'revise'],
      ['读作一封来信', '读到称呼和结束语时停一下，看看逗号是否到位。检查单独的 I 和问句，收进自己的作品集。', 'Proofread the greeting, I, the question and the sign-off. Read the letter aloud.', 'edit'],
    ],
  },
  {
    title: '从日记里找一门手艺', pages: '367–374、9–18', genre: 'explanation', project: '我会教你做这件事',
    model: 'How to Make a Shadow Dog\n\nMy dog lives on a wall. You can make one too. Find a lamp that shines on a blank wall.\n\nHold one hand between the lamp and the wall. Turn your hand sideways with your fingers together and your thumb sticking up. Your thumb makes an ear.\n\nNow move your little finger down and up. See that mouth open? Your dog is ready to bark!',
    notice: '中间一段把手的位置、动作和墙上出现的形状放在一起。读者做到一半就能知道自己有没有跟上。',
    days: [
      ['日记留住心情', '想一件你喜欢做、也能教给别人的小事。比如用手摆影子、画一棵树或编手指游戏。写上星期和那天最好玩的瞬间。', 'Write a dated journal entry about something you enjoy doing. How did it feel?', 'note'],
      ['学习记录留住方法', '换成学习记录的口气。把昨天的小事拆成准备、关键动作和做完的样子。用箭头排出先后顺序。', 'Make a learning log. List what you need and the steps in order. Star the tricky part.', 'note'],
      ['给初学者开个头', '想象读者从没试过。第一段让人知道能做出什么、要准备什么。第二段从第一步开始，用动作词带路。', 'Introduce the activity and what to gather. Start a new paragraph with the first steps.', 'write'],
      ['在难处慢一点', '把最难的一步分成两个小动作，交代手或物品的位置。继续写完余下步骤和成功的标志。', 'Break the tricky step into smaller moves. Finish the directions and show how to tell it worked.', 'write'],
      ['照着文字试一遍', '假装只知道稿子告诉你的事。若有东西突然出现，就回到开头补上。检查句号，给初稿取一个说明成果的标题。', 'Walk through your directions. Supply a missing detail, check the stops and add a title.', 'revise'],
    ],
  },
  {
    title: '用标准读稿，听懂建议', pages: '19–20、31–38、357–360、39–42', genre: 'explanation', project: '我会教你做这件事',
    model: 'Reader: I could see the ear, but my dog had two mouths. Which fingers should stay together?\n\nWriter: I need to explain what the other fingers do.\n\nNew line: Keep the top three fingers pressed together while your little finger moves up and down.',
    notice: '小读者说出了哪个动作成功、哪一步出了岔子。作者抓住问题，在原来的动作旁补了一句。',
    days: [
      ['给自己一张评价单', '重读上周全文。用两个标准看稿子，材料齐不齐，步骤顺不顺。每项写“清楚”或“还需补充”，并举出文中的证据。', 'Rate your details and order as clear or needs work. Give one example for each.', 'note'],
      ['换到听众的座位', '把说明慢慢读出声。请家人复述，或自己合上稿子复述。先听完，再用自己的话确认对方卡在哪里。', 'Write what a listener could do and one question a beginner might still ask.', 'note'],
      ['把问题送回原处', '找到引出疑问的那一步。可以在动作前加方向，在动作后补一个读者应该看到的变化。', 'Answer the question inside the right step. Add a sentence about what the reader should see.', 'write'],
      ['让步骤连起来', '每句都用 Then 会像在点名。试试用 When 引出上一步的结果，再接下一步动作。读一遍，检查有没有颠倒顺序。', 'Link two steps with a time clue. Cut one needless repetition or clarify a jump.', 'revise'],
      ['交给下一位小师傅', '把指令单独读出来，确认每条都有动作。核对材料的拼写和句末标点，再看看标题能否帮助新手找到这篇说明。', 'Check the action words, supply names and end marks. Give your finished guide a final read.', 'edit'],
    ],
  },
  {
    title: '从六个角度打磨一个瞬间', pages: '21–30', genre: 'narrative', project: '安静被打破的那一秒',
    model: 'Our class was taking a spelling quiz. Even the clock seemed to be holding its breath. Then my desk started to sing.\n\nI lifted the lid. There, under my notebook, was a birthday card playing a tinny little tune. I sat on it.\n\nThe singing stopped. The giggles didn’t.',
    notice: '时钟屏息写出安静，桌子唱歌带来变化。结尾连用两个短句，歌声停了，笑声还在继续。',
    days: [
      ['内容有一个中心', '选一个安静突然被打破的真实或想象的时刻。列出变安静的原因、突然的声音和一点反应。把旁枝先留在纸条上。', 'Plan one quiet moment, the sound that breaks it and a reaction. Leave out a side story.', 'note'],
      ['组织有先有后', '用一两句建立安静的场景，再写意外。想想读者应该先听见声音，还是先知道它从哪儿来。', 'Set the scene and let the sound interrupt it. Reveal its source when you are ready.', 'write'],
      ['一听就知道是你', '把当时冒出的念头或下意识的动作写进去。试试用平常给朋友讲这件事的语气收尾。', 'Show your reaction and finish the story in the voice you would use with a friend.', 'write'],
      ['用词和节奏一起改', '读出 loud noise，再读 clatter 或 squeak。选一个贴切的词。用较长的句子铺垫，短句让意外落地。', 'Name the sound precisely. Change a sentence length to speed up or slow down the moment.', 'revise'],
      ['规范让人读得顺', '两个完整意思挤在一起时，先找它们各自的动作，再决定在哪儿断句。核对句首大写和常用词拼写。', 'Separate any run-ons. Check capitals and spelling, then read your ending with a pause.', 'edit'],
    ],
  },
  {
    title: '把短文压成一个段落', pages: '439–449', genre: 'explanation', project: '一张桌子怎样帮了全班',
    reading: '阅读材料 · The Spare Parts Table',
    model: 'At the end of art class, Room Six used to throw away lots of tiny scraps. A strip of shiny paper seemed too small for a poster. A blue button had no partner. By Friday the bin was full.\n\nOne Monday the children set up a spare parts table by the door. They put out three trays for paper, cloth and buttons. Before throwing a clean scrap away, an artist could leave it in a tray. Anyone could take a piece for a new project.\n\nThat week a silver strip became a river on a map. A lone button became a whale’s eye. On Friday there was still room in the bin.',
    notice: '“纸条变河流”和“纽扣变眼睛”都在说明边角料可以再利用。摘要可以用一句话概括这两个例子。',
    days: [
      ['读两遍，找变化', '第一遍读懂发生了什么。第二遍比较两个星期五，找出班里做的哪一件事带来了变化。', 'Note the problem, the class plan and the change by Friday in your own words.', 'note'],
      ['主题句管全段', '只说 Room Six 有一张桌子，读者还不知道它的用途。用主题句把办法和要解决的事连起来。', 'Begin a summary paragraph with the class, its new idea and the problem it solved.', 'write'],
      ['挑能说明办法的细节', '摘要要让没读过原文的人也懂。先合上原文说出同学怎样留下材料、怎样取用，再写进同一段。', 'Add two sentences explaining how the table worked. Choose one example if it helps.', 'write'],
      ['用结果收尾', '看看开头提出了什么问题。用第二个星期五的证据回应它，删掉自己的好恶和重复例子。', 'Close with the result. Remove opinions and any repeated examples.', 'revise'],
      ['原意和原句分开看', '对读原文，检查有没有把“垃圾桶没装满”写成“一点垃圾都没有”。再看哪些长串原话可以换成自己的说法。', 'Check each fact against the article. Rephrase copied lines and proofread the single paragraph.', 'edit'],
    ],
  },
  {
    title: '用几种感官写一个地方', pages: '51–54', genre: 'description', project: '我常停下来的地方',
    model: 'My favorite stop on the way home is the bakery window. Behind the glass, rows of brown rolls lean against each other like sleepy passengers. A bell jingles whenever the door swings open. For just a second, warm air brushes my cheeks and I smell cinnamon. Sometimes I hope the next customer will hurry up!',
    notice: '开门的瞬间把声音、温度和气味连在一起。末句没有再说喜欢，读者也能明白作者为什么盼着有人来。',
    days: [
      ['让地点自己冒出来', '不停笔写下几个你常多待一会儿的地方。选一个小到站在原地就能看清的角落，给它起个临时名字。', 'Freewrite about places where you like to linger. Pick one small spot and name it.', 'note'],
      ['分栏记感官', '从看见、听见、闻到、触到、尝到里挑真实合适的几项。把 red 换成具体的物品和颜色，如 a cherry-red bike。', 'List three sensory details under different sense words. Put a star beside your strongest detail.', 'note'],
      ['把读者带到身边', '第一句说清你停在哪里。再写两个站在这里就能感受到的细节，让读者也站在你身边。', 'Write a topic sentence and two details you can notice from the same position.', 'write'],
      ['让画面动一下', '风吹来、有人经过或灯亮了，都能引出新的感觉。补上这一变，再用一句自己的心里话结束。', 'Add a small change and the sensation it brings. End with a personal thought.', 'write'],
      ['收紧为一段', '用 nearby 或 above me 标清容易混淆的位置。删掉只说 nice 的空话，再核对 to、too 和 two 的用法。', 'Clarify where things are. Cut a vague word, check similar-sounding words and read the paragraph.', 'edit'],
    ],
  },
  {
    title: '画出房间，安排参观路线', pages: '55–62', genre: 'description', project: '请进，这间屋子我最熟',
    model: 'Step into our music room after lunch. It looks empty, but it is never quite still.\n\nJust inside the door, a row of silver bells trembles as the door clicks shut. On the far wall, a fan flips the pages of an open songbook.\n\nUnder the window stands a piano. Press the lowest key and rest your arm on the wood. A deep rumble tickles your elbow.\n\nThat tiny concert for one is why I always volunteer to put the music away.',
    notice: '先有全景，再从门边走到对面墙，最后停在窗下的钢琴旁。手肘感到的震动解释了作者为什么爱来这里。',
    days: [
      ['俯看一间屋子', '这次把一个段落扩成一次参观。挑一间熟悉的屋子，想象从天花板往下看，用文字画一条从门口开始的路线。', 'Name a room. Map a route from the door to two stops and then to your favorite feature.', 'note'],
      ['各站各有发现', '给每一站配一种声音、气味、颜色或触感。把最让你愿意多停一会儿的东西留在路线尽头。', 'Pair each stop with a sensory detail. Explain why the last stop matters to you.', 'note'],
      ['门口先看全景', '开头用两句说清房间的用途和整体印象。另起一段，借 just inside 或 to your right 引向第一站。', 'Invite a visitor in and give an overall impression. Start a new paragraph at the first stop.', 'write'],
      ['走到最特别的一站', '交代下一站和第一站的相对位置。走到最喜欢的地方时另起一段，用一个动作让游客亲自感受到它。', 'Continue the tour in order. Give your favorite feature its own paragraph and an action.', 'write'],
      ['走出房间时的感觉', '补一小段结尾，写自己为什么还会回来。沿路线重读，把突然跳到另一边又折回来的句子移到合适位置。', 'End with what draws you back. Move a detail or add a direction to smooth the route.', 'revise'],
    ],
  },
  {
    title: '校对导览，给作品选位置', pages: '62、43–49', genre: 'description', project: '请进，这间屋子我最熟',
    model: 'A Concert for One\n\nAt Oak Street School, our music room is full of tiny sounds. Bells, drums, and a piano wait for us there. Mr. Lee, our music teacher, lets me visit after lunch.\n\nPortfolio note: In my first draft I called the piano loud. Now you can feel it in your elbow.',
    notice: '短标题邀请读者猜谁在听音乐。校名和人名有大写，两个逗号夹住了对李老师身份的补充说明。最后一条是单独保存的收录感想。',
    days: [
      ['跟着访客再走一次', '把上周的正文读给一位没来过的人听，或自己扮演访客。记下最容易找到的一站和一个还想追问的位置。', 'Write one clear landmark and one question a first-time visitor might ask.', 'note'],
      ['为读者换个路标', '用访客熟悉的物件作参照。把 over there 换成 beside the sink 这样能指路的短语。再给作品加一个有线索的标题。', 'Answer the visitor’s question in the tour. Add a short title that hints at a surprise.', 'revise'],
      ['名字和说明分清楚', '普通的 school 小写，具体校名中的 School 要大写。像 my aunt, a baker, 这样的补充说明，抽掉后句子仍成立，前后就用逗号隔开。', 'Check names and capitals. Set off any extra description of a named person with commas.', 'edit'],
      ['检查清单和版面', '并列列出三件东西时别让词挤在一起。看看标题是否独占一行，读者走到特别的一站时能否看到新的段落。', 'Proofread lists and word choices. Separate the title, tour stops and closing with line breaks.', 'edit'],
      ['给作品贴一张便签', '作品集可以展示最满意的一稿，也能记录怎样进步。对照初稿和现在的描述，选一处值得收藏的变化。', 'Write a separate portfolio note. Quote a change and say what a visitor can picture now.', 'reflect'],
    ],
  },
  {
    title: '看准题目，独立写描写段', pages: '68–69、387–393', genre: 'description', project: '等候时光里的发现',
    model: 'The bus stop is my own little theater on rainy days. Drops drum on the plastic roof. Beyond the bench, a passing car sends up a silver curtain of water. For a moment I can see nothing. Then the curtain falls and there is my bus, right on cue!',
    notice: '作者把等车的地方想成剧场，雨声像鼓，水花像幕布。短短一个段落里，等候的乐趣始终很清楚。',
    days: [
      ['找出指令词', '本周题目是 Describe a place where you wait. Show what makes the wait interesting. 区分 describe 和 list，读者要能想象自己站在那里。', 'Record the task word, the place you choose and what the reader should discover.', 'note'],
      ['把时间分三份', '给想点子、写段落、最后检查各留一段时间。用短语列出两种感觉和一个让等待有意思的小变化。', 'Make a quick plan with two senses, one change and time to reread.', 'note'],
      ['独立完成一段', '先自己写完再看示例。主题句点明等候地点，接着用两种感觉展开，最后说出你为什么不介意多等一会儿。', 'Describe a place where you wait in one paragraph. Show what makes the wait interesting.', 'write'],
      ['对着题干找证据', '分别找出地点、感官和乐趣对应的词句。如果写了太多后来去了哪里，把笔墨送回等候的那几分钟。', 'Replace a detail about the trip with a sharper picture of waiting, or strengthen the ending.', 'revise'],
      ['最后一遍留给小错', '用手指逐句跟读，看每句话有没有完整动作和句末标点。读最后一句时再想想它有没有回答题目的第二部分。', 'Check sentence boundaries, spelling and the final thought. Read your answer once more.', 'edit'],
    ],
  },
]
