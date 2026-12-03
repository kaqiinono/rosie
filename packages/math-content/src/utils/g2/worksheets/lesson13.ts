import { group, variant, type WorksheetLesson, type WorksheetRandom } from './model'

function roadside(r: WorksheetRandom, ends: 0 | 1 | 2) {
  const spaces = r.int(6, 40), distance = r.int(2, 8)
  const rule = ['两端都不种', '起点种树，终点不种', '两端都种'][ends]
  return { text: `一条${spaces * distance}米的直路，从起点起每隔${distance}米在路的一侧种树，${rule}。一共要种多少棵？`, answer: `${spaces + ends - 1}棵` }
}

export default {
  seq: 13, title: '抽屉原理初步与植树问题',
  groups: [
    group('drawer', '抽屉原理', [
      variant('guaranteed', '已知总数求至少同类数', r => {
        const boxes = r.int(3, 12), total = r.int(2 * boxes, 7 * boxes)
        return { text: `把${total}本书任意放到${boxes}个书架上。书最多的一个书架一定至少放了多少本？`, answer: `${Math.ceil(total / boxes)}本` }
      }, ['P1', { id: 'L1', answer: '如果每缸最多1条，8缸最多放8条，放9条时必有一缸至少2条。' }, 'L2-1', { id: 'H1', answer: '一共12种属相，每种属相最多1人时只能容纳12人，所以13人中必有2人属相相同。' }, 'H3']),
      variant('weighted', '分得同样多的至少有几人', r => {
        const groups = r.int(2, 8)
        return { text: `把${6 * groups + 1}颗糖全部发完，每人只拿1颗、2颗或3颗。一定至少有多少人拿到同样多的糖？`, answer: `${groups + 1}人。每种拿法若至多${groups}人，只能发出${6 * groups}颗。拿1颗的有${groups + 1}人、拿2颗和3颗的各${groups}人时正好发完。` }
      }, ['S2']),
      variant('threshold', '反求保证同类所需总数', r => {
        const clubs = r.int(3, 8), goal = r.int(3, 7)
        return { text: `参加活动的同学每人只来自${clubs}个班中的一个，每班人数充足。至少要到场多少人，才能肯定有${goal}人来自同一班？`, answer: `${clubs * (goal - 1) + 1}人` }
      }, ['P2', 'H5']),
      variant('boundary', '判断能否保证并给反例', r => {
        const bins = r.int(3, 8), each = r.int(2, 6), extra = r.int(1, bins - 1)
        return { text: `${bins * each + extra}枚棋子任意放进${bins}个盒子。能保证有一盒至少${each + 1}枚吗？能保证有一盒至少${each + 2}枚吗？说明理由。`, answer: `能保证${each + 1}枚，每盒最多${each}枚时放不完。不能保证${each + 2}枚，例如${extra}盒各${each + 1}枚，其余各${each}枚。` }
      }, [{ id: 'L2', answer: '12人一定能，13人不一定能。26个省各12人、8个省各11人就是反例。' }, { id: 'H2', answer: '7张一定能，8张不一定能。可有两种花色各7张、另两种各6张。' }]),
    ]),
    group('worst', '最不利情况', [
      variant('any', '保证任意一种颜色达到指定数量', r => {
        const colors = r.int(3, 7), target = r.int(2, 6)
        return { text: `袋中装有${colors}种颜色的珠子，每色各有20颗。不看颜色，至少摸出多少颗，才能保证有${target}颗同色？`, answer: `${colors * (target - 1) + 1}颗` }
      }, ['P3', 'L3-1', 'H4']),
      variant('digits', '保证数字重复', r => {
        const target = r.int(2, 5)
        return { text: `一个十进制整数至少要有几位，才能保证有一个数字至少出现${target}次？`, answer: `${10 * (target - 1) + 1}位` }
      }, ['L3', 'P8-5']),
      variant('limited', '某色数量少于目标', r => {
        const target = r.int(4, 8), blue = r.int(1, target - 2)
        return { text: `袋中红球和白球各${target + 4}个，蓝球${blue}个。至少摸出多少个，才能保证有${target}个同色球？`, answer: `${2 * (target - 1) + blue + 1}个` }
      }, [{ id: 'P4', answer: '（1）26个。（2）34个。' }]),
      variant('specified', '保证指定的颜色', r => {
        const red = r.int(6, 12), blue = r.int(3, 9), yellow = r.int(5, 11), target = r.int(1, red - 1)
        return { text: `盒里有红珠${red}颗、蓝珠${blue}颗、黄珠${yellow}颗。闭眼摸珠，至少摸多少颗才能保证有${target}颗红珠？`, answer: `${blue + yellow + target}颗` }
      }, [{ id: 'H10', answer: '（1）35本。（2）25本。' }, { id: 'L7', answer: '（1）42张。（2）31张。（3）23张。' }]),
      variant('all', '保证每一种颜色都有', r => {
        const rare = r.int(2, 5), other = r.int(6, 9), most = r.int(10, 16), required = r.int(1, rare)
        return { text: `袋中有红球${rare}个、蓝球${most}个、黄球${other}个。至少摸出多少个球，才能保证每种颜色都有${required}个或更多？`, answer: `${most + other + required}个` }
      }),
      variant('some-colors', '保证出现几种颜色', r => {
        const red = r.int(12, 16), yellow = r.int(7, 10), blue = r.int(4, 6), white = r.int(1, 3)
        return { text: `盒里有红扣子${red}枚、黄扣子${yellow}枚、蓝扣子${blue}枚和白扣子${white}枚。盲取多少枚才能保证至少出现三种颜色？求最少枚数。`, answer: `${red + yellow + 1}枚` }
      }, [{ id: 'L5', answer: '（1）23个。（2）20个。' }, { id: 'H8', answer: '（1）19个。（2）20个。' }]),
      variant('pairs', '保证配成若干双', r => {
        const colors = r.int(3, 6), goal = r.int(2, 4)
        return { text: `有${colors}种颜色的袜子，每种各20只，同色两只可配一双。至少摸出多少只才能保证配成${goal}双？不同双可以同色。`, answer: `${colors + 2 * (goal - 1) + 1}只` }
      }, ['H9']),
      variant('several-targets', '几种颜色同时达到数量', r => {
        const stock = r.int(7, 14), goal = r.int(2, 5)
        return { text: `四种颜色的积木各有${stock}块。闭眼拿，至少拿多少块，才能保证有两种不同颜色各达到${goal}块？`, answer: `${stock + 3 * (goal - 1) + 1}块` }
      }, ['P5', { id: 'L6', answer: '（1）4只。（2）13只。' }]),
    ]),
    group('constraints', '有数量限制的抽屉问题', [
      variant('capped-sharing', '每人的份数上限不同', r => {
        const cap = r.int(5, 9), total = 4*cap+6+r.int(1, 4)
        return { text: `${total} 个苹果分给 6 人。前两人最多分到 2、4 个，其余四人每人至多 20 个。分得最多的人至少分到几个？`, answer: `${cap+1} 个` }
      }, ['S8']),
      variant('rotatable-digits', '数字可以翻转，保证拼出三位数', r => {
        const eight = r.int(4, 8), six = r.int(5, 8), nine = r.int(6, 9), other = r.int(15, 30)
        const total = eight+six+nine+other
        return { text: `袋中有数字 8 的球 ${eight} 个、6 的球 ${six} 个、9 的球 ${nine} 个，其他数字的球 ${other} 个。6 和 9 可颠倒使用，至少摸几个才能保证有 3 个球能组成 689？`, answer: `${Math.max(total-eight,total-six-nine+1)+1} 个` }
      }, ['S9']),
      variant('positive-grid', '每格至少一粒，保证数量重复', r => {
        const side = r.int(3, 8), cells = 2*side
        return { text: `一排 ${cells} 个格子中每格至少放一粒米。无论怎样分，都有至少三个格子的米粒数一样。米粒总数最多是多少？`, answer: `${side*(side+1)-1} 粒` }
      }, ['S10']),
    ]),
    group('combination', '颜色组合', [
      variant('two', '两色按数量搭配并找重复', r => {
        const draw = r.int(2, 7), times = r.int(2, 5)
        return { text: `黑白棋子各有许多。每次拿${draw}枚，记下黑白各几枚后放回。至少拿几次才能保证其中${times}次的黑白数量完全相同？`, answer: `有${draw + 1}种搭配，至少${(draw + 1) * (times - 1) + 1}次。` }
      }, ['L4', 'H6']),
      variant('three', '三色搭配，可缺色', r => {
        const draw = r.int(2, 6), repeats = r.int(2, 4), combinations = (draw + 1) * (draw + 2) / 2
        return { text: `红、黄、蓝珠子各有许多。每次取${draw}颗，记录三色各有几颗再放回。至少取几次才能保证有${repeats}次的记录一样？`, answer: `${combinations}种搭配，至少${combinations * (repeats - 1) + 1}次。` }
      }, ['L4-1', 'P6']),
      variant('different-totals', '每次取一个或两个', r => {
        const colors = r.int(3, 5), ways = colors + colors * (colors + 1) / 2, people = r.int(ways + 1, 4 * ways)
        return { text: `有${colors}种颜色的球，数量充足。${people}人各取1个或2个。只比较球的个数和各颜色数量，至少有几人的取法相同？`, answer: `有${ways}种搭配，一定至少${Math.ceil(people / ways)}人取法相同。` }
      }, ['S1']),
      variant('take-two-or-three', '取物总数可为两个或三个', r => {
        const people = r.int(33, 99)
        return { text: `红黄蓝三种球数量充足，${people} 人各拿 2 或 3 个。至少有几人所拿的总数和颜色完全相同？`, answer: `${Math.ceil(people / 16)} 人` }
      }, ['S7']),
      variant('all-three', '三色搭配，每色必取', r => {
        const draw = r.int(4, 8), repeats = r.int(2, 4), combinations = (draw - 1) * (draw - 2) / 2
        return { text: `三种口味的糖各有许多。每次共取${draw}颗，每种至少一颗，记录各有几颗后放回。至少取几次才能保证有${repeats}次搭配相同？`, answer: `${combinations}种搭配，至少${combinations * (repeats - 1) + 1}次。` }
      }, ['H7']),
    ]),
    group('line', '直线植树', [
      variant('both', '两端都种', r => roadside(r, 2), ['P9-1', { id: 'L8', answer: '（1）41棵。（2）4米。（3）8米。' }]),
      variant('one', '只种一端', r => roadside(r, 1)),
      variant('neither', '两端都不种', r => roadside(r, 0)),
      variant('alternating', '两种颜色交替排列', r => {
        const n = r.int(5, 18), space = r.int(3, 12)
        return { text: `一排${2 * n + 1}盏灯等距悬挂，红、绿交替，两端均为红灯。相邻两盏红灯之间相距${space}米。从第一盏到最后一盏有多远？`, answer: `${space * n}米` }
      }, ['H12']),
      variant('change-spacing', '改变间距求棵数之差', r => {
        const groups = r.int(3, 12), unit = r.int(2, 6)
        return { text: `直路一侧原来每隔${2 * unit}米种一棵，含两端有${3 * groups + 1}棵。改为每隔${3 * unit}米种一棵，仍含两端。可少种几棵？`, answer: `${groups}棵` }
      }, ['L9', 'P9-3']),
    ]),
    group('ring', '封闭植树', [
      variant('loop', '沿封闭边界等距种一圈', r => {
        const count = r.int(12, 42), gap = r.int(2, 9)
        return { text: `一条长${count * gap}米的环形小路，沿它每隔${gap}米种一棵树，正好一圈。需要种多少棵？`, answer: `${count}棵` }
      }, ['P10-1', 'L18']),
      variant('footprints', '绕圈时重合的标记只算一次', r => {
        const unit = r.int(5, 15), cycles = r.int(3, 10)
        return { text: `甲乙从同一位置同向绕池一周，每走${2 * unit}厘米、${3 * unit}厘米分别作一个记号。两人都恰好回到起点。一圈一共有${4 * cycles}处不同记号（含起点）。池边一圈长多少厘米？`, answer: `${6 * unit * cycles}厘米` }
      }, ['H20']),
      variant('reuse', '改间距后利用已挖树坑', r => {
        const k = r.int(2, 5), unit = r.int(2, 5), done = r.int(2, 3 * k)
        const perimeter = 6 * unit * k
        return { text: `环形花坛周长${perimeter}米，原计划每隔${2 * unit}米挖坑。从起点挖了第1个坑，按顺序共挖了${done}个后，改为从同一起点每隔${3 * unit}米挖坑。新圈一共还要挖多少个坑？`, answer: `${2 * k - (1 + Math.floor((done - 1) / 3))}个` }
      }, ['S3']),
      variant('number-around', '不同起点给同一圈编号', r => {
        const n = r.int(24, 72), offset = r.int(4, 11), small = r.int(2, offset - 1), large = r.int(offset + 2, n - offset)
        return { text: `甲、乙各从不同树出发，顺时针给一圈树从1开始编号，每棵只编一次。甲的${large}号树是乙的${large - offset}号树，甲的${small}号树是乙的${n + small - offset}号树。一圈有多少棵树？`, answer: `${n}棵` }
      }, ['S6']),
      variant('corners', '各边计数后扣除共用顶点', r => {
        const n = r.int(4, 12), m = r.int(3, 8)
        return { text: `沿长方形花坛四边摆花。两条长边各${n + m}盆，两条短边各${n}盆，每条边都计入两端的花，每个角只摆一盆。一共摆了多少盆？`, answer: `${2 * (n + m) + 2 * n - 4}盆` }
      }),
      variant('inner-edges', '共用边与顶点只算一次', r => {
        const n = r.int(3, 9)
        return { text: `花园图中的每条小线段上都种了${n}棵花（含两端）。交点处只种一棵。共有多少棵花？`, figure: { kind: 'svg', viewBox: '0 0 120 78', paths: [{ d: 'M60 5L5 70H115ZM32.5 37.5H87.5L60 70Z' }] }, answer: `6个顶点，加9条小线段中间的花，共${6 + 9 * (n - 2)}棵。` }
      }, [{ id: 'L20', answer: '外圈48朵，整个花园69朵。' }]),
      variant('infill', '相邻两棵之间再栽花', r => {
        const count = r.int(8, 30), perGap = r.int(1, 4), step = r.int(2, 5)
        const gap = (perGap + 1) * step
        return { text: `周长${count * gap}米的水池边每隔${gap}米种一棵柳树。在相邻柳树之间再每隔${step}米种一株花。共需多少棵柳树、多少株花？`, answer: `${count}棵柳树，${count * perGap}株花` }
      }, [{ id: 'L19', answer: '100个女生，间距2米' }, { id: 'L19-1', answer: '红旗50面，黄旗150面' }, { id: 'P10-2', answer: '40棵树，80盆花' }, { id: 'H17', answer: '丁香20株，月季40株，间距2米' }]),
    ]),
    group('interval', '间隔应用', [
      variant('bell', '钟声起点之间的间隔', r => {
        const first = r.int(3, 7), second = r.int(8, 12), seconds = r.int(2, 6)
        return { text: `大钟均匀敲响。从第1声开始到第${first}声开始用了${seconds * (first - 1)}秒。从第1声开始到第${second}声开始一共用多少秒？`, answer: `${seconds * (second - 1)}秒` }
      }, ['L12', 'P11-2']),
      variant('bell-duration', '钟声持续时间与停顿', r => {
        const n = r.int(3, 6), sound = r.int(1, 4), pause = r.int(2, 5), more = r.int(2, 6)
        return { text: `每声钟响持续${sound}秒，相邻两声之间停顿一样久。${n}声从第一声开始到最后一声结束共${n * sound + (n - 1) * pause}秒。敲${n + more}声共用多少秒？`, answer: `${(n + more) * sound + (n + more - 1) * pause}秒` }
      }, ['L13', 'P11-3']),
      variant('saw', '锯木的段数与刀数', r => {
        const length = r.int(2, 5), pieces = r.int(4, 10), minutes = r.int(2, 6)
        return { text: `一根${length * pieces}米长的木料要锯成每段${length}米的小段，每次只锯一处，用${minutes}分钟。总共需要多少分钟？`, answer: `${(pieces - 1) * minutes}分钟` }
      }, ['L14', 'P11-1']),
      variant('many-logs', '多根木头分别锯', r => {
        const logs = r.int(3, 8), pieces = r.int(3, 7), seconds = r.int(2, 5)
        return { text: `${logs}根同样长的木条，每根要锯成${pieces}段。每一锯只锯一根，用${seconds}分钟。共要锯多少次？要用多少分钟？`, answer: `${logs * (pieces - 1)}次，${logs * (pieces - 1) * seconds}分钟` }
      }, ['P9-5', { id: 'L15', answer: '丙最少，用95分钟。' }]),
      variant('floors', '爬楼的层数与层间距', r => {
        const start = r.int(1, 4), first = r.int(2, 5), more = r.int(1, 3), minutes = r.int(2, 4)
        return { text: `每层楼梯都一样长。乐乐匀速从${start}楼爬到${start + first}楼用了${first * minutes}分钟。他从${start}楼爬到${start + first + more}楼要用几分钟？`, answer: `${(first + more) * minutes}分钟` }
      }),
      variant('floor-race', '两人的爬楼速度', r => {
        const slow = r.int(2, 4), fast = slow + r.int(1, 2), rounds = r.int(2, 5)
        return { text: `甲、乙从1楼同时匀速上楼。甲到${1 + slow}楼时乙到${1 + fast}楼。每层楼梯一样长。乙到${1 + rounds * fast}楼时甲到几楼？`, answer: `${1 + rounds * slow}楼` }
      }, ['L11', 'H16', 'P9-4']),
      variant('floor-round-trip', '由上楼和下楼用时反求楼高', r => {
        const intervals = r.int(5, 22), up = r.int(50, 90), down = r.int(20, 45)
        return { text: `小红每上一个楼层间隔用 ${up} 秒，每下一个用 ${down} 秒。从一楼到顶楼立即返回一楼，共用 ${intervals*(up+down)} 秒。这座楼有几层？`, answer: `${intervals+1} 层` }
      }, ['P9-7']),
      variant('markers', '从第几根到第几根', r => {
        const start = r.int(1, 6), end = r.int(10, 25), metres = r.int(3, 12)
        return { text: `沿路每隔${metres}米有一根路灯。从第${start}根走到第${end}根，走了多少米？`, answer: `${(end - start) * metres}米` }
      }, ['P9-2']),
      variant('two-marks', '两种标记重合只切一次', r => {
        const block = r.int(2, 7), blocks = r.int(2, 7)
        const length = 6 * block * blocks
        return { text: `一根${length}厘米的绳子，从同一端分别每隔${2 * block}厘米和${3 * block}厘米作记号。剪开所有内部记号，重合处只剪一次。剪成几段？`, answer: `${4 * blocks}段` }
      }, ['L16', 'H14', 'P11-6']),
      variant('velocity', '由沿路标记算速度', r => {
        const space = r.int(4, 12), perMinute = r.int(4, 9) * 10, minutes = r.int(2, 8)
        return { text: `相邻树木相距${space}米。汽车匀速行驶，从经过第1棵树到经过第${perMinute * minutes + 1}棵树用了${minutes}分钟。汽车每分钟走多少米？`, answer: `${space * perMinute}米` }
      }, ['L10', 'H11']),
      variant('length-frequency', '两端标点后数指定长度的小段', r => {
        const n = r.int(8, 18) * 4, fromLeft = r.int(3, 7), fromRight = r.int(3, 7)
        const marks = new Set([0, n])
        for (let x = fromLeft; x < n; x += fromLeft) marks.add(x)
        for (let x = n - fromRight; x > 0; x -= fromRight) marks.add(x)
        const points = [...marks].sort((a, b) => a - b)
        const lengths = points.slice(1).map((x, i) => x - points[i])
        const wanted = r.pick(lengths)
        return { text: `一根${n}厘米长的木条，自左端起每隔${fromLeft}厘米、自右端起每隔${fromRight}厘米各作一记号。从所有内部记号处锯开，其中恰好长${wanted}厘米的小段有几根？`, answer: `${lengths.filter(length => length === wanted).length}根` }
      }, ['L17', 'H15']),
      variant('parade', '队内与队间两种间隔', r => {
        const groups = r.int(3, 8), rows = r.int(4, 12), inside = r.int(1, 3), between = r.int(4, 8)
        return { text: `有${groups}支队伍排成直线，每队${rows}排。队内相邻两排相距${inside}米，前一队末排与后一队首排相距${between}米。第一队首排到最后一队末排相距多远？`, answer: `${groups * (rows - 1) * inside + (groups - 1) * between}米` }
      }, ['H18', 'S4']),
      variant('passing', '队列整体通过一段路', r => {
        const vehicles = r.int(4, 12), body = r.int(2, 5), space = r.int(3, 8), speed = r.int(3, 8)
        const length = vehicles * body + (vehicles - 1) * space, time = Math.ceil(length / speed) + r.int(3, 8)
        return { text: `车队由${vehicles}辆车排成，每车长${body}米，相邻两车间空${space}米。车队每秒行${speed}米。从第一辆车头进入长${time * speed - length}米的桥，到最后一辆车尾离开桥，共用多少秒？`, answer: `${time}秒` }
      }, [{ id: 'H19', answer: '车队长382米，通过主席台用35秒。' }]),
      variant('positions', '从两端数排队位置', r => {
        const left = r.int(3, 12), gap = r.int(2, 10), tail = r.int(2, 9)
        return { text: `${left + gap + tail}人站成一排。小米从左数第${left}，小禾从右数第${tail + 1}。两人中间有多少人？`, answer: `${gap - 1}人` }
      }, ['P10-3', 'P11-5', { id: 'S5', answer: '（1）44人。（2）39人。（3）47人。' }]),
    ]),
  ],
} satisfies WorksheetLesson
