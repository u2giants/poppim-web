import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const DEFAULT_POP_ADMIN_URL = 'https://admin.designflow.app'

export function PopAdminEmbed({
  path,
  params = {},
  title,
  minHeight = 760,
}: {
  path: string
  params?: Record<string, string>
  title: string
  minHeight?: number
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(minHeight)

  const portalBase = useMemo(() => {
    const raw = (import.meta.env.VITE_POP_ADMIN_URL as string | undefined)?.trim() || DEFAULT_POP_ADMIN_URL
    return raw.replace(/\/+$/, '')
  }, [])

  const portalOrigin = useMemo(() => new URL(portalBase).origin, [portalBase])

  const { embedUrl, standaloneUrl } = useMemo(() => {
    const cleanPath = path.startsWith('/') ? path : `/${path}`
    const standalone = new URL(`${portalBase}${cleanPath}`)
    const embed = new URL(`${portalBase}${cleanPath}`)
    for (const [k, v] of Object.entries(params)) {
      if (v) {
        standalone.searchParams.set(k, v)
        embed.searchParams.set(k, v)
      }
    }
    embed.searchParams.set('embed', '1')
    return { embedUrl: embed.toString(), standaloneUrl: standalone.toString() }
  }, [params, path, portalBase])

  const sendToken = useCallback(async () => {
    const targetWindow = iframeRef.current?.contentWindow
    if (!targetWindow || !supabase?.auth?.getSession) return
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (token) {
        targetWindow.postMessage({ type: 'pop-admin:auth', provider: 'supabase', accessToken: token }, portalOrigin)
      }
    } catch {
      // Ignore session lookup errors; iframe provides standalone SSO fallback.
    }
  }, [portalOrigin])

  useEffect(() => {
    let active = true

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== portalOrigin || event.source !== iframeRef.current?.contentWindow) return
      const msg = event.data as { type?: unknown; height?: unknown } | null
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'pop-admin:ready' || msg.type === 'pop-admin:auth-request') {
        void sendToken()
      } else if (msg.type === 'pop-admin:resize' && typeof msg.height === 'number' && Number.isFinite(msg.height)) {
        const next = Math.max(minHeight, Math.min(Math.ceil(msg.height) + 24, 4200))
        setHeight(next)
      }
    }

    window.addEventListener('message', onMessage)
    const subscription =
      typeof supabase?.auth?.onAuthStateChange === 'function'
        ? supabase.auth.onAuthStateChange((_event, nextSession) => {
            const targetWindow = iframeRef.current?.contentWindow
            if (active && targetWindow && nextSession?.access_token) {
              targetWindow.postMessage(
                { type: 'pop-admin:auth', provider: 'supabase', accessToken: nextSession.access_token },
                portalOrigin,
              )
            }
          }).data.subscription
        : null

    return () => {
      active = false
      window.removeEventListener('message', onMessage)
      subscription?.unsubscribe()
    }
  }, [minHeight, portalOrigin, sendToken])

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <a
          href={standaloneUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold"
          style={{ borderColor: '#EAEEF5', color: '#1B2840', background: '#fff' }}
        >
          <span>Open in POP Admin Portal</span>
          <ExternalLink className="size-3.5" />
        </a>
      </div>
      <iframe
        ref={iframeRef}
        src={embedUrl}
        title={title}
        onLoad={() => {
          void sendToken()
        }}
        className="w-full rounded-xl border bg-white"
        style={{ height: `${height}px`, minHeight: `${minHeight}px`, borderColor: '#EAEEF5' }}
        allow="clipboard-write"
      />
    </div>
  )
}
