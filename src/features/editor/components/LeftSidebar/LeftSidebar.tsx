import { useState } from 'react'
import {
  Image,
  Type,
  Shapes,
  Music2,
} from 'lucide-react'

import MediaPanel from './MediaPanel'
import './LeftSidebar.css'

export type SidebarPanel =
  | 'media'
  | 'text'
  | 'elements'
  | 'audio'

const panels = [
  { id: 'media' as const, label: 'Media', icon: Image },
  { id: 'text' as const, label: 'Text', icon: Type },
  { id: 'elements' as const, label: 'Elements', icon: Shapes },
  { id: 'audio' as const, label: 'Audio', icon: Music2 },
]

export default function LeftSidebar() {
  const [activePanel, setActivePanel] =
    useState<SidebarPanel>('media')

  const activeLabel = panels.find(
    (panel) => panel.id === activePanel,
  )?.label

  return (
    <aside className="editor-left-sidebar">

      <nav className="sidebar-navigation">
        {panels.map((panel) => {
          const Icon = panel.icon

          return (
            <button
              key={panel.id}
              type="button"
              className={`sidebar-nav-item ${
                activePanel === panel.id ? 'active' : ''
              }`}
              onClick={() => setActivePanel(panel.id)}
            >
              <Icon size={19} />
              <span>{panel.label}</span>
            </button>
          )
        })}
      </nav>

      <section className="sidebar-panel-content">

        <div className="sidebar-panel-heading">
          <h2>{activeLabel}</h2>
        </div>

        {activePanel === 'media' && <MediaPanel />}

        {activePanel === 'text' && (
          <div className="sidebar-panel-placeholder">
            <Type size={28} />
            <strong>Text Studio</strong>
            <span>Typography tools will be added here.</span>
          </div>
        )}

        {activePanel === 'elements' && (
          <div className="sidebar-panel-placeholder">
            <Shapes size={28} />
            <strong>Design Elements</strong>
            <span>Shapes and graphics will be added here.</span>
          </div>
        )}

        {activePanel === 'audio' && (
          <div className="sidebar-panel-placeholder">
            <Music2 size={28} />
            <strong>Audio Library</strong>
            <span>Music and sound effects will be added here.</span>
          </div>
        )}

      </section>

    </aside>
  )
}