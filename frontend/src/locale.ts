import { messages } from './messages.ts'

export type Locale = 'en' | 'zh-CN' | 'ja'
export type Message = keyof typeof messages
const storageKey = 'community.language'
export function asLocale(input: unknown): Locale {
  return input === 'zh-CN' || input === 'ja' ? input : 'en'
}
function initialLanguage(): Locale {
  if (typeof window === 'undefined') return 'en'
  try { return asLocale(localStorage.getItem(storageKey)) } catch { return 'en' }
}
let language = initialLanguage()
const listeners = new Set<() => void>()
export const currentLocale = () => language
export function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => { listeners.delete(callback) }
}
export function selectLocale(value: string) {
  language = asLocale(value)
  try { if (typeof window !== 'undefined') localStorage.setItem(storageKey,language) } catch { /* Private browsing can disable storage. */ }
  for (const callback of listeners) callback()
}
export function translate(locale: Locale, key: Message, args: Record<string,string|number> = {}) {
  const text = locale === 'en' ? key : messages[key][locale === 'ja' ? 1 : 0]
  return text.replace(/\{(\w+)\}/g, (_,name:string) => String(args[name] ?? ''))
}
export const t = (key: Message, args?: Record<string,string|number>) => translate(language,key,args)
export const dateTime = (value: string) => new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))

const terms: Record<string,Message> = {
  OWNER:'Owner', ADMINISTRATOR:'Administrator', MODERATOR:'Moderator', MEMBER:'Member', GUEST:'Guest', BANNED:'Banned',
  READ:'Read', WRITE:'Write', MODERATE:'Moderate', OPEN:'Open', HIDDEN:'Hidden', APPEALED:'Appealed', RESTORED:'Restored',
  UPHELD:'Upheld', DISMISSED:'Dismissed', DISMISS:'Dismiss', HIDE:'Hide', UPHOLD:'Uphold', RESTORE:'Restore',
  DOWN:'Unavailable', OUT_OF_SERVICE:'Out of service', UNKNOWN:'Unknown',
  INVITE:'Invitation', INVITE_REVOKED:'Invitation revoked', INVITE_ACCEPTED:'Invitation accepted', TRANSFER_OWNER:'Ownership transferred',
  REQUEST_ACCEPTED:'Your request was approved', REQUEST_REJECTED:'Your request was declined', INVITATION:'Invitation',
  POST_REPLY:'Someone replied to your post', COMMENT_REPLY:'Someone replied to your comment', ROLE_CHANGED:'Your role changed',
  REPORT_DECIDED:'Report reviewed', APPEAL_REVIEWED:'Appeal reviewed',
  ADMIT:'Admitted member', REMOVE_MEMBER:'Removed member', CREATE_BOARD:'Created board', COMMUNITY_CREATE:'Created community',
  DELEGATE_BOARD:'Assigned moderator', END_BOARD_DUTY:'Revoked board duty', CREATE_ROLE:'Created role', RETIRE_ROLE:'Retired role',
  GRANT_ROLE:'Granted role', REVOKE_ROLE:'Revoked role', REPORT:'Reported content', APPEAL:'Appeal',
}
export function term(code: string): string {
  if (code.startsWith('MEMBERSHIP_')) return t('Role changed to {name}',{name:term(code.slice(11))})
  if (code.startsWith('CHANGE_ROLE_')) return t('Updated role')
  if (code.startsWith('FLAGS_LOCK_')) return t('Updated post settings')
  return t(terms[code] ?? 'Management action')
}
const errors: Record<string, Message> = {
  INVALID_REQUEST:'Invalid request', UNAUTHENTICATED:'Authentication required', FORBIDDEN:'Access denied',
  NOT_FOUND:'Resource unavailable', CONFLICT:'State conflict', HANDLE_UNAVAILABLE:'Handle unavailable',
  REGISTRATION_FORM_EXPIRED:'Reload the registration form and try again.',
  QUOTA_EXHAUSTED:'This resource has reached its limit.', BODY_TOO_LONG:'Posts and replies allow up to 2,000 characters.',
  ACCOUNT_SUSPENDED:'This account is suspended.', REGISTRATION_CLOSED:'Registration is closed.', WRITES_CLOSED:'Posting is paused.',
  AUTH_THROTTLED:'Too many attempts',
}
export function errorText(error: unknown) {
  if (!(error instanceof Error)) return t('Request failed.')
  if ('retryAfter' in error && typeof error.retryAfter==='number' && error.retryAfter>0) return t('Try again in {n} seconds.',{n:error.retryAfter})
  if (Object.hasOwn(errors,error.message)) return t(errors[error.message])
  const http = /^Health check failed \(HTTP (\d{3})\)\.$/.exec(error.message)
  if (http) return t('Health check failed (HTTP {n}).',{n:http[1]})
  return Object.hasOwn(messages,error.message) ? t(error.message as Message) : t('Request failed.')
}
