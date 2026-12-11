import { DrawPoolManager } from '@/components/settings/DrawPoolManager'
import SettingsPageShell from '@/components/settings/SettingsPageShell'

export default function DrawPoolsPage() {
  return (
    <SettingsPageShell artwork="draw" title="奖惩管理" backHref="/setting" backLabel="返回个人配置">
      <DrawPoolManager />
    </SettingsPageShell>
  )
}
