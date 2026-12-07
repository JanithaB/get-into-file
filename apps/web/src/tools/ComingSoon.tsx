import { tools, type ToolId } from '@easydoc/shared'
import { useEffect } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'

export function ComingSoon({ toolId }: { toolId: ToolId }) {
  const tool = tools.find(item => item.id === toolId)

  useEffect(() => {
    recordAnalyticsEvent(`tool_open:${toolId}`)
  }, [toolId])

  return (
    <section className="tool-section">
      <div className="tool-card">
        <div className="tool-heading">
          <div className="tool-icon" aria-hidden="true">◈</div>
          <div>
            <h2>{tool?.label ?? 'Tool'}</h2>
            <p>This conversion is not available in this version yet.</p>
          </div>
        </div>
        <p className="hero-copy left">PDF to DOCX is the one tool that will upload a file, and only to convert it. The other tools run on this device.</p>
      </div>
    </section>
  )
}
