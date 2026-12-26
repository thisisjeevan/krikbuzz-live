import { useState } from 'react'
import { Bell } from 'lucide-react'
import { api } from './live'
export function Alerts() {
  const [msg, set] = useState('')
  async function enable() {
    try {
      if (!('serviceWorker' in navigator && 'PushManager' in window))
        return set('Push unavailable in this browser.')
      const { key } = await api('/api/push')
      if (!key) return set('Wicket alerts require server push keys.')
      const reg = await navigator.serviceWorker.ready
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
      await api('/api/push', sub.toJSON())
      set('Wicket notifications enabled. Manage them in browser settings.')
    } catch {
      set('Notifications unavailable. Check your browser permissions.')
    }
  }
  return (
    <div>
      <button onClick={enable}>
        <Bell size={16} /> Wicket alerts
      </button>
      <small role="status">{msg}</small>
    </div>
  )
}
