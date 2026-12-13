import type { CourseWeek } from './types'

// TE-33. The story and its classroom pen name are original to these review lessons.
const pocketStory = 'A Pocket for the Wind\nby the Paper Star Club (a class pen name)\n\n' +
  'Ari loved the wind on the hill. His sister Bea had a cold and had to stay inside. “Bring me some wind,” she joked.\n\n' +
  'Ari held his coat open at the top of the hill. The wind filled both pockets. He pressed his hands over them and ran home.\n\n' +
  'Bea held out her hand. Nothing. Not even a puff.\n\n' +
  'Just then a paper star fell off the wall. Ari caught it. He folded a sheet of paper back and forth. Then he pinched one end and waved it.\n\n' +
  'The star danced across the bed. Bea laughed. “You brought the whole hill!”'

export const year3b: CourseWeek[] = [
  {
    title: '把一次帮助写成故事', pages: '80–91', genre: 'narrative', project: '有人陪我过了这一关',
    model: 'How can you play a drum when your hands are shaking? I was about to find out. My friend Vic stood beside me at the school show.\n\nI knew the song, but I missed the first beat. My sticks hung in the air.\n\nVic tapped his shoe twice. I watched his foot go up and down. On the next beat I joined in.\n\nWe finished together. I could hear people clapping, but I kept looking at that shoe.',
    notice: '开头问的是手发抖怎么办，第三段写朋友如何帮忙。结尾再看一眼鞋，读者就知道这份帮助有多重要。',
    days: [
      ['选一个人和一次帮助', '以 Help 为中心，想三个帮过你的人，各配一个动作。选出最记得当时情景的一次，列出困难、帮助和结果。', 'Pair three helpers with actions. Choose one event and note its three main parts.', 'note'],
      ['从难题开门', '用问题、声音或当时的想法开始。交代身在何处，点出后来帮到你的那个人，让读者想接着看。', 'Write an opening that catches attention. Set the scene and introduce the helper.', 'write'],
      ['让人知道难在哪里', '另起一段，写你原本想做什么，哪里卡住了。用当时正在做的动作让读者看出你的感受。', 'Start a new paragraph. Show what went wrong and how you reacted.', 'write'],
      ['把帮助拆成两步', '再另起一段，写对方先做了什么、你怎样接上。把 helped me 展开成能想象出来的动作。', 'Write the next paragraph. Show the helper’s action and what you did in response.', 'write'],
      ['回到故事开头', '开头的困难解决了吗？在最后一段交代结果，再写一个动作或念头，让人读出这次帮助留下的影响。', 'Finish the draft with the outcome and a sign of what the help meant to you.', 'write'],
    ],
  },
  {
    title: '听众在哪儿想多听一点', pages: '92–104、16–19', genre: 'narrative', project: '有人陪我过了这一关',
    model: 'I was nervous. Vic helped me.\n\nMy sticks felt slippery. I wiped them on my jeans and waited. Vic leaned close. “Watch my shoe,” he whispered. Tap. Tap. This time I was ready.',
    notice: '第一版两句就跳到了结果。第二版中，手里的鼓槌变滑了，耳边响起一句悄悄话，关键的几秒变得很清楚。',
    days: [
      ['收一个真问题', '把故事讲给同伴，问哪一刻最清楚、哪里还想追问。也可以隔一会儿自己重读，试着补完 I wonder why…', 'Note a strong moment and a question a listener might still have.', 'note'],
      ['在问题出现的地方补写', '找到昨天问题指向的句子，在旁边补上当时看见、听见或感觉到的具体情况，让读者知道人物为什么那样做。', 'Write a detail into the scene that answers the listener’s question.', 'write'],
      ['沿着时间走一遍', '每段找一个主要动作。若先写结果才写原因，试试调换句子。需要交代间隔时，可用 a minute later 或 just then。', 'Put the actions in order. Make one change in time easy to follow.', 'revise'],
      ['听得出是你在讲吗', '把最紧张的一句说给好朋友听，再照着自己的语气改。记得原话就用引号，记不全可以写当时在想什么。', 'Rewrite one line in your own voice. Include a thought or words you remember.', 'revise'],
      ['用动词调快慢', '找两个主语相同的短句，用 and 连起动作，换掉笼统的 went 或 did。给最重要的那一刻留一个短句，读读节奏。', 'Join two related actions. Try a stronger verb and keep one short line for effect.', 'revise'],
    ],
  },
  {
    title: '校对故事，试讲一分钟', pages: '105–111、120–122、344–349', genre: 'narrative', project: '有人陪我过了这一关',
    model: 'Two Taps\n\nI thought I needed a louder drum. What I really needed was a friend with a noisy shoe.\n\n“Ready?” Vic asked. We were both smiling by then.',
    notice: '标题只给出声音线索。问号放在引号里，we 和 were 搭配，最后一句点出两人一起放松下来的样子。',
    days: [
      ['只听句子边界', '读到一个完整意思就停一下。对话里的问号和感叹号跟着说话的内容走，像 “Ready?” Vic asked. 没有对话就逐句检查停顿。', 'Check capitals and end marks, including any words in quotation marks.', 'edit'],
      ['把词放回句中检查', '找出一次单人动作和一次多人动作，注意 I was 和 we were。碰到同音词，按意思判断，如 their 是“他们的”，there 指地点。', 'Check subjects and verbs. Look for a word that sounds right but has the wrong meaning.', 'edit'],
      ['给朗读版加个引子', '用一个物件或声音给作品取名。把标题写在正文上方，再读开头和结尾，必要时补一句让听众明白这件事为何难忘。', 'Write a title above the story. Read it aloud and make the ending clear to a listener.', 'write'],
      ['换个场景独立写', '在纸条里另讲一次你至今还记得的活动。先想三个画面，再按时间写成一段，带上一种声音或触感。', 'Write a fresh paragraph about an event you still remember. Include a sound or a feeling from that day.', 'note'],
      ['听一听自己的进步', '用一分钟讲作品里最重要的一段。比较正文和昨天的新段落，挑一个两次都用到的办法，举例说明听众会听懂什么。', 'Name a storytelling skill you used twice. Give one example and explain its effect.', 'reflect'],
    ],
  },
  {
    title: '从自己的反应写到故事的意思', pages: '228–241', genre: 'response', project: '送给下一个读者的书评',
    reading: '课内原创短篇 · A Pocket for the Wind',
    model: pocketStory,
    notice: 'Ari 的目标一直没变，做法却变了。可以从他的第一次尝试、妹妹的一句话或掉下来的纸星星开始想。',
    days: [
      ['四个问题读故事', '读短篇，记下标题、署名、主角最想做的事。再想想自己有没有也想把一种快乐带给别人的时候。', 'Note the title, author and Ari’s goal. What does it remind you of?', 'note'],
      ['先写给自己看', '在纸条里写一个回应段。先说故事中的一件事，再写自己相似的经历或不同的做法，最后说读完的感受。', 'Write a response paragraph connecting one story event with your own life.', 'note'],
      ['为没读过的人开篇', '今天开始写书评正文。用笔名和短篇名介绍故事，交代兄妹俩的处境和 Ari 面对的难题，先保留最后的办法。', 'Open your review with the title and author. Introduce the characters and the problem.', 'write'],
      ['挑一个值得说的瞬间', '另起一段。选最让你笑、吃惊或担心的片段，用一处动作或一句短引文说明原因，解释它怎样影响你。', 'Describe a favorite scene. Support your opinion with an action or a short quotation.', 'write'],
      ['角色的办法变了', '再读开头和结尾，想想 Ari 明白了什么。把你读出的道理放进最后一段，给还没读的人留一点悬念。', 'End with a big idea you took from Ari’s choices. Keep the solution a surprise.', 'write'],
    ],
  },
  {
    title: '让故事里的证据支持评价', pages: '242–245', genre: 'response', project: '送给下一个读者的书评',
    reading: '重读原文 · A Pocket for the Wind',
    model: pocketStory,
    notice: '“Not even a puff.” 让人感到一点风都没留下。书评可以说这几个词让你失望或发笑，还要解释原因。',
    days: [
      ['写清细节和想法的关系', '重读书评的中间段。找出一个提到的动作或词句，紧接着多写一句，让人知道它如何支持你的看法。', 'Add a sentence explaining what one story detail shows you about Ari or Bea.', 'write'],
      ['哪些情节可以少讲', '对照故事看看事件的先后有没有写反。只保留看懂评价所需的情节，把省下的位置留给自己的想法。', 'Shorten the retelling. Keep the events in order and the details a reader needs to understand your opinion.', 'revise'],
      ['换一种句子起步', '看看是否连续用了 I like 或 I think。试着从 One moment、When Ari 或一处原文短语起步，听一听哪种读来更自然。', 'Try a different sentence opening. Read the review for a mix of long and short lines.', 'revise'],
      ['回到原文对一遍', '核对署名和短篇名，短篇名用双引号。检查引文是否准确。Ari’s pockets 里的撇号表示口袋属于 Ari。', 'Check the title, author, any quoted words and possessives. Prepare the final copy.', 'edit'],
      ['留一张荐读卡', '想象书评放在读书角。用两句给一类具体读者写荐读卡，再说说书评里哪句话最能引起他们的兴趣。', 'Name a reader for this story and explain why. Pick one line in your review for that reader.', 'reflect'],
    ],
  },
  {
    title: '一件常用的东西有什么用', pages: '126–137', genre: 'explanation', project: '少了它会怎样',
    model: 'I keep a roll of paper tape in my desk. It helps me try out designs. Yesterday I taped two cards together to make a roof. The roof was too flat, so I peeled off the tape and tried again. A strip of tape gives me a second chance.',
    notice: '“能试不同设计”是这一段的意思。试屋顶的例子让人看出纸胶带揭下来还能重贴的好处。',
    days: [
      ['从每天用的东西里选', '从学习、游戏和家务各想一件常用物品。选一件，想象明天突然找不到它，记下哪两件事会变难。', 'List three useful objects. Choose one and note two things that would be harder without it.', 'note'],
      ['先说一个用处', '在正文写一个主题句，点出具体物品和它的一种用处。用 My… helps me… 试一句，再换成自己平时说话的样子。', 'Write a topic sentence naming the object and one way it helps you.', 'write'],
      ['用一件小事解释', '把上次用它的场景写在主题句后面。先说当时要做什么，再说物品怎样帮上忙，用一句话收回到这个用处。', 'Complete the paragraph with a real example and a closing sentence about this use.', 'write'],
      ['检查段落里的半句话', '读到 Because it saves time. 这样的片段，追问“所以呢？”把理由和它解释的完整意思接起来。删去和这个用处无关的细节。', 'Read each sentence for a complete thought. Keep every detail about the same use.', 'revise'],
      ['准备从一段写成一篇', '保留这一段作为长文的第一段主体。纸条上分三行回答它最重要的作用是什么、为什么重要、还可以怎样帮助你。', 'Plan your essay in three lines. What matters most? Why? How else does the object help?', 'note'],
    ],
  },
  {
    title: '两个角度解释同一件事', pages: '138–143', genre: 'explanation', project: '少了它会怎样',
    model: 'What holds up a roof and still fits in my pocket? A roll of paper tape is the handiest tool in my desk.\n\nTape lets me test a design. I can peel it off and change the shape of a roof in seconds.\n\nIt also helps me label my work. I write the date on a strip and stick it under each model. Now I can tell which one came first.\n\nWithout tape I would have a pile of parts and no idea where to start again.',
    notice: '第一处讲试做，第二处讲标记。每段都先报出用处，再举一个读者能看懂的例子。',
    days: [
      ['把总想法放在最前面', '在上周的段落前空出一段。用一个问题或小麻烦吸引读者，接着用一句能管住两个用处的话说清物品对你的意义。', 'Add an opening above your paragraph. Catch attention and explain why the object matters.', 'write'],
      ['让原来的段落接上去', '读新开头和旧段落的第一句。两句都在介绍物品时，把第二处改成直接讲第一个用处，让例子紧跟着它。', 'Connect the opening to the first use. Remove a repeated introduction if needed.', 'revise'],
      ['换个角度说第二点', '在第一处用处后另起一段。试用 also 或 another 引出第二点，接着交代是在什么地方或什么时候用上的。', 'Start a second body paragraph with a different use. Tell when or where you need it.', 'write'],
      ['让第二个例子站得住', '设想读者追问“到底怎么用？”补上具体的做法和带来的结果。两段例子容易互换时，要找出它们真正不同的地方。', 'Show exactly how you use it in this second situation and what happens as a result.', 'write'],
      ['拿走物品想一想', '另起最后一段。假想有一天手边没有它，会多出什么麻烦？用这个变化回应开头，别再增加第三个用处。', 'End by imagining a day without the object. Connect back to your opening idea.', 'write'],
    ],
  },
  {
    title: '让说明文里的例子更有说服力', pages: '144–156、16–19', genre: 'explanation', project: '少了它会怎样',
    model: 'Tape helps me fix things.\n\n“Will it stand?” I asked. I pressed a strip of tape along the fold. The two cards stood up like a little tent. This time the roof stayed up even when I blew on it.',
    notice: '把 things 换成 cards 和 roof，再写吹了一口气的结果，读者能自己判断胶带有没有帮上忙。',
    days: [
      ['听一遍，记两点', '读给伙伴听或自己读完遮住正文。试着用几个词复述两个用处，再记下哪一个例子还缺少看得见的结果。', 'List the two uses a listener remembers. Ask a question about the less clear example.', 'note'],
      ['把结果写给人看', '在昨天选的例子里补一个能证明结果的细节。可以是变化前后的样子，也可以是实际听到的一句话。', 'Write a detail that shows the result. Use a comparison, a sound or a remembered remark.', 'write'],
      ['只读每段的第一句', '连读开头、两个主体段和结尾的第一句。读者能跟上思路吗？把放错段落的例子移回对应的用处旁。', 'Read the first sentences together. Match each example with the idea it explains.', 'revise'],
      ['用准确的名字说出兴趣', '把 stuff 或 things 换成读者能想象的名称。选一处补上你才会注意的小窍门，让人听出你有多熟悉这件东西。', 'Replace a general noun with a specific one. Add a detail you especially enjoy.', 'revise'],
      ['把挤在一起的句子分开', '像 I tried again it worked. 这样有两个完整意思的句子，可以在 again 后停下，用句号和大写字母分成两句，再朗读。', 'Find a crowded sentence. Separate complete thoughts or join them with a suitable connecting word.', 'revise'],
    ],
  },
  {
    title: '把一篇说明文讲给全班听', pages: '157–163、344–349、172–174', genre: 'explanation', project: '少了它会怎样',
    model: 'A Tiny Tool for Big Ideas\n\nI use paper tape for roofs, signs, and even tiny doors. It’s easy to move. That’s why a roll of tape always travels with my box of cards.\n\nSpeaker’s card\nShow the roll. Ask about the roof. Explain the two jobs. Hold up the finished model.',
    notice: '正文用完整句子，演讲提示卡只留下顺序和动作。roofs、signs、doors 并列时，逗号帮听众分清各项。',
    days: [
      ['列举时在哪里停', '找一处能说明用途的材料、动作或成果，写成包含三项的句子。用逗号把并列项分开，最后一项前用 and 或 or。', 'Add a useful list of three items to your essay. Use commas and a joining word.', 'write'],
      ['带着读者的眼睛校对', '逐段核对专名、句首、拼写和撇号。遇到 it’s，试换成 it is 读一读。再看标题能否让人猜出文章的重点。', 'Check capitals, spelling and apostrophes. Give your finished essay a clear title.', 'edit'],
      ['三行提示卡', '在纸条上写开头提示、两个用处的关键词和收尾动作。看着提示卡试讲一次，抬头时想象同学坐在面前。', 'Make a three-line speaker’s card. Practice your talk using only those clues.', 'note'],
      ['换题说明一次', '换到一次最愿意参加的课堂活动。纸条里独立写一段，先说活动是什么，再用两个具体例子解释为什么喜欢。', 'Explain which class activity you enjoy most. Write a fresh paragraph with two examples.', 'note'],
      ['听众记住了什么', '比较试讲和新段落。找一个只听一遍也容易记住的例子，说说它把哪个想法解释清楚了，下次还想怎样讲。', 'Pick a memorable example. Explain what it made clear and set one goal for your next talk.', 'reflect'],
    ],
  },
]
