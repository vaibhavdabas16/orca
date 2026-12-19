// Browser check only: real item card, list, dialog and dictation controller; sample data, stubbed speech.
import { useState } from 'react'
import { CircleHelp } from 'lucide-react'
import { Toaster } from '@/components/ui/sonner'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { fixtureCos } from '../../../component-fixtures/fixture-bot-panel'
import { stubBots } from '../../../component-fixtures/fixture-bots'
import { makeTestBotItem } from '../../../../../shared/bots/bot-item.test-fixture'
import { groupBotItems } from '../../../../../shared/bots/bot-item-groups'
import { resolveDictationCleanupAgent } from '../../../../../shared/speech/dictation/dictation-cleanup'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { BotItemBody } from '@/components/bots/items/BotItemView'
import { BotItemsList } from '@/components/bots/items/BotItemsList'
import { DictationController } from '@/components/dictation/DictationController'
import { registerDictationTerminalTarget } from '@/components/dictation/dictation-insertion-target'
import { useAppStore } from '@/store'
import { ActivityInboxRow } from './ActivityInboxRow'
import { ActivityInboxBotItemPopoverFrame } from './ActivityInboxBotItemPopover'

const NOW = Date.now()
const q = new URLSearchParams(location.search)
const bulk = q.get('place') === 'bulk'
const item = makeTestBotItem(2910, {
  title: 'Sample item: choose a rollout plan',
  description: 'Mock data for a fixture.',
  status: q.get('old') ? 'waiting' : 'working',
  createdAt: NOW - 3_600_000,
  lastActivityAt: NOW - 60_000,
  ...(q.get('old') ? { wait: { text: q.get('old')!, at: NOW - 60_000 } as any } : {})
})
const two = [
  item,
  makeTestBotItem(2911, {
    title: 'Sample item: second',
    status: 'working',
    createdAt: NOW,
    lastActivityAt: NOW - 70_000
  })
]
const noop = (): void => {}
type L = (d: any) => void
function stubSpeech(): void {
  const w = window as any
  const ls: Record<string, Set<L>> = {
    partial: new Set(),
    final: new Set(),
    pending: new Set(),
    stopped: new Set(),
    error: new Set()
  }
  const on = (k: string) => (fn: L) => {
    ls[k].add(fn)
    return () => ls[k].delete(fn)
  }
  const s: any = { session: null, calls: [], clipboard: [], posted: [], holdStop: false }
  s.emit = (k: string, d: object) => ls[k].forEach((fn) => fn({ sessionId: s.session, ...d }))
  w.__speech = s
  w.__store = useAppStore
  Object.assign(w.api.speech, {
    getCatalog: async () => [],
    getModelStates: async () => [{ id: 'mock', status: 'ready' }],
    onPartialTranscript: on('partial'),
    onFinalTranscript: on('final'),
    onSpeechPending: on('pending'),
    onStopped: on('stopped'),
    onError: on('error'),
    startDictation: async (_m: string, _c: unknown, id: string) => {
      s.session = id
      s.calls.push('start')
    },
    feedAudio: async () => false,
    stopDictation: async () => {
      s.calls.push('stop')
      if (s.stopMs) await new Promise((r) => setTimeout(r, s.stopMs))
      if (s.holdStop)
        await new Promise<void>((r) => {
          s.releaseStop = r
        })
      if (s.finalText) s.emit('final', { text: s.finalText })
      s.emit('stopped', {})
    },
    cancelDictation: async () => {
      s.calls.push('cancel')
      s.emit('stopped', {})
    },
    cleanUpDictation: async (t: string) => {
      s.calls.push('cleanup')
      await new Promise((r) => setTimeout(r, s.cleanupMs ?? 400))
      if (s.cleanupResult) return s.cleanupResult
      return { status: 'cleaned', text: t.toUpperCase(), agentLabel: 'a', model: 'm', elapsedMs: 1 }
    }
  })
  w.api.ui.writeClipboardText = async (t: string) => {
    s.clipboard.push(t)
  }
}
const view = {
  item,
  events: [],
  eventsRead: true,
  refreshed: true,
  hasEarlier: false,
  failed: false,
  deleted: false,
  loadEarlier: noop,
  retry: noop
}
function Harness(): React.JSX.Element {
  const [open, setOpen] = useState(!bulk)
  return (
    <div className="flex h-[700px] bg-background text-foreground">
      <div className="w-[300px] shrink-0 bg-worktree-sidebar p-2 @container">
        {bulk ? (
          <BotItemsList
            bot={fixtureCos}
            groups={groupBotItems(two, null, NOW, 'e10')}
            seenEventId="e10"
            closedTotal={0}
            onMoreClosed={null}
            staleDays={null}
            now={NOW}
            onOpen={noop}
          />
        ) : (
          <div role="list">
            <ActivityInboxBotItemPopoverFrame
              bot={fixtureCos}
              itemTitle={item.title}
              open={open}
              onOpenChange={setOpen}
              onOpenInBot={noop}
              renderAnchor={(controlsId, anchorRef) => (
                <ActivityInboxRow
                  ref={anchorRef}
                  rowKey="item:fixture"
                  avatar={<BotAvatar bot={fixtureCos} className="size-4 rounded-full" />}
                  title={fixtureCos.name}
                  timestamp={NOW}
                  line={item.title}
                  contextIcon={<CircleHelp className="size-3" aria-hidden />}
                  context="#2910"
                  selected
                  popupExpanded={open}
                  popupControlsId={controlsId}
                  onOpen={() => setOpen((v) => !v)}
                />
              )}
            >
              {(commentRef) => (
                <BotItemBody bot={fixtureCos} item={item} commentRef={commentRef} view={view} />
              )}
            </ActivityInboxBotItemPopoverFrame>
          </div>
        )}
      </div>
      <div className="flex-1 p-4 text-xs text-muted-foreground">
        Workspace
        {q.get('term') ? (
          <div data-terminal-tab-id="t1">
            <div className="pane" data-pane-id="1">
              <textarea className="xterm-helper-textarea" aria-label="Terminal input" />
            </div>
          </div>
        ) : null}
      </div>
      <DictationController />
      <Toaster />
    </div>
  )
}
export const real = defineFixture({
  width: 1180,
  setup: () => {
    stubSpeech()
    stubBots([fixtureCos], undefined, {
      results: { 'bots.items.owner.status': { items: [] } },
      record: (c: any) => {
        if (c.method === 'bots.items.owner.status')
          (window as any).__speech.posted.push({
            status: c.params.status,
            note: c.params.note,
            items: c.params.items.length
          })
        else if (/comment|note/i.test(c.method))
          (window as any).__speech.posted.push({ method: c.method, ...c.params })
      }
    })
    const st = useAppStore.getState()
    const settings = {
      ...st.settings!,
      voice: {
        ...st.settings!.voice!,
        enabled: true,
        sttModel: 'mock',
        dictationMode: (q.get('mode') ?? 'toggle') as 'toggle' | 'hold'
      }
    }
    if (q.get('cleanup')) {
      // Resolve against a consenting agent so the real gate turns cleanup on.
      const agent = resolveDictationCleanupAgent(settings as any)
      ;(window as any).__cleanupAgent = agent
      Object.assign(settings.voice, { aiCleanup: true, aiCleanupConsentAgent: agent })
    }
    useAppStore.setState({ settings })
    if (q.get('term')) {
      const s = (window as any).__speech
      s.term = []
      registerDictationTerminalTarget('t1', {
        insert: async (text) => {
          s.term.push(text)
          return true
        },
        pressEnter: async (_p, still) => {
          if (still()) s.term.push('<Enter>')
        }
      })
    }
  },
  render: () => <Harness />
})
