import type { CourseWeek } from './types'

// Write Source G5 (2012), TE-33. SE 75–112 focuses the personal experience on a success.
const sparePage =
  'The Spare Page\nA short story by Nell Reed\n\nOn Friday morning, Tess folded the last sheet of the class newspaper. There was a blank page on the back. At noon the paper would go on sale at the fair.\n\n“Put your maze there,” said Owen.\n\nTess had spent three evenings drawing a maze in the shape of a whale. She smoothed it out on her desk. Then she saw a folded note under the door.\n\n“Please print our team photo. We finally won a game.” Six muddy faces grinned up at her. The photo was too wide to fit above the whale.\n\nTess picked up her scissors. She cut a rectangle out of the middle of the maze. Owen gasped. The whale now had an enormous window in its side.\n\nAt noon, six players crowded around the first copy. “How do we get out?” one asked. Tess handed him a pencil. From the corner of the team photo, a narrow path ran all the way to the whale’s tail.'

const rainInterview =
  'Rain on Cue\nAn imaginary interview for the school radio club\n\nWhat was your job in the play?\nJo: I made sound effects. Our listeners had to hear a storm arrive while two sisters were talking in a tent.\n\nDid you get it right the first time?\nJo: No! When we listened to the first recording, we heard the rain perfectly. But we missed the words “my boots.” Without those words, the joke at the end made no sense.\n\nHow did you know when to start?\nJo: Before recording, I marked a cue in my script. A cue is a signal to do something. Mine was the line “Is that a cloud?” I had a shallow box with a lid and a handful of dry beans inside, ready on my lap.\n\nHow did you make the storm?\nJo: At the cue, I tilted the box a little. The beans rolled and tapped against the bottom. I tipped the box farther back and forth to make a heavy shower. On our second try, I made smaller movements when the sisters spoke. I saved the loudest rain for a pause.\n\nHow did you decide which recording to keep?\nJo: We played both for a friend who had never seen the script. Only on the second try could he hear the storm and repeat the whole joke.'

