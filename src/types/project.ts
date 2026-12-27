export interface IProjectScreenshot {
  url: string
  view: 'web' | 'mobile'
  caption: string
}

/** A screenshot in the admin form. `url` stays empty until its upload finishes. */
export interface IScreenshotDraft extends IProjectScreenshot {
  key: string
  fileName: string
  progress: number
  error?: string
}

export interface Project {
  id: string
  title: string
  description: string
  coverImageUrl: string
  createdAt: string
  category?: string
  client?: string
  technologies?: string[]
  challenge?: string
  solution?: string
  keyFeatures?: string[]
  /** Array order is display order; at most `MAX_SCREENSHOTS`. */
  screenshots?: IProjectScreenshot[]
}

/** What the large view keeps in the history entry. */
export interface IViewerHistoryState {
  screenshot?: number
}

export interface ITouchPoint {
  x: number
  y: number
}
