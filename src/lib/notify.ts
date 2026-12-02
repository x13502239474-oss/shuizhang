import { db } from '../db/db'
import { daysUntil } from './date'
import type { Reminder } from '../types'

const KEY = 'shuizhang:notified'

/** 打开应用时检查当天提醒，仅在用户授权后发送本地通知 */
export async function checkTodayReminders(): Promise<number> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return 0
  const s = await db.settings.get('notifications')
  if (s && s.value === false) return 0
  const reminders = await db.reminders.toArray()
  const today = reminders.filter((r) => daysUntil(r.month, r.day) === 0)
  if (!today.length) return 0

  const stamp = new Date().toISOString().slice(0, 10)
  let sent: Record<string, string> = {}
  try {
    sent = JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    sent = {}
  }
  let count = 0
  for (const r of today) {
    if (sent[r.id] === stamp) continue
    const person = await db.persons.get(r.personId)
    if (!person) continue
    new Notification('水账 · 今日提醒', {
      body: `${person.name} ${r.title || (r.type === 'birthday' ? '生日' : r.type === 'anniversary' ? '纪念日' : '重要日子')}`,
      icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
      tag: r.id,
    })
    sent[r.id] = stamp
    count += 1
  }
  localStorage.setItem(KEY, JSON.stringify(sent))
  return count
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false
  if (Notification.permission === 'granted') return true
  const res = await Notification.requestPermission()
  return res === 'granted'
}

export function notificationSupported(): boolean {
  return typeof Notification !== 'undefined'
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

export type { Reminder }