export const year5b: CourseWeek[] = [
  {
    title: '用几个动词串起意外', pages: '71–74', genre: 'narrative', project: '没想到我也能帮上忙',
    model: 'I was the smallest person in our moving crew, but I saved the biggest box. Dad and Lin were carrying it across the yard when the bottom began to tear. A book slipped through. I grabbed a flat board from the grass and slid it under the box. Dad and Lin lowered their load onto it. We made it to the door without losing another book. For the rest of the morning, I was in charge of the board.',
    notice: 'slipped、grabbed、slid 连起麻烦和对策。先说自己最小，最后却得到一项专门的差事。',
    days: [
      ['回忆一个短片段', '想想一次本来只是在旁边看，后来却帮上忙的经历。用三个动作词抓住出事、出手、起作用的顺序。', 'Pick a small rescue or favor. List three action verbs in order and say who did each action.', 'note'],
      ['一句话预告反差', '试试用 but 或 until 让读者知道你起初的想法后来变了。把事情发生的地点和人物带进来。', 'Start one paragraph with what surprised you about your part in the event. Set the scene right away.', 'write'],
      ['按动作接力', '每次动作换人，就让读者知道是谁接手。把事情写到看得出结果的那一刻，中间可用 when 标出突然发生的事。', 'Continue the paragraph through the problem, your action and the result. Show exactly when you stepped in.', 'write'],
      ['给结尾多想一层', '读完开头再看结果。此后别人怎样看你，或者你怎样看自己？用之后的一个小变化回答，删掉绕远的背景。', 'Add a closing sentence that shows what changed for you. Cut any detour that slows the action.', 'revise'],
      ['沿着动词读一遍', '先只找过去的动作。比如 catch 变 caught，hold 变 held。再从头读一遍，听听事件有没有倒过来。', 'Check past-tense verbs and sentence breaks. Make sure each action has a clear doer and keep the story in one paragraph.', 'edit'],
    ],
  },
  {
    title: '给一次成功排出先后', pages: '75–84', genre: 'narrative', project: '那次我换了个办法',
    model: 'Possible stories\nI learned a song. I served a ball over the net. I read a whole page to my little sister without racing.\n\nMy choice\nReading slowly mattered because Bea wanted time to find the pictures.\n\nStory line\nI hurried. Bea shut the book. I let her point to each animal. We reached the last page together.\n\nClose-up\nA warm finger on my wrist. The snap of the cover. “Wait for the duck!”',
    notice: '三件事都可以写。读书这件事里有一个人、一个难处，还有能听见的转折，最值得讲给同学听。',
    days: [
      ['小成就也值得讲', '列出几次真实的小成功，从中选一件你记得转折的事。奖品和成绩之外，想想自己为什么格外珍惜那一次。', 'List three moments of success. Choose one that took a change of approach and explain why it mattered to you.', 'note'],
      ['给经历画个边界', '这篇文章给同学读。限定在一次尝试或其中最关键的几分钟，记清当时的目标、在场的人和最难的地方。', 'Write a focus sentence for your story. Note who was present, where it happened and what stood in your way.', 'note'],
      ['给转折留个位置', '用短句排出起初的做法、受阻、换办法、成功四格。检查后两格有没有写清你自己做了什么。', 'Build a four-part time line. Star the exact choice or discovery that changed the outcome.', 'note'],
      ['把记忆拉近', '回到星号前后各一瞬。挑当时真实的声音、触感或画面。想想哪一条能让人猜到你下一步要做什么。', 'Collect two sensory details from the turning point. Match each to an action on your time line.', 'note'],
      ['声音先出场', '如果记得一句改变做法的话，可以从原话开始。记不清就转述，或直接从正在做的动作写起。让开头留下一个难题。', 'Draft the opening of your true story. Use an action or a remembered voice, establish the goal and show the difficulty.', 'write'],
    ],
  },
  {
    title: '把转折写慢，把前后接紧', pages: '85–112、39–42', genre: 'narrative', project: '那次我换了个办法',
    model: '“Wait for the duck!” Bea snapped the book shut on my thumb. I had promised to read her a bedtime story, and I was already halfway through it.\n\nI pried the pages apart. There, behind a fence, was a patch of yellow no bigger than my thumbnail. I had missed the duck too.\n\n“Your turn to find the fox,” I said. Bea moved her finger across the next picture. I kept my mouth shut until she tapped a red tail.\n\nWe took ten whole minutes to finish that page. It was the best reading I had ever done.',
    notice: '书合上只用一句，发现小黄鸭却用了好几步。末尾用“十分钟才读完一页”重新解释什么叫读得好。',
    days: [
      ['接住昨天的难题', '保留开头，写出原来的办法为什么行不通。再放入一个能听见或看见的线索，让新办法从现场长出来。', 'Continue your opening with the first attempt and what went wrong. Show the clue that made you pause.', 'write'],
      ['把决定拆成动作', '另起一段，写出你具体停下什么、改做什么。把当时的对话、心里话或真实的反应放回作决定的地方。', 'Slow down the turning point with two actions and a voice or thought. Show the first sign that your new approach worked.', 'write'],
      ['成功之后呢', '用一处可以观察到的结果让同学相信你做到了。另起结尾段，写这次经历改变了你对成功的哪一点看法。', 'Finish the event and write a final paragraph. Connect what you learned to the goal at the start.', 'write'],
      ['试读者能说出哪里变了吗', '请听众说出你换了什么办法，也可以自己只读每段首句试试。若中间有跳步，补个动作或时间提示，压短无关的铺垫。', 'Revise the hardest transition for a listener. Vary the pace by shortening a routine part and sharpening a detail at the turn.', 'revise'],
      ['谁在说话', '“Ready?” I asked. 问号在引号内。换人说话另起一段。转述不用引号。再看回忆里的动词和代词，给故事起个能引发好奇的标题。', 'Check speech marks or reported speech, speakers, pronouns and past verbs. Title the story and read the finished copy.', 'edit'],
    ],
  },
  {
    title: '用一件事回答叙事题', pages: '108–112、361–366、122–124', genre: 'narrative', project: '我守住了一句承诺',
    model: 'I promised to save a seat for Noor at the class play. Then the front row filled up. My friends squeezed together to make room for one more. One.\n\nI looked back at the empty chairs by the door. I could already hear the opening music. I carried my sweater to the last row and spread it over two chairs.\n\nNoor slipped in as the lights went out. From the back, we could barely see the prince’s crown. But when he sneezed it off, we laughed into the same sweater.',
    notice: '“只剩一个位置”让承诺变得难守。末尾两个人一起笑的画面，交代了这个选择对他们的意义。',
    days: [
      ['先拆题再开口', '题目是 Tell about a promise you kept when it became difficult. Show why it mattered. 可以是按时归还物品这样的小事。口头试讲，圈定一次选择。', 'Note the promise, the obstacle, your choice and why someone cared. Pick a starting point close to the problem.', 'note'],
      ['独立完成一稿', '给读者足够的信息去理解承诺，接着写麻烦和选择。把结果写完，留下检查的时间。', 'Write the whole story of keeping your promise. Include the obstacle, what you did and why the outcome mattered.', 'write'],
      ['给自己的文章找证据', '判断内容是否集中、顺序是否清楚、声音是否像你。给每一项找一句证据，缺的那项就是下一步修改目标。', 'Assess focus, order and voice. Point to evidence for each or name what is missing. Choose one priority.', 'note'],
      ['为听众调整节奏', '试讲时，听众看不到分段。转折处加时间或动作提示，把需要停顿的长串拆开，再解决昨天挑出的问题。', 'Revise for your chosen priority. Make the difficult decision easy to hear when the story is read aloud.', 'revise'],
      ['一次完整的试讲', '检查题目要求的三件事有没有遗漏，再看拼写、标点和换段。读到决定前稍停，最后一句读慢一点。', 'Proofread against the prompt. Read the finished story aloud, pausing before the choice and slowing down at the end.', 'edit'],
    ],
  },
  // 用完整原创短篇代替另购长篇小说，Nell Reed 为本课虚构署名。
  {
    title: '把情节和看法分开记', pages: '245–250', genre: 'response', project: '不揭谜底的故事推荐',
    reading: '原创短篇 · The Spare Page（Nell Reed 为虚构署名）', model: sparePage,
    notice: '留意 three evenings 和 at noon。一个细节告诉你 Tess 下了多少功夫，另一个让你知道她还剩多少时间。',
    days: [
      ['读完再决定推荐给谁', '读完整篇，试着给两类读者各找一个可能喜欢的地方。比如爱画画的人可能先留意迷宫的形状。选一类做书评的读者。', 'Note the title, byline and two possible audiences. Choose one audience and say what might catch its interest.', 'note'],
      ['先记全，再决定说多少', '笔记里可以写结局。用一般现在时把四件事按顺序写下来，给最后一件适合向新读者透露的事打星号。', 'Make a four-event time line in the present tense. Mark where a spoiler-free summary should stop.', 'note'],
      ['词语变成主题', '分享、时间、创造力都只是话题。想一想 Tess 的选择让你发现了什么，把想法说成一句可以讨论的话。', 'Write one possible message of the story as a full sentence. Add a different interpretation a friend might offer.', 'note'],
      ['找能支持主题的证据', '试一试把自己的主题放到细节旁边。例如三晚的工夫说明放弃图画会有代价。选两处证据，判断哪一处可以不剧透地使用。', 'Match two details to the message you favor. Explain each link and identify one safe to share with a new reader.', 'note'],
      ['把矛盾放在开头', '先让人好奇一张空白页怎么会不够用，再介绍短篇题名和作者。开头可用问句、倒计时或令人意外的数字。', 'Draft the opening of your review for classmates. Include a hook, the story title and the byline. Keep the solution secret.', 'write'],
    ],
  },
  {
    title: '让推荐有理由、有证据', pages: '251–260', genre: 'response', project: '不揭谜底的故事推荐',
    reading: '重读原创短篇 · The Spare Page', model: sparePage,
    notice: '书评里既可以写 Tess faces a deadline，也可以评 The deadline makes me read faster. 后一句让读者听见了评论者的声音。',
    days: [
      ['用几句话讲到难题为止', '接着自己的开头写第二段。用现在时概括校报的空页和两项竞争的内容，到读者开始猜怎么办时停下来。', 'Add a brief summary in story order. Introduce Tess, the deadline and the competing ideas without revealing her solution.', 'write'],
      ['用自己的话读出意义', '换段提出你对主题的理解。挑一个前半篇细节，解释它为什么让你这样想。读者要能分清故事发生了什么和你读出了什么。', 'Write a paragraph about the theme. Use one early detail as evidence and explain the connection in your own words.', 'write'],
      ['给读者一条选择的理由', '想象同学正在两篇故事中挑一篇。说清这篇的节奏、人物或难题有什么吸引力，点出哪类人会喜欢它。', 'Close with your own reaction. Recommend the story to a particular reader and give a reason tied to its writing.', 'write'],
      ['把复述压短一点', '如果介绍情节的句子多过自己的评论，删去一件次要事件。找出一句笼统的 interesting，换成实际的阅读感受。', 'Tighten the summary. Make one judgment more precise and remove any clue that gives away the ending.', 'revise'],
      ['两个标题各归其位', '给书评取自己的标题。正文中的英文短篇名用引号标出，对照原文查大小写、作者名和人物名，再看复述是否保持现在时。', 'Title your review. Check the short story’s title in quotation marks, the names, the present-tense summary and the final punctuation.', 'edit'],
    ],
  },
  {
    title: '把一局游戏讲明白', pages: '127–134', genre: 'explanation', project: '新伙伴的第一局',
    model: 'In Secret Square, two players try to find each other’s hidden star. Each player draws a grid with three rows and three columns. Label the rows A, B and C and the columns 1, 2 and 3. Hide your paper and draw one star in any square. Take turns calling out a square on the other player’s grid, such as B2. Your partner answers “hit” or “miss.” The first player to hit a star wins. A pencil and two scraps of paper can keep us busy for the whole break!',
    notice: 'B2 把“报出一个格子”变成新手能模仿的动作。末尾说明谁赢，再点出这个游戏适合在哪儿玩。',
    days: [
      ['先在脑中玩一局', '选一个熟悉的小游戏，也可以发明一个。把人数、材料、目标分开记。想想哪一步往往只有老玩家才知道。', 'Choose or invent a short game. Note the number of players, supplies, goal and one easily missed rule.', 'note'],
      ['把目标放在规则前面', '告诉新手游戏名和怎样才算赢，再写开局前需要摆好什么。想象桌面一开始是空的。', 'Start an explanatory paragraph with the game and its goal. Describe the materials and setup in order.', 'write'],
      ['演示第一回合', '从轮到谁开始，接着写另一个人要做什么。举一个实际的回合，再说明怎样继续、何时结束。', 'Explain a turn with a concrete example. Tell how play continues and exactly when the game ends.', 'write'],
      ['照字面试走一遍', '假装没见过这个游戏，从头按字面操作。在哪一步不知道该谁动手？把那里补清楚，结尾加一句初玩时有用的发现。', 'Try following the rules as a beginner. Repair a missing link and close with a useful hint or observation.', 'revise'],
      ['从指令看出过程', 'Draw a square. 是省略了 you 的完整指令，After the first round. 还缺动作。逐句检查，把准备、进行、结束连成一个自然段。', 'Fix fragments and unclear commands. Check the order of setup, play and result, then read the whole paragraph to a new player.', 'edit'],
    ],
  },
  // TE-33 称为 Explaining a Career，SE 131–168 讲解过程。用一项幕后工作的操作流程兼顾两者。
  {
    title: '跟着一位音效师拆解过程', pages: '135–158、39–42', genre: 'explanation', project: '录音室里怎样下雨',
    reading: '模拟采访 · Rain on Cue', model: rainInterview,
    notice: '把声音从哪里来、何时出现、为什么要调整分开记。采访按提问顺序进行，说明文可以重新安排材料。',
    days: [
      ['从问题中选一个中心', '读采访，给没听过广播剧的同学解释音效师怎样让一场雨配合台词。把准备、表演、回听分组，每组只记关键词。', 'Plan an essay about how Jo makes rain fit a radio scene. Group notes under preparation, performance and review. Give each group a purpose.', 'note'],
      ['开头给出整条路线', '先让同学想象只听声音的雨天。首段末句点明负责的人、任务和要达到的效果，给读者一个贯穿全文的问题。', 'Open with a sound or a question. End the introduction with a focus sentence about Jo’s job and the result listeners need.', 'write'],
      ['从台词到道具', '另起一段讲准备过程。解释 cue 是什么，说明台本上的标记和道具怎样合作。第一次出现的专业词要让新手能读懂。', 'Write the preparation paragraph. Define a cue in your own words and explain how the script and the box help Jo get ready.', 'write'],
      ['让上句的结果接到下句', '接着写正式录音和回听，分为两段。前一句末尾出现的声音可以成为下一句开头的线索。还要解释第一次录音哪里不合适。', 'Describe the performance and playback in separate paragraphs. Link a sound to its effect on the words and explain the change in the second take.', 'write'],
      ['听众闭上眼睛以后', '用结尾回答开头的问题。请听众复述一遍或自己扮演新手，找出一处只写怎样做、漏掉为什么的地方。', 'Add a conclusion about what listeners hear. Revise one step so a classmate can explain why Jo does it.', 'revise'],
    ],
  },
  {
    title: '让每个步骤经得起追问', pages: '147–168、361–366、178–180', genre: 'explanation', project: '录音室里怎样下雨',
    reading: '回查模拟采访 · Rain on Cue', model: rainInterview,
    notice: '录音成功的标准有两个。听众既要听见雨声，也要听清台词。用这两点回查结尾的解释。',
    days: [
      ['换一道问法看自己的稿子', '假设题目改成 Explain how listeners can hear both rain and speech. 找到正文中分别解释这两个要求的句子。若缺一项，写下具体要补的内容。', 'Match a line from your essay to each part of the new prompt. Note any missing evidence or weak connection.', 'note'],
      ['核对事实和因果', '对读采访和自己的文章。不要把音量改变说成换了道具，也别把一次录音的方法说成所有音效师都遵守的规则。', 'Revise a cause-and-effect link using the interview. Make clear which action changed the sound and how Jo checked it.', 'revise'],
      ['把句子说给耳朵听', '试着不看稿讲三步。回头找最绕口的一句，去掉 really、sort of 等空泛词。给关键动作一个短句，把理由用 because 接上。', 'Rehearse a short explanation. Rewrite a wordy passage with an exact verb and vary the length of two neighboring sentences.', 'revise'],
      ['看清谁做了哪个动作', 'The beans roll. The box tips. 先找到真正的主语，再看动词。核对 it 和 they 指代的对象、its 和 it’s 的用法，以及每段开头。', 'Check agreement, pronouns and punctuation. Add an accurate title and arrange the finished explanation in clear paragraphs.', 'edit'],
      ['收录一篇能讲给人听的说明', '把标题当成演讲题目，只看各段开头做一次口头介绍。用“过程能复述、用词准确、声音自然”三条标准判断效果。', 'Write a speaker’s note for your portfolio. Quote one sentence that made the process clear and name a point to emphasize aloud.', 'reflect'],
    ],
  },
]
