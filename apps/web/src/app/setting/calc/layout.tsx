import { Theme } from '@rosie/ui/themes'

export default function CalcSettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Theme appearance="light" accentColor="violet" grayColor="sand" radius="full" hasBackground={false}>
      {children}
    </Theme>
  )
}
