import { Button, Flex, Popover, Text } from '@rosie/ui/themes'

export function EnglishPlanLevelRule() {
  return <Flex direction="column" gap="1">
    <Text size="2" color="gray">同一账号下，按等级出题的练习、按掌握度进阶的日计划和多日计划、自适应五箱共用单词等级。换教材时，词义和拼写都已确认相同才沿用等级。</Text>
    <Text size="2" color="gray">新词从入门开始，升到 Lv1 后显示等级。每轮按首次作答调整等级，同一天也能升降级。题目自带的字母组合不算提示。</Text>
    <Text size="2" color="gray">必做词两题全对升一级，对一题保持原级，全错降一级。用提示不能升级。</Text>
    <Text size="2" color="gray">预习词每轮一题，答对升一级，答错降一级，用提示保持原级。</Text>
    <Text size="2" color="gray">升到 Lv5 即进阶达标。自适应计划进入 Boss 等待区，日计划和多日计划只练一道独立默写。答错回到 Lv4。用提示保持达标。</Text>
  </Flex>
}

export default function EnglishPlanProgressHelp({ daily, adaptive }: { daily: boolean; adaptive: boolean }) {
  return (
    <Popover.Root>
      <Popover.Trigger>
        <Button type="button" size="1" variant="ghost" color="gray" aria-label="进度怎么算">
          怎么算？
        </Button>
      </Popover.Trigger>
      <Popover.Content align="start" size="1" width="20rem" maxWidth="calc(100vw - 32px)" aria-label="单词计划进度说明">
        <dl className="m-0 grid gap-3">
          <div>
            <dt><Text size="2" weight="bold">计划累计已练</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">
              本计划中练完的必记词和预习词，每词只算一次。{!daily && '换天后保留累计数，当天任务单独计算。'}
              {adaptive && '双题只答了一题时显示进行中。'}
            </Text></dd>
          </div>
          <div>
            <dt><Text size="2" weight="bold">必做已练</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">
              {adaptive ? '答完这个词本轮的题就算已练。未达标词两题，已达标词一题，答错也计入。'
                : '当天的必做词里，至少答过一道题的词数。答错也计入已练。'}
            </Text></dd>
          </div>
          {adaptive && <div>
            <dt><Text size="2" weight="bold">单词等级与进阶达标</Text></dt>
            <dd className="m-0">
              <Text as="p" size="2" color="gray" mb="1">
                词块底部亮几格就是几级，✓ 表示进阶达标。点单词可看等级和课次，切换到「明细」可逐词对照。U6L1 表示第 6 单元第 1 课。
              </Text>
              <EnglishPlanLevelRule />
            </dd>
          </div>}
          <div>
            <dt><Text size="2" weight="bold">{daily ? '独立默写' : '两日默写达标'}</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">
              {daily
                ? '当天的必做词里，逐个字母拼出整词、无提示且首次答对的词数。'
                : '必做词要在两个不同日期逐个字母默写，均无提示且首次答对，最近一次独立默写也要答对。'}
              {adaptive && '这项统计与进阶达标分开计算。'}
            </Text></dd>
          </div>
          <div>
            <dt><Text size="2" weight="bold">预习覆盖</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">
              {adaptive ? '预习词有一次不用提示、首答正确就算覆盖，之后仍会轮流练习。'
                : '全计划的预习词里，至少有一道题首次独立答对的词数。'}
            </Text></dd>
          </div>
        </dl>
      </Popover.Content>
    </Popover.Root>
  )
}
