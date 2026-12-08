import './styles/panel.css'
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { App } from './App'
import type { I18nBundle, PanelData, PostMessageFn } from './types'

interface PanelRootProps {
  subscribe: (listener: (data: PanelData) => void) => () => void
  initialData: PanelData | null
  i18n: I18nBundle
  codexLogo: string
  agyLogo: string
  onPost: PostMessageFn
}

function PanelRoot({ subscribe, initialData, i18n, codexLogo, agyLogo, onPost }: PanelRootProps) {
  const [data, setData] = useState<PanelData | null>(initialData)

  useEffect(() => subscribe(setData), [subscribe])

  return (
    <App
      data={data}
      i18n={i18n}
      codexLogo={codexLogo}
      agyLogo={agyLogo}
      onPost={onPost}
    />
  )
}

function createPanel(
  post: PostMessageFn,
  i18n: I18nBundle,
  codexLogo: string,
  agyLogo: string,
): (data: PanelData) => void {
  let latestData: PanelData | null = null
  const listeners = new Set<(data: PanelData) => void>()

  const subscribe = (listener: (data: PanelData) => void) => {
    listeners.add(listener)
    if (latestData) listener(latestData)
    return () => {
      listeners.delete(listener)
    }
  }

  const root = document.getElementById('root')
  if (root) {
    render(
      <PanelRoot
        subscribe={subscribe}
        initialData={latestData}
        i18n={i18n}
        codexLogo={codexLogo}
        agyLogo={agyLogo}
        onPost={post}
      />,
      root,
    )
  }

  return (nextData: PanelData) => {
    latestData = nextData
    for (const listener of listeners) {
      listener(nextData)
    }
  }
}

;(window as unknown as { createPanel: typeof createPanel }).createPanel = createPanel
