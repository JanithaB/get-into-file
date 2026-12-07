import { tools, type ToolId } from '@easydoc/shared'
import { useEffect } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { recordAnalyticsEvent } from './lib/analytics'
import { useWebsiteSettings } from './lib/settings'
import { About, FeedbackForm, Privacy, Terms } from './pages/InfoPages'
import { Shell } from './shell/Shell'
import { ComingSoon } from './tools/ComingSoon'
import { CompressTool } from './tools/CompressTool'
import { ImageToPdfTool, CompressImageTool, CropTool, ResizeTool } from './tools/ImageTools'
import { MergeTool } from './tools/MergeTool'
import { OrganizeTool } from './tools/OrganizeTool'
import { DeleteTool, ExtractTool, RotateTool } from './tools/PageTools'
import { PdfToImagesTool } from './tools/PdfToImagesTool'
import { SplitTool } from './tools/SplitTool'
import { PageNumbersTool, WatermarkTool } from './tools/StampTools'

function ToolRoute() {
  const { toolId } = useParams()
  const known = tools.find(tool => tool.id === toolId)
  if (!known) return <Navigate to="/" replace />
  if (known.id === 'merge') return <MergeTool />
  if (known.id === 'split') return <SplitTool />
  if (known.id === 'compress') return <CompressTool />
  if (known.id === 'delete') return <DeleteTool />
  if (known.id === 'watermark') return <WatermarkTool />
  if (known.id === 'rotate') return <RotateTool />
  if (known.id === 'organize') return <OrganizeTool />
  if (known.id === 'extract') return <ExtractTool />
  if (known.id === 'page-numbers') return <PageNumbersTool />
  if (known.id === 'pdf-to-images') return <PdfToImagesTool />
  if (known.id === 'image-to-pdf') return <ImageToPdfTool />
  if (known.id === 'resize-image') return <ResizeTool />
  if (known.id === 'crop-image') return <CropTool />
  if (known.id === 'compress-image') return <CompressImageTool />
  return <ComingSoon toolId={known.id as ToolId} />
}

export function App() {
  const settings = useWebsiteSettings()

  useEffect(() => {
    document.title = `${settings.siteName} — Simple, private PDF and image tools`
    const description = document.querySelector('meta[name="description"]')
    if (description) {
      description.setAttribute('content', `${settings.siteName} — free PDF and image tools, processed privately in your browser.`)
    }
  }, [settings.siteName])

  useEffect(() => {
    const key = 'easydoc-page-view:/'
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      /* record anyway when storage is blocked */
    }
    recordAnalyticsEvent('page_view')
  }, [])

  if (settings.maintenance) {
    return (
      <div className="maintenance">
        <h1>We'll be back soon</h1>
        <p>{settings.siteName} is currently undergoing maintenance. Please visit again shortly.</p>
      </div>
    )
  }

  return (
    <Shell settings={settings}>
      <Routes>
        <Route path="/" element={<MergeTool />} />
        <Route path="/tools/:toolId" element={<ToolRoute />} />
        <Route path="/about" element={<About />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/feedback" element={<FeedbackForm />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
