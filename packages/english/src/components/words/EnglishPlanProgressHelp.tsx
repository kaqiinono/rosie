import { Button, Popover, Text } from '@rosie/ui/themes'

export default function EnglishPlanProgressHelp({ daily }: { daily: boolean }) {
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
            <dt><Text size="2" weight="bold">必做已练</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">当天的必做词里，至少答过一道题的词数。答错也计入已练。</Text></dd>
          </div>
          <div>
            <dt><Text size="2" weight="bold">{daily ? '独立默写' : '默写达标'}</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">
              {daily
                ? '当天的必做词里，首次无提示默写正确的词数。'
                : '全计划的必做词里，两个不同日期首次无提示默写正确，且最近一次独立默写仍然正确的词数。'}
            </Text></dd>
          </div>
          <div>
            <dt><Text size="2" weight="bold">预习覆盖</Text></dt>
            <dd className="m-0"><Text size="2" color="gray">
              全计划的预习词里，至少有一道题首次独立答对的词数。
            </Text></dd>
          </div>
        </dl>
      </Popover.Content>
    </Popover.Root>
  )
}
