import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  Upload,
  Image as ImageIcon,
  Video,
  Music2,
  Trash2,
  File,
} from 'lucide-react'

import { useMediaStore } from '../../store/mediaStore'
import type { MediaAsset } from '../../types/media.types'

import './MediaPanel.css'

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function MediaIcon({ kind }: { kind: MediaAsset['kind'] }) {
  if (kind === 'video') return <Video size={22} />
  if (kind === 'audio') return <Music2 size={22} />

  return <ImageIcon size={22} />
}

export default function MediaPanel() {
  const inputRef = useRef<HTMLInputElement>(null)

  const assets = useMediaStore((state) => state.assets)
  const addFiles = useMediaStore((state) => state.addFiles)
  const removeAsset = useMediaStore((state) => state.removeAsset)

  const [isDragging, setIsDragging] = useState(false)
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all')
  const [message, setMessage] = useState('')

  const handleFiles = (files: FileList | File[]) => {
    const selectedFiles = Array.from(files)

    const validFiles = selectedFiles.filter((file) =>
      ['image/', 'video/', 'audio/'].some((prefix) =>
        file.type.startsWith(prefix),
      ),
    )

    if (validFiles.length === 0) {
      setMessage('Please select image, video or audio files.')
      return
    }

    addFiles(validFiles)

    setMessage(
      `${validFiles.length} file(s) imported successfully.`,
    )
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      handleFiles(event.target.files)
    }

    event.target.value = ''
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)

    handleFiles(event.dataTransfer.files)
  }

  const filteredAssets = assets.filter((asset) =>
    filter === 'all' ? true : asset.kind === filter,
  )

  return (
    <div className="media-panel">

      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*,audio/*"
        multiple
        hidden
        onChange={handleInputChange}
      />

      <div
        className={`media-upload-area ${isDragging ? 'dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <div className="media-upload-icon">
          <Upload size={21} />
        </div>

        <strong>Import Media</strong>

        <span>Drag files here or browse</span>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          Browse Files
        </button>

        <small>Images · Videos · Audio</small>
      </div>

      {message && (
        <div className="media-message">
          {message}
        </div>
      )}

      <div className="media-library-heading">
        <div>
          <strong>Media Library</strong>
          <span>{assets.length} files</span>
        </div>
      </div>

      <div className="media-filter-bar">
        {(['all', 'image', 'video', 'audio'] as const).map((item) => (
          <button
            key={item}
            type="button"
            className={filter === item ? 'active' : ''}
            onClick={() => setFilter(item)}
          >
            {item === 'all' ? 'All' : item}
          </button>
        ))}
      </div>

      <div className="media-assets-list">

        {filteredAssets.length === 0 ? (
          <div className="media-empty-state">
            <File size={27} />

            <strong>
              {assets.length === 0
                ? 'Your library is empty'
                : 'No files in this category'}
            </strong>

            <span>
              Import files to see them here.
            </span>
          </div>
        ) : (
          filteredAssets.map((asset) => (
            <div className="media-asset-card" key={asset.id}>

              <div className="media-asset-preview">
                {asset.kind === 'image' ? (
                  <img
                    src={asset.url}
                    alt={asset.name}
                  />
                ) : (
                  <MediaIcon kind={asset.kind} />
                )}
              </div>

              <div className="media-asset-details">
                <strong title={asset.name}>
                  {asset.name}
                </strong>

                <span>
                  {asset.kind.toUpperCase()} · {formatFileSize(asset.size)}
                </span>
              </div>

              <button
                type="button"
                className="media-delete-button"
                title="Remove media"
                onClick={() => removeAsset(asset.id)}
              >
                <Trash2 size={15} />
              </button>

            </div>
          ))
        )}

      </div>

    </div>
  )
}