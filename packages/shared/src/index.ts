export const tools = [
  { id: 'merge', label: 'Merge PDF', group: 'pdf' },
  { id: 'split', label: 'Split PDF', group: 'pdf' },
  { id: 'compress', label: 'Compress PDF', group: 'pdf' },
  { id: 'delete', label: 'Delete PDF Pages', group: 'pdf' },
  { id: 'watermark', label: 'Watermark PDF', group: 'pdf' },
  { id: 'rotate', label: 'Rotate PDF', group: 'pdf' },
  { id: 'organize', label: 'Organize PDF', group: 'pdf' },
  { id: 'extract', label: 'Extract pages', group: 'pdf' },
  { id: 'page-numbers', label: 'Page numbers', group: 'pdf' },
  { id: 'pdf-to-images', label: 'PDF to images', group: 'pdf' },
  { id: 'pdf-to-docx', label: 'PDF to DOCX', group: 'pdf' },
  { id: 'image-to-pdf', label: 'Image to PDF', group: 'image' },
  { id: 'resize-image', label: 'Resize Image', group: 'image' },
  { id: 'crop-image', label: 'Crop Image', group: 'image' },
  { id: 'compress-image', label: 'Compress Image', group: 'image' }
] as const

export type ToolId = (typeof tools)[number]['id']

export const adSlotIds = ['sidebar-1', 'sidebar-2', 'sidebar-3', 'sidebar-4', 'mobile-1'] as const

export type AdSlotId = (typeof adSlotIds)[number]

export const adSlotLabels: Record<AdSlotId, string> = {
  'sidebar-1': 'Desktop placement 1',
  'sidebar-2': 'Desktop placement 2',
  'sidebar-3': 'Desktop placement 3',
  'sidebar-4': 'Desktop placement 4',
  'mobile-1': 'Mobile advertisement'
}

export const feedbackCategories = ['suggestion', 'recommendation', 'comment', 'bug_report', 'other'] as const

export type FeedbackCategory = (typeof feedbackCategories)[number]

export const feedbackStatuses = ['new', 'reviewed', 'resolved', 'archived'] as const

export type FeedbackStatus = (typeof feedbackStatuses)[number]

export function toolOpenEvent(toolId: string) {
  return `tool_open:${toolId}`
}

export function toolSuccessEvent(toolId: string) {
  return `tool_success:${toolId}`
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let size = bytes / 1024
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size >= 10 ? size.toFixed(0) : size.toFixed(1)} ${units[unit]}`
}
