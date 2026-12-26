import { create } from 'zustand'
import type { MediaAsset, MediaKind } from '../types/media.types'

interface MediaStore {
  assets: MediaAsset[]
  addFiles: (files: File[]) => void
  removeAsset: (id: string) => void
  clearAssets: () => void
}

function getMediaKind(file: File): MediaKind | null {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'

  return null
}

export const useMediaStore = create<MediaStore>((set, get) => ({
  assets: [],

  addFiles: (files) => {
    const newAssets: MediaAsset[] = []

    files.forEach((file) => {
      const kind = getMediaKind(file)

      if (!kind) return

      newAssets.push({
        id: crypto.randomUUID(),
        name: file.name,
        kind,
        mimeType: file.type,
        url: URL.createObjectURL(file),
        size: file.size,
        file,
        importedAt: Date.now(),
      })
    })

    set((state) => ({
      assets: [...state.assets, ...newAssets],
    }))
  },

  removeAsset: (id) => {
    const asset = get().assets.find((item) => item.id === id)

    if (asset) {
      URL.revokeObjectURL(asset.url)
    }

    set((state) => ({
      assets: state.assets.filter((item) => item.id !== id),
    }))
  },

  clearAssets: () => {
    get().assets.forEach((asset) => {
      URL.revokeObjectURL(asset.url)
    })

    set({ assets: [] })
  },
}))