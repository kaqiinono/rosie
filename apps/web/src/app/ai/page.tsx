import { AiAssistantPage } from '@rosie/ai'
import { AiEmbeddedChatPanel } from '@/components/AiEmbeddedChatPanel'

export default function AiPage() {
  return <AiAssistantPage chatPanel={<AiEmbeddedChatPanel />} />
}
