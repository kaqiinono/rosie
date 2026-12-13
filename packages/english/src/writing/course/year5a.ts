import type { CourseWeek } from './types'

// Write Source G5 (2012), Yearlong Timetable TE-32. Pages refer to the printed Student Edition.
// 第 1 周年表把热身指向 TE p. 76，本册 Getting-Started Activities 实见 TE-63。
export const year5a: CourseWeek[] = [
  {
    title: '一封信的五次停笔', pages: '3–8', genre: null, project: '给远方同龄人的一封信',
    model: 'Dear Sol,\nWhat does your class do when it rains? We bring the playground inside.\n\nLast Tuesday we rolled a pair of socks into a ball. A wastebasket became our hoop. You had to shoot from your seat, so the back row had a very long shot. Guess who scored first!\n\nCould we borrow a rainy-day game from your class?\nYour pen pal,\nJo',
    notice: '开头提问，再用一个雨天的小例子解释 bring the playground inside。末尾的问题让笔友有具体的事可回信聊。',
    days: [
      ['动笔前先选读者', '想象你有一位没来过这里的笔友。记下两件你习以为常、对方可能很想知道的课间小事。', 'Invent a nickname for a pen pal. List two things your class does during a break.', 'note'],
      ['先让话说出来', '挑一件容易讲清的事。像对朋友说话一样打招呼，写清时间、地点和大家做的事，生词可以先绕着说。', 'Greet your pen pal and draft a paragraph about one break. Ask a related question and sign with a nickname.', 'write'],
      ['读者会在哪里停住', '试着只看信里的字想象现场。像 play our game 这样的说法藏着玩法，在哪儿加一句，远方的朋友就能跟上？', 'Add a rule, an action or a sound where your reader needs it. Remove a detail that leads away from your topic.', 'revise'],
      ['单独读一遍标点', '把信的称呼、正文、结尾分开读。称呼和末尾客套语后用逗号，直接提问要用问号，署名另起一行。', 'Check the greeting, sentence endings and closing. Look again at any word you were unsure about.', 'edit'],
      ['收进作品集之前', '把最后一稿读给自己听。回想选材、起草、修改和校对时各做了什么，选出让读者受益最大的一步。', 'Before filing the letter, name one change and explain what your pen pal can now picture or answer.', 'reflect'],
    ],
  },
  {
    title: '从日记里找到一个道理', pages: '367–374、9–18', genre: 'explanation', project: '朋友怎样帮我学会一件事',
    model: 'Tuesday, Art Journal\nMy blue whale looked like a potato. When Kit held up a strip of paper, I thought she was going to draw a better whale for me.\n\nArt Log\nKit showed me how to measure the whale in the picture with the strip. Its body was about three heads long. Could I use this trick for a horse?\n\nA Good Partner\nA good partner can help without taking over. Kit gave me a paper ruler and let me fix my own drawing. That whale on the wall is still mine.',
    notice: '日记写当时的误会，学习记录写量长度的办法，短文从两张纸条里选出能说明“怎样帮忙”的细节。',
    days: [
      ['先写自己的感受', '回忆一次朋友、同学或家人陪你学东西的经历。日记可以留下当时的小烦恼，给人物取个昵称。', 'Date a journal note. Tell what you tried, who was there and how you felt when you got stuck.', 'note'],
      ['换成学习记录', '给纸条写上科目或本领的名字。记下对方具体示范了什么、你能自己做什么、还想弄懂什么。', 'Make a learning log with a topic, one helpful action, a result and a question you still have.', 'note'],
      ['替经历找个中心', '从两份记录想一想，你最珍惜的是一句提醒、一次示范，还是对方愿意等你？先告诉同龄读者你的发现。', 'Start a short essay about one way a learning partner can help. Introduce the task you were trying to master.', 'write'],
      ['用实例把原因讲透', '另起一段把帮助前后的表现放在一起。接着解释对方的做法为什么有用，让读者从你的经历里学到一点东西。', 'Show what happened before and after the help. End by explaining why that kind of help mattered.', 'write'],
      ['检查例子里的空缺', '逐句问“我怎么知道有用？”把 I did better 展开成能观察到的结果。顺手读一遍人名和过去式。', 'Replace one general claim with a result someone could see. Check names and verbs in the example.', 'revise'],
    ],
  },
  {
    title: '像读者一样给出反馈', pages: '19–20、31–38、357–360、39–42', genre: 'explanation', project: '朋友怎样帮我学会一件事',
    model: 'Reader’s note\nI can picture Kit measuring the whale, but who used the strip next?\n\nAfter revision\nKit marked the length of the head on a strip of paper. Then she passed it to me. I laid the strip along my drawing three times and gave my potato a long blue tail. Now I keep that strip in my pencil case.',
    notice: '读者先指出看懂的一处，再问谁动了手。修改时把纸条从一个人手里移到另一个人手里，就看得出作者学会了。',
    days: [
      ['把标准变成问题', '先只评内容。例子能说明中心，还能让人看见结果，证据就很充分。只有评价词的地方还需要例子。', 'Quote the best evidence in your essay. Say whether it shows both the help and its result, and explain your choice.', 'note'],
      ['听完再复述', '读给同伴听，请对方用一句话复述。独自练习时，合上稿子口述一遍。比较复述的重点和第一段。', 'Record a one-sentence retelling and one idea you hoped the listener would remember. Where do they match?', 'note'],
      ['具体到一句的意见', '换到读者的位置。先说哪句话让你看明白了，再问一个正文还没回答的问题。不要替作者写答案。', 'Write a reader’s note. Point to one clear line and ask about a missing action, reason or link.', 'note'],
      ['作者作决定', '有些问题偏离主题，可以留到下次。选最能帮助读者的问题，把回答放到对应那件事的前后。', 'Revise the example or its explanation in light of the feedback. Make each person’s part easy to follow.', 'revise'],
      ['以成稿回应读者', '从标题往下读，分清讲道理时的现在时和回忆时的过去时。最后读一次结尾，听听它能不能回应开头。', 'Give the essay a title that fits its main idea. Check paragraph breaks, verb forms and punctuation before filing it.', 'edit'],
    ],
  },
  {
    title: '从六个角度看一段话', pages: '21–30', genre: 'description', project: '请认领这件宝贝',
    model: 'Somewhere in the gym is my lucky pencil case. From a distance it looks like a plain green sock. Look closer. A line of white stitches runs down its back, and a tiny felt tongue sticks out by the zipper. Shake it gently and you’ll hear one lonely marble roll from nose to tail. Please bring my crocodile home!',
    notice: '从远到近安排细节。Look closer. 让长句停一下。直到末句才出现 crocodile，读者也参与了辨认。',
    days: [
      ['内容够独特吗', '想象心爱的小物品落在学校。颜色可能和别人的相同，磨损、改造或物品里的声音更有辨识度。', 'Pick an object. Note a likely location, two identifying marks and a detail that could belong to almost anything.', 'note'],
      ['按寻找的路线写', '开头点明要找的东西和地点。让目光从远到近，最后告诉拾到物品的人该怎么做。只在作品里模拟寻物。', 'Draft a lost-item notice in one paragraph. Move from a distant view to a close-up and finish with a request.', 'write'],
      ['让人听出是你在找', '语气能让人听出着急、珍惜或幽默。想想只有你知道的昵称或来历，选一句让读者明白你为什么惦记它。', 'Add a personal line in your own voice. Trade a vague noun or verb for an exact one that helps the search.', 'revise'],
      ['长短句轮流说话', '读到连着几个 It has 时，把相关特征放进一句。要让人停下来看的地方，可以用一句短指令。', 'Combine related details. Put a short sentence where a finder should pause or look closely.', 'revise'],
      ['读六遍也有办法', '先看内容和顺序，再听语气、用词和节奏。最后单看书写规范，尤其别让两个完整句只靠空格连在一起。', 'Proofread the notice for run-ons, spelling and end marks. Read it as someone trying to find the object.', 'edit'],
    ],
  },
  {
    title: '把一则消息压成一段', pages: '439–449', genre: 'explanation', project: '长椅换了地方',
    reading: '班报短讯 · A Bench on the Move',
    model: 'A Bench on the Move\nBy Fin, School News\n\nAt the school fair, the garden club wanted a place for visitors to rest. The members carried a yellow bench to the gate. Someone tied a red balloon to each end. By lunch, the bench was still empty.\n\nTwo club members watched the visitors. Families paused by the bean tunnel to wait for children who were exploring inside. Some adults sat on the grass there. At the gate, everyone hurried past with bags and maps.\n\nThe club moved the bench beside the tunnel. Before the members could tie the balloons back on, a grandfather and two little girls had taken the first seats.',
    notice: '试着分别去掉气球和等孩子的家长。哪一项删掉后，读者就不懂长椅为什么要搬了？',
    days: [
      ['给每段贴一个标签', '每读完一段就想一个短语，抓住问题、观察和结果。只有气球颜色这样的零散信息，很难让人想起整段。', 'Give each news paragraph a short label. Name one colorful detail a brief summary can leave out.', 'note'],
      ['主题句带出变化', '把三条标签合起来想，报道最重要的变化是什么？用自己的话写一句，点出报道题名和主要行动。', 'Open your summary with the article title and the main change the club made.', 'write'],
      ['分清主要细节和例子', '大人坐在草地上是证据，家长需要停下等人才是它说明的意思。选能解释搬迁原因的事实接到首句后。', 'Explain the problem at the gate and what the club noticed by the tunnel. Use your own words.', 'write'],
      ['让最后一句有工作做', '按发现问题、观察人群、确认结果的顺序检查正文。最后写出一件能判断新地点是否合适的事。', 'End with evidence from the new location. Reorder any confusing details and remove your personal opinion.', 'revise'],
      ['还原成一个段落', '检查 beside 和 at 后的地点有没有颠倒。原文题名保留大写和引号，正文用完整句，合成一个紧凑的段落。', 'Check the title, places and sentence boundaries against the article. Read the finished summary as one paragraph.', 'edit'],
    ],
  },
  {
    title: '只用一个段落写现场', pages: '51–54', genre: 'description', project: '闭着眼睛认地方',
    model: 'I know our little laundry room by ear. Above my head, wet sleeves slap the window in the wind. Beside me, a washing machine hums through its teeth and sends a shiver through my knees. Down by my toes, a loose button spins on the tiles and settles with a click. When the humming stops, I can finally hear the rain.',
    notice: '从头顶、身旁写到脚边。最后安静下来，开头没听见的雨声才冒出来。',
    days: [
      ['给耳朵画张地图', '选一个熟悉的地方，回忆站在一处听见的声音。用 above、beside、behind 等方位词给声音标位置。', 'Choose a place. Map three sounds to their sources and positions. Add one thing you might feel there.', 'note'],
      ['开头留下一种印象', '声音可以让同一个地方显得忙碌或安宁。用一句话写出地点和你最想让人感受到的特点。', 'Write a topic sentence with the place and its mood. Follow it with the first sound on your map.', 'write'],
      ['让声音走过一条路', '按方位带着读者移动。给每个声源挑一个动词，例如纸张 rustles，门闩 clicks，再添一个触觉细节。', 'Continue along your route with two other sounds. Work a touch or vibration into one of the sentences.', 'write'],
      ['把耳朵留到最后', '结尾可以让一个声音突然停下、变近或被盖住。把中间泛泛的 loud noise 换成能听出差别的说法。', 'Close with a change in sound. Read back and sharpen the least distinctive sound in the paragraph.', 'revise'],
      ['朗读时听位置', '只读方位短语，检查路线。再读每句，看看短语后面有没有写清谁发出声音，单数声源的动词形式对不对。', 'Check each sound source and its verb. Fix any incomplete sentence and read the paragraph aloud.', 'edit'],
    ],
  },
  // TE-32 第 7–8 周标题写的是地点。SE 55–62 实为人物描写，把人物放在熟悉的场所中。
  {
    title: '在熟悉的地方画一个人', pages: '55–61', genre: 'description', project: '角落里的好榜样',
    model: 'At the far end of the pool, Coach Bee keeps a small blue stool beside her chair. I admire the way she makes time for the quietest swimmer.\n\nHer silver whistle flashes against a dark shirt. When a swimmer hangs back, Coach Bee tucks the whistle into her pocket and pulls up the stool. Now the swimmer can talk to her without looking up.\n\nYesterday I watched two dripping heads bend over a drawing of a frog kick.',
    notice: '哨子和小凳子都是能看见的细节。直到教练收起哨子坐下来，我们才懂小凳子为什么放在那里。',
    days: [
      ['一个人和一个位置', '想两位你敬佩的人，分别配上最常见到他们的地方。挑一位你亲眼见过他怎样对待别人或做事的人。', 'Pair two people with familiar settings. Pick one and name the quality you want classmates to see.', 'note'],
      ['给感官线索分类', '分别记下看见、听见和触到的线索。记不清的留空。用星号标出最能把人和地点联系起来的一项。', 'Make a sensory list for the person and place. Star a detail that could introduce an action.', 'note'],
      ['从场景走到人物', '开头让同学知道往哪里看，再介绍人物和你特别欣赏的一点。可以只写称呼或昵称。', 'Start your portrait with the setting, introduce the person and tell what you admire.', 'write'],
      ['外貌也能讲性格', '把衣物、神情或姿态放到一个动作里。比如一双磨旧的鞋停在慢跑者身边，细节就有了作用。', 'Write a new paragraph that shows the person at work or at play. Let a physical detail move with the person.', 'write'],
      ['先替读者问一句', '遮住品质词，读者能从动作中推断出什么？找一件亲眼见过的小事，下周用它来支持你的判断。', 'Name the quality a reader could infer now. Plan a specific moment with an action and its effect on someone.', 'note'],
    ],
  },
  {
    title: '从一个动作写到一篇定稿', pages: '60–62、43–49', genre: 'description', project: '角落里的好榜样',
    model: 'The Blue Stool\n\nLast week a little boy stood at the edge of the pool, his hands tucked under his arms. Coach Bee, our swimming teacher, sat down on the blue stool. She listened, drew a frog on a scrap of paper, and made its legs kick with her fingers. The boy tried the kick from the edge. Water spotted the drawing.\n\nI used to think a coach needed a loud whistle. Now I think every coach needs a small stool.',
    notice: '一个动作接一个动作，写到画纸被溅湿就够了。末段对哨子和凳子的新看法，把故事拉回人物。',
    days: [
      ['把计划中的一幕写进来', '接着自己的画像写。单独用一段交代当时有什么小麻烦，人物怎样做，这个动作给谁带来了什么变化。', 'Continue your portrait with a short scene. Show a need, the person’s response and a visible result.', 'write'],
      ['留下最后一个念头', '想想自己也学会了什么，或原先的看法怎样变了。末段借前文的物品或姿势，写出你的新眼光。', 'Add a closing thought that brings back one object or gesture from earlier in the portrait.', 'write'],
      ['让场景服务于人物', '读每段的第一句。把只在介绍场地、没有帮助认识人物的部分缩短。让关键动作慢下来，给它补一个感官细节。', 'Trim a distracting description of the place. Strengthen the moment that best reveals the person’s character.', 'revise'],
      ['给补充说明留两个逗号', 'Kit, my neighbor, waved. 中间的身份说明拿掉后句子仍然完整。检查这类逗号、并列动作和人名，再给画像取标题。', 'Check names, commas around extra information and lists of actions. Put a fitting title on its own line.', 'edit'],
      ['为这篇作品写收藏理由', '作品集可以记录进步。给将来的自己留一张纸条，说清为什么值得保存这一稿，指出哪个地方曾经改过。', 'Write a portfolio note. Quote one detail worth keeping and explain how a revision made the portrait stronger.', 'reflect'],
    ],
  },
  {
    title: '读准题目再定笔', pages: '68–69、387–393', genre: 'description', project: '赶早集的第一站',
    model: 'My friend May and I would head straight for the flower cart at the morning market. I can picture buckets crowding the wheels and a row of sunflowers peering over the striped roof. May would rub a mint leaf between her fingers. I can almost smell its sharp, cool scent from here. We could follow that smell straight to the cart even in a crowd.',
    notice: '每句话都留在同一个摊位。用 would 想象两个朋友的行动。末句再提那股薄荷味，让读者知道这个花摊有多特别。',
    days: [
      ['看懂出题人的动词', '本周题目是 Describe your first stop at a morning market with a friend. Include the stall, your companion and two sensory details. 可以想象。先弄清要写什么、写几项。', 'Identify the task verb and list the required details. How would the task change if the verb were compare?', 'note'],
      ['留出三段时间', '给构思、写作、回读分别留一点时间。先用短语决定摊位、同伴和两种感觉，写下准备在哪个细节上多花时间。', 'Plan a market paragraph in key words. Name the stall and companion, pair two senses with details and choose a focus.', 'note'],
      ['独立写一个段落', '用主题句把读者带到早集第一站。让同伴和摊位发生联系，再用两种感官展开。结尾留一句自己的感受。', 'Describe your first market stop with a friend in one paragraph. Include two sensory details and a closing thought.', 'write'],
      ['对照要求找缺口', '当一次阅卷人，逐项找出摊位、同伴、两种感官。补齐没写到的，去掉逛完市场又去了哪里的内容。', 'Compare the draft with the prompt. Sharpen a weak or missing detail and keep the whole paragraph at one stall.', 'revise'],
      ['用最后几分钟校对', '先读每句的头和尾，再看中间容易拼错的词。想象场景可用 would，真实回忆可用过去时，留意有没有无意间换时间。', 'Check time words, verbs, spelling and end marks. Reread the complete answer once before filing it.', 'edit'],
    ],
  },
]
