import type { SpellingMode } from '@rosie/core'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { spellingModes } from '../../utils/spellingTraining'

const descriptions: Record<SpellingMode, string> = {
  smart: '根据每个词的练习记录，自动选择组合、混合或单字母，可跳级。',
  phonics: '优先按拼读组合出糖果，没有合适组合时使用单字母。',
  mixed: '保留一个拼读组合，其余位置逐个拼写。',
  letters: '使用单字母糖果，加入干扰字母。',
}

export default function SpellingModePicker({ value = 'smart', onChange }: {
  value?: SpellingMode
  onChange: (value: SpellingMode) => void
}) {
  return <Flex direction="column" gap="2" mb="4">
    <Text size="2" weight="bold">拼写难度</Text>
    <Flex gap="2" wrap="wrap" role="group" aria-label="拼写难度">
      {(Object.keys(spellingModes) as SpellingMode[]).map(mode =>
        <Button key={mode} type="button" size="2" aria-pressed={value === mode}
          className="min-h-10" color={value === mode ? 'violet' : 'gray'}
          variant={value === mode ? 'solid' : 'soft'} onClick={() => onChange(mode)}>
          {spellingModes[mode]}
        </Button>)}
    </Flex>
    <Text size="2" color="gray">{descriptions[value]}只有单字母整词无提示首答正确才算独立默写达标。</Text>
  </Flex>
}
