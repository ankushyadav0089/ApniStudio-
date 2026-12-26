
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  Application,
  Assets,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Text,
} from 'pixi.js'

import './Canvas.css'

type CanvasStatus = 'loading' | 'ready' | 'error'

const CANVAS_WIDTH = 1920
const CANVAS_HEIGHT = 1080

function makeDraggable(object: Container, app: Application) {
  object.eventMode = 'static'
  object.cursor = 'grab'

  let dragging = false
  let offsetX = 0
  let offsetY = 0

  const moveObject = (event: any) => {
    if (!dragging) return

    object.position.set(
      event.global.x - offsetX,
      event.global.y - offsetY,
    )
  }

  const stopDragging = () => {
    if (!dragging) return

    dragging = false
    app.stage.off('globalpointermove', moveObject)

    object.cursor = 'grab'
    object.alpha = 1
  }

  object.on('pointerdown', (event) => {
    dragging = true

    offsetX = event.global.x - object.x
    offsetY = event.global.y - object.y

    object.cursor = 'grabbing'
    object.alpha = 0.85

    app.stage.on('globalpointermove', moveObject)
  })

  object.on('pointerup', stopDragging)
  object.on('pointerupoutside', stopDragging)
  object.on('pointercancel', stopDragging)
  app.stage.on('pointerup', stopDragging)
}

export default function PixiCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<Application | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [status, setStatus] = useState<CanvasStatus>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [importMessage, setImportMessage] = useState('')

  useEffect(() => {
    const host = hostRef.current

    if (!host) return

    let app: Application | null = null
    let initialized = false
    let disposed = false
    let destroyed = false

    const canvasElement = document.createElement('canvas')
    canvasElement.className = 'pixi-renderer'

    const destroyApp = () => {
      if (app && initialized && !destroyed) {
        destroyed = true
        appRef.current = null

        app.destroy(
          { removeView: true },
          { children: true },
        )
      } else if (!app) {
        canvasElement.remove()
      }
    }

    const initializeCanvas = async () => {
      try {
        const pixiApp = new Application()
        app = pixiApp

        await pixiApp.init({
          canvas: canvasElement,
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          backgroundColor: 0x151a25,
          antialias: true,
          autoDensity: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
        })

        initialized = true

        if (disposed) {
          destroyApp()
          return
        }

        host.replaceChildren(canvasElement)
        appRef.current = pixiApp

        pixiApp.stage.eventMode = 'static'
        pixiApp.stage.hitArea = pixiApp.screen

        // Demo card
        const card = new Container()

        card.position.set(730, 430)

        card.hitArea = new Rectangle(
          0,
          0,
          460,
          190,
        )

        const cardBackground = new Graphics()
          .roundRect(0, 0, 460, 190, 24)
          .fill({ color: 0x7257e8 })

        const cardBorder = new Graphics()
          .roundRect(2, 2, 456, 186, 22)
          .stroke({
            color: 0xc4b4ff,
            width: 3,
            alpha: 0.8,
          })

        const heading = new Text({
          text: 'DRAG ME',
          style: {
            fontFamily: 'Arial',
            fontSize: 58,
            fontWeight: 'bold',
            fill: '#ffffff',
          },
        })

        heading.position.set(112, 48)

        const subtitle = new Text({
          text: 'APNI MOTION STUDIO',
          style: {
            fontFamily: 'Arial',
            fontSize: 20,
            fontWeight: '600',
            fill: '#e1d9ff',
            letterSpacing: 3,
          },
        })

        subtitle.position.set(105, 125)

        card.addChild(
          cardBackground,
          cardBorder,
          heading,
          subtitle,
        )

        pixiApp.stage.addChild(card)

        makeDraggable(card, pixiApp)

        setStatus('ready')
      } catch (error) {
        console.error('PixiJS initialization failed:', error)

        destroyApp()

        if (!disposed) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : 'Canvas initialization failed.',
          )

          setStatus('error')
        }
      }
    }

    void initializeCanvas()

    return () => {
      disposed = true

      if (initialized) {
        destroyApp()
      }
    }
  }, [])

  // Import real image from computer
  const handleImageImport = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]

    if (!file) return

    if (!file.type.startsWith('image/')) {
      setImportMessage('Please select an image file.')
      return
    }

    const currentApp = appRef.current

    if (!currentApp) {
      setImportMessage('Canvas is not ready.')
      return
    }

    const imageUrl = URL.createObjectURL(file)

    try {
      const texture = await Assets.load(imageUrl)

      if (appRef.current !== currentApp) return

      const image = new Sprite(texture)

      // Keep original aspect ratio
      const scale = Math.min(
        1,
        600 / texture.width,
        500 / texture.height,
      )

      image.scale.set(scale)
      image.anchor.set(0.5)

      // Place image in canvas center
      image.position.set(960, 540)

      makeDraggable(image, currentApp)

      currentApp.stage.addChild(image)

      setImportMessage(`Imported: ${file.name}`)
    } catch (error) {
      console.error('Image import failed:', error)
      setImportMessage('Unable to import this image.')
    } finally {
      URL.revokeObjectURL(imageUrl)

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  return (
    <div className="pixi-canvas-shell">

      <div
        className="pixi-canvas-host"
        ref={hostRef}
      />

      <div className="canvas-actions">
        <button
          type="button"
          className="canvas-import-button"
          onClick={() => fileInputRef.current?.click()}
          disabled={status !== 'ready'}
        >
          + Import Image
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={handleImageImport}
        />
      </div>

      {status === 'loading' && (
        <div className="canvas-message">
          Initializing PixiJS Canvas...
        </div>
      )}

      {status === 'error' && (
        <div className="canvas-message canvas-error">
          <strong>Canvas initialization failed</strong>
          <span>{errorMessage}</span>
        </div>
      )}

      {status === 'ready' && (
        <div className="canvas-info">
          PIXIJS ENGINE · 1920 × 1080
        </div>
      )}

      {importMessage && (
        <div className="canvas-import-status">
          {importMessage}
        </div>
      )}

    </div>
  )
}
