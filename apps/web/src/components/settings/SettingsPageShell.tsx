import { PageShell, type PageShellProps } from '@rosie/ui'
import { SettingsArtwork, type SettingsArtworkName } from './SettingsArtwork'

export default function SettingsPageShell({
  artwork,
  ...props
}: Omit<PageShellProps, 'icon'> & {
  artwork: SettingsArtworkName
}) {
  return <PageShell {...props} icon={<SettingsArtwork name={artwork} />} />
}
