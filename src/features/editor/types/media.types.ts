export type MediaKind = 'image' | 'video' | 'audio'

export interface MediaAsset {
  id: string
  name: string
  kind: MediaKind
  mimeType: string
  url: string
  size: number
  file: File
  importedAt: number
}