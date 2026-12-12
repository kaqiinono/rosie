'use client'

import { Button, Flex, Grid, Heading } from '@rosie/ui/themes'
import CustomCountInput, { COUNT_OPTIONS } from './CustomCountInput'

interface Props {
  count: number
  onChange: (count: number) => void
}

export default function CalcConfigBar({ count, onChange }: Props) {
  return (
    <Flex direction="column" gap="2" className="@container">
      <Heading as="h3" size="3">总题量</Heading>
      <Grid role="group" aria-label="选择总题量" gap="2" className="grid-cols-3 @[26rem]:grid-cols-6">
        {COUNT_OPTIONS.map((n) => (
          <Button
            key={n}
            type="button"
            color="violet"
            size="3"
            variant={count === n ? 'solid' : 'soft'}
            aria-pressed={count === n}
            className="min-h-11 min-w-0 px-2 font-fredoka text-[17px] tabular-nums"
            onClick={() => onChange(n)}
          >
            {n}
          </Button>
        ))}
        <CustomCountInput appearance="light" count={count} onChange={onChange} size="md" />
      </Grid>
    </Flex>
  )
}
