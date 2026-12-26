
import {
  Film,
  Save,
  Undo2,
  Redo2,
  Download,
  ChevronDown,
  Settings2,
} from 'lucide-react'

import './TopBar.css'

interface TopBarProps {
  projectName: string
  onSave: () => void
  onUndo: () => void
  onRedo: () => void
  onExport: () => void
}

export default function TopBar({
  projectName,
  onSave,
  onUndo,
  onRedo,
  onExport,
}: TopBarProps) {
  return (
    <header className="editor-topbar">

      <div className="topbar-brand">
        <div className="topbar-logo">
          <Film size={21} />
        </div>

        <div className="topbar-brand-text">
          <strong>APNI MOTION</strong>
          <span>STUDIO</span>
        </div>
      </div>

      <div className="topbar-divider" />

      <button className="topbar-project">
        <span>{projectName}</span>
        <ChevronDown size={14} />
      </button>

      <div className="topbar-center">
        <span className="save-indicator" />
        <span>Local Project</span>
      </div>

      <div className="topbar-actions">

        <button
          className="topbar-icon-button"
          onClick={onUndo}
          title="Undo"
        >
          <Undo2 size={17} />
        </button>

        <button
          className="topbar-icon-button"
          onClick={onRedo}
          title="Redo"
        >
          <Redo2 size={17} />
        </button>

        <div className="topbar-divider" />

        <button
          className="topbar-secondary-button"
          onClick={onSave}
        >
          <Save size={15} />
          Save
        </button>

        <button
          className="topbar-settings-button"
          title="Settings"
        >
          <Settings2 size={16} />
        </button>

        <button
          className="topbar-export-button"
          onClick={onExport}
        >
          <Download size={16} />
          Export
        </button>

      </div>
    </header>
  )
}
