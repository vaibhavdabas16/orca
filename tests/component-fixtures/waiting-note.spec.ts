// Browser check for dictating a bot item's Waiting note: real components, sample data, stubbed speech.
import { execSync } from 'node:child_process'
import { expect, test } from '@playwright/test'

const COMBO = [process.platform === 'darwin' ? 'Meta' : 'Control', 'e']
const FIELD = 'input[aria-label="Waiting on"]'
const URL = '/fixtures.html?id=activity/inbox/ZTmpWaitDictation:real&theme=light&'
const steps = []
const step = (n, o, f) => steps.push([n, o, f])
async function run(p, [name, opts, fn]) {
  const out = [],
    errors = []
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message.split('\n')[0]))
  await p.goto(URL + opts, { timeout: 120000 })
  const bulk = opts.includes('bulk')
  const x = { p }
  x.openDialog = async () => {
    if (bulk) {
      await p.getByRole('button', { name: 'Move to' }).click()
    } else {
      await p
        .locator('[data-slot=popover-content]')
        .getByRole('button', { name: /^(In progress|Working|Waiting)$/ })
        .first()
        .click()
    }
    await p.getByRole('menuitem', { name: /^Waiting/ }).click()
    await p.waitForSelector(FIELD)
    await p.waitForFunction(
      () => document.activeElement?.getAttribute('aria-label') === 'Waiting on'
    )
  }
  x.st = async (label) =>
    out.push(
      await p.evaluate((label) => {
        const s = window.__speech,
          f = document.querySelector('input[aria-label="Waiting on"]'),
          d = document.querySelector('[data-slot=dialog-content]')
        const pill = document.querySelector('[data-testid=dictation-indicator]')
        let hit = null
        if (pill) {
          const r = pill.getBoundingClientRect()
          const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          hit = !!t && pill.contains(t)
        }
        return JSON.stringify({
          at: label,
          phase: window.__store.getState().dictationState,
          dialog: d?.getAttribute('data-state') ?? 'gone',
          field: f?.value,
          err: d?.querySelector('[role=alert]')?.innerText,
          button: d
            ? [...d.querySelectorAll('[data-slot=dialog-footer] button')].at(-1)?.innerText
            : undefined,
          focus: document.activeElement === f && !!f,
          pill: pill?.innerText.replace(/\s+/g, ' '),
          pillOnTop: hit,
          calls: s.calls.join(),
          term: s.term,
          clipboard: s.clipboard,
          posted: s.posted,
          toasts: [...document.querySelectorAll('[data-sonner-toast]')].map((x) =>
            x.innerText.replace(/\s+/g, ' ')
          )
        })
      }, label)
    )
  x.set = (o) => p.evaluate((o) => Object.assign(window.__speech, o), o)
  x.emit = (k, d) => p.evaluate(([k, d]) => window.__speech.emit(k, d), [k, d])
  x.ctl = (d) =>
    p.evaluate(
      (d) => document.dispatchEvent(new CustomEvent('dictation:control', { detail: d })),
      d
    )
  x.mic = async () => {
    await x.ctl('toggle')
    await p.waitForFunction(
      () => window.__store.getState().dictationState === 'listening' && window.__speech.session
    )
    await p.waitForTimeout(100)
  }
  x.release = () =>
    p.evaluate(() => {
      const s = window.__speech
      s.holdStop = false
      s.releaseStop?.()
    })
  x.say = async () => {
    await x.emit('final', { text: 'The design review on Friday,' })
    await x.emit('partial', { text: 'then the security' })
    await x.wait(150)
  }
  x.wait = (ms) => p.waitForTimeout(ms)
  x.key = (k) => p.keyboard.press(k)
  x.btn = (n) => p.locator('[data-slot=dialog-content]').getByRole('button', { name: n }).click()
  if (bulk) {
    const c = p.getByRole('checkbox', { includeHidden: true })
    await c.first().waitFor({ state: 'attached', timeout: 60000 })
    await p.waitForTimeout(400)
    for (let i = 0; i < 2; i++)
      await p
        .getByRole('checkbox', { name: /Select Sample item/, includeHidden: true })
        .nth(i)
        .dispatchEvent('click')
  } else {
    await p.waitForSelector('[data-slot=popover-content]', { timeout: 60000 })
    await p.waitForTimeout(400)
  }
  try {
    await fn(x)
  } finally {
    console.log(['## ' + name, ...out, ...errors.map((e) => 'PAGEERR ' + e)].join('\n'))
  }
  expect(errors).toEqual([])
  return out.map((l) => JSON.parse(l))
}
const T = { finalText: 'then the security sign-off.' }
const base = async (x, o = {}) => {
  await x.openDialog()
  await x.mic()
  await x.say()
  await x.set({ ...T, ...o })
}
step('enter-partial', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.key('Enter')
  await x.wait(500)
  await x.st('after Enter, engine finishing')
  await x.release()
  await x.wait(600)
  await x.st('engine done')
})
step('click-partial', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.btn('Set Waiting')
  await x.wait(500)
  await x.st('after click')
  await x.release()
  await x.wait(600)
  await x.st('engine done')
})
step('enter-none-empty', 'place=card', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.set(T)
  await x.key('Enter')
  await x.wait(700)
  await x.st('after Enter')
})
step('enter-none-old', 'place=card&old=Legal%20reply', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.set(T)
  await x.key('Enter')
  await x.wait(700)
  await x.st('after Enter')
})
step('silence-typed', 'place=card', async (x) => {
  await x.openDialog()
  await x.p.keyboard.type('Legal reply')
  await x.mic()
  await x.set({ finalText: '' })
  await x.key('Enter')
  await x.wait(700)
  await x.st('first Enter')
  if (await x.p.locator(FIELD).count()) {
    await x.key('Enter')
    await x.wait(400)
    await x.st('second Enter')
  }
})
step('finish-then-enter', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.ctl('stop')
  await x.wait(150)
  await x.st('finished by shortcut')
  await x.key('Enter')
  await x.wait(200)
  await x.release()
  await x.wait(600)
  await x.st('Enter, then engine done')
})
step('engine-error', 'place=card', async (x) => {
  await base(x, { holdStop: true, finalText: '' })
  await x.key('Enter')
  await x.wait(200)
  await x.emit('error', { error: 'boom' })
  await x.release()
  await x.wait(700)
  await x.st('engine failed')
})
step('esc-waiting', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.key('Enter')
  await x.wait(200)
  if (await x.p.locator(FIELD).count()) await x.key('Escape')
  await x.wait(400)
  await x.release()
  await x.wait(300)
  await x.st('Esc while waiting')
})
step('cancel-late-words', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.key('Enter')
  await x.wait(200)
  await x.btn('Cancel')
  await x.wait(400)
  await x.release()
  await x.wait(500)
  await x.st('Cancel while waiting, then words')
})
step('cancel-reopen', 'place=card&old=Legal%20reply', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.say()
  await x.set({ holdStop: true, finalText: '' })
  await x.key('Enter')
  await x.wait(200)
  await x.btn('Cancel')
  await x.wait(350)
  await x.openDialog()
  await x.release()
  await x.wait(600)
  await x.st('reopened before engine done')
})
step('too-long', 'place=card', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.set({ finalText: 'sample words '.repeat(18).trim() })
  await x.key('Enter')
  await x.wait(700)
  await x.st('234 characters')
})
step('too-long-landed', 'place=card', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.emit('final', { text: 'sample words '.repeat(18).trim() })
  await x.wait(200)
  await x.st('234 characters landed')
  await x.key('Enter')
  await x.wait(500)
  await x.st('after Enter')
})
// All words final before Enter, so only the dialog's identity check can stop the send.
const landedOnly = async (x) => {
  await x.openDialog()
  await x.mic()
  await x.emit('final', { text: 'The design review on Friday.' })
  await x.wait(150)
  await x.set({ holdStop: true, finalText: '' })
  await x.key('Enter')
  await x.wait(200)
  await x.btn('Cancel')
  await x.wait(350)
  await x.openDialog()
  await x.p.keyboard.type('Leg')
  await x.release()
  await x.wait(600)
  await x.st('reopened, typing, engine done')
}
step('cancel-reopen-final', 'place=card', landedOnly)
step('bulk-cancel-reopen-final', 'place=bulk', landedOnly)
step('close-animation', 'place=card', async (x) => {
  await base(x, { finalText: '' })
  await x.p.evaluate(() => {
    const f = document.querySelector('input[aria-label="Waiting on"]')
    f.form.requestSubmit()
    setTimeout(() => window.__speech.emit('final', { text: 'then the security sign-off.' }), 40)
  })
  await x.wait(900)
  await x.ctl('stop')
  await x.set({ finalText: '' })
  await x.wait(400)
  await x.st('final 40 ms after submit')
})
step('double-enter', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.key('Enter')
  await x.wait(120)
  await x.key('Enter')
  await x.wait(120)
  await x.release()
  await x.wait(600)
  await x.st('two Enters')
})
step('focus-away', 'place=card', async (x) => {
  await base(x, { holdStop: true })
  await x.key('Enter')
  await x.wait(150)
  await x.p.getByRole('heading', { name: /waiting on/ }).click()
  await x.wait(100)
  await x.release()
  await x.wait(600)
  await x.st('clicked the title while waiting')
})
step('plain-enter', 'place=card', async (x) => {
  await x.openDialog()
  await x.p.keyboard.type('Legal reply')
  await x.key('Enter')
  await x.wait(400)
  await x.st('not dictating')
})
step('plain-empty', 'place=card', async (x) => {
  await x.openDialog()
  await x.btn('Set Waiting')
  await x.wait(300)
  await x.st('not dictating, empty')
})
step('dictating-elsewhere', 'place=card', async (x) => {
  await x.p
    .locator(
      '[data-slot=popover-content] [data-native-chat-composer-scope] button[aria-label="Start dictation"]'
    )
    .click()
  await x.p.waitForFunction(() => window.__store.getState().dictationState === 'listening')
  await x.openDialog()
  await x.p.keyboard.type('Legal reply')
  await x.key('Enter')
  await x.wait(400)
  await x.st('recording in the comment box')
})
step('cleanup', 'place=card&cleanup=1', async (x) => {
  await base(x)
  await x.key('Enter')
  await x.wait(150)
  await x.st('cleaning: ' + (await x.p.evaluate(() => window.__cleanupAgent)))
  await x.wait(900)
  await x.st('done')
})
step('cleanup-esc', 'place=card&cleanup=1', async (x) => {
  await base(x)
  await x.key('Enter')
  await x.p.waitForFunction(() => window.__speech.calls.includes('cleanup'))
  await x.wait(60)
  await x.st('cleaning')
  await x.key('Escape')
  await x.wait(700)
  await x.st('Esc during cleanup')
  if (await x.p.locator(FIELD).count()) {
    await x.key('Enter')
    await x.wait(400)
    await x.st('second Enter')
  }
})
// The comment box must keep sending after a skipped cleanup, as on main.
step('comment-cleanup-esc', 'place=card&cleanup=1', async (x) => {
  await x.p
    .locator(
      '[data-slot=popover-content] [data-native-chat-composer-scope] [contenteditable=true],[data-slot=popover-content] [data-native-chat-composer-scope] textarea'
    )
    .first()
    .click()
  await x.mic()
  await x.emit('final', { text: 'The design review on Friday.' })
  await x.wait(150)
  await x.key('Enter')
  await x.p.waitForFunction(() => window.__speech.calls.includes('cleanup'))
  await x.wait(60)
  await x.st('cleaning')
  await x.key('Escape')
  await x.wait(700)
  await x.st('comment box, Esc during cleanup')
})
step('bulk', 'place=bulk', async (x) => {
  await base(x)
  await x.key('Enter')
  await x.wait(800)
  await x.st('two items')
})
step('bulk-cancel-reopen', 'place=bulk', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.say()
  await x.set({ holdStop: true, finalText: '' })
  await x.key('Enter')
  await x.wait(200)
  if (await x.p.locator(FIELD).count()) {
    await x.btn('Cancel')
    await x.wait(350)
  }
  await x.openDialog()
  await x.p.keyboard.type('Leg')
  await x.release()
  await x.wait(600)
  await x.st('same selection reopened, typing')
})
const cleaning = (x) => x.p.waitForFunction(() => window.__speech.calls.includes('cleanup'))
// Seat-requested: the old cleanup still runs while the same selection is reopened.
step('bulk-reopen-esc-old-cleanup', 'place=bulk&cleanup=1', async (x) => {
  await x.openDialog()
  await x.mic()
  await x.emit('final', { text: 'The design review on Friday.' })
  await x.wait(150)
  await x.set({ cleanupMs: 4000 })
  await x.key('Enter')
  await cleaning(x)
  await x.btn('Cancel')
  await x.wait(350)
  await x.openDialog()
  await x.p.keyboard.type('Leg')
  await x.wait(60)
  await x.st('reopened, old cleanup running')
  await x.key('Escape')
  await x.wait(600)
  await x.st('Esc during old cleanup')
  await x.key('Enter')
  await x.wait(400)
  await x.st('new press')
})
step('error-reopen', 'place=card', async (x) => {
  await base(x, { holdStop: true, finalText: '' })
  await x.key('Enter')
  await x.wait(200)
  await x.emit('error', { error: 'boom' })
  await x.release()
  await x.wait(500)
  await x.btn('Cancel')
  await x.wait(350)
  await x.openDialog()
  await x.p.keyboard.type('Legal reply')
  await x.key('Enter')
  await x.wait(400)
  await x.st('reopened after failure')
})
const term = async (x) => {
  await x.p.locator('.xterm-helper-textarea').focus()
  await x.mic()
  await x.emit('final', { text: 'list files' })
  await x.wait(150)
  await x.key('Enter')
  await cleaning(x)
  await x.wait(60)
}
step('terminal-cleanup-esc', 'place=bulk&cleanup=1&term=1', async (x) => {
  await term(x)
  await x.st('cleaning')
  await x.key('Escape')
  await x.wait(700)
  await x.st('terminal, Esc during cleanup')
})
// Real hold gesture: keydown starts, keyup stops.
const hold = async (x) => {
  await x.openDialog()
  for (const k of COMBO) await x.p.keyboard.down(k)
  await x.p.waitForFunction(
    () => window.__store.getState().dictationState === 'listening' && window.__speech.session
  )
  await x.wait(400)
  await x.say()
  await x.set({ ...T, holdStop: true })
}
const letGo = async (x) => {
  for (const k of [...COMBO].reverse()) await x.p.keyboard.up(k)
}
step('hold-release-enter', 'place=card&mode=hold', async (x) => {
  await hold(x)
  await letGo(x)
  await x.wait(100)
  await x.key('Enter')
  await x.wait(200)
  await x.st('released, Enter, engine finishing')
  await x.release()
  await x.wait(600)
  await x.st('engine done')
})
step('hold-click', 'place=card&mode=hold', async (x) => {
  await hold(x)
  await x.btn('Set Waiting')
  await x.wait(200)
  await x.st('clicked while holding')
  await letGo(x)
  await x.release()
  await x.wait(600)
  await x.st('engine done')
})
// One physical press: repeated keydowns with no keyup.
const hold1 = async (x, ms) => {
  for (let t = 0; t < ms; t += 50) {
    await x.p.keyboard.down('Enter')
    await x.wait(50)
  }
  await x.p.keyboard.up('Enter')
}
step('held-enter-silence', 'place=card', async (x) => {
  await x.openDialog()
  await x.p.keyboard.type('Legal reply')
  await x.mic()
  await x.set({ finalText: '', stopMs: 300 })
  await hold1(x, 900)
  await x.wait(300)
  await x.st('held Enter through silence')
  if (await x.p.locator(FIELD).count()) {
    await x.key('Enter')
    await x.wait(400)
    await x.st('fresh Enter')
  }
})
step('empty-while-other-stops', 'place=card', async (x) => {
  await x.p
    .locator(
      '[data-slot=popover-content] [data-native-chat-composer-scope] button[aria-label="Start dictation"]'
    )
    .click()
  await x.p.waitForFunction(
    () => window.__store.getState().dictationState === 'listening' && window.__speech.session
  )
  await x.set({ holdStop: true })
  await x.ctl('stop')
  await x.openDialog()
  await x.key('Enter')
  await x.wait(200)
  await x.st('empty Enter while the comment box finishes')
  await x.release()
})
step('held-enter-error', 'place=card', async (x) => {
  await base(x, { holdStop: true, finalText: '' })
  const h = hold1(x, 900)
  await x.wait(250)
  await x.emit('error', { error: 'boom' })
  await x.release()
  await h
  await x.wait(300)
  await x.st('held Enter through a failure')
})
step('held-enter-on-button', 'place=card', async (x) => {
  await base(x, { holdStop: true, finalText: '' })
  await x.p
    .locator('[data-slot=dialog-content]')
    .getByRole('button', { name: 'Set Waiting' })
    .focus()
  const h = hold1(x, 900)
  await x.wait(250)
  await x.emit('error', { error: 'boom' })
  await x.release()
  await h
  await x.wait(300)
  await x.st('held Enter on the button through a failure')
  if (await x.p.locator(FIELD).count()) {
    await x.key('Enter')
    await x.wait(400)
    await x.st('fresh Enter')
  }
})
step('held-enter-words', 'place=card', async (x) => {
  await base(x, { stopMs: 300 })
  await hold1(x, 900)
  await x.wait(300)
  await x.st('held Enter through success')
})
step('cleanup-failed', 'place=card&cleanup=1', async (x) => {
  await base(x, { cleanupResult: { status: 'failed', reason: 'mock' } })
  await x.key('Enter')
  await x.wait(900)
  await x.st('cleanup failed')
})
step('comment-cleanup-failed', 'place=card&cleanup=1', async (x) => {
  await x.p
    .locator(
      '[data-slot=popover-content] [data-native-chat-composer-scope] [contenteditable=true],[data-slot=popover-content] [data-native-chat-composer-scope] textarea'
    )
    .first()
    .click()
  await x.mic()
  await x.emit('final', { text: 'The design review on Friday.' })
  await x.wait(150)
  await x.set({ cleanupResult: { status: 'failed', reason: 'mock' } })
  await x.key('Enter')
  await x.wait(900)
  await x.st('comment box, cleanup failed')
})

// Recorded from 30 macOS cases. Not compared: the pill's text and position, request ids, and the engine calls of mid-wait snapshots.
// A dialog still animating closed counts as gone.
const RECORDED = {
  'enter-none-empty': [
    {
      at: 'after Enter',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [{ status: 'waiting', note: 'then the security sign-off.', items: 1 }],
      toasts: []
    }
  ],
  'enter-none-old': [
    {
      at: 'after Enter',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [{ status: 'waiting', note: 'then the security sign-off.', items: 1 }],
      toasts: []
    }
  ],
  'click-partial': [
    {
      at: 'after click',
      phase: 'stopping',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Finishing…',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'engine done',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'enter-partial': [
    {
      at: 'after Enter, engine finishing',
      phase: 'stopping',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Finishing…',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'engine done',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'finish-then-enter': [
    {
      at: 'finished by shortcut',
      phase: 'stopping',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Set Waiting',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'Enter, then engine done',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'silence-typed': [
    {
      at: 'first Enter',
      phase: 'idle',
      dialog: 'open',
      field: 'Legal reply',
      button: 'Set Waiting',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: ['No speech detected.']
    },
    {
      at: 'second Enter',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [{ status: 'waiting', note: 'Legal reply', items: 1 }],
      toasts: ['No speech detected.']
    }
  ],
  'esc-waiting': [
    {
      at: 'Esc while waiting',
      phase: 'idle',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,cancel',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'engine-error': [
    {
      at: 'engine failed',
      phase: 'error',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'cancel-late-words': [
    {
      at: 'Cancel while waiting, then words',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: ['then the security sign-off.'],
      posted: [],
      toasts: ["Dictation couldn't be inserted, so it was copied to the clipboard."]
    }
  ],
  'too-long': [
    {
      at: '234 characters',
      phase: 'idle',
      dialog: 'open',
      field:
        'sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words',
      err: 'Too long · 233/200',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'too-long-landed': [
    {
      at: '234 characters landed',
      phase: 'listening',
      dialog: 'open',
      field:
        'sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words',
      button: 'Set Waiting',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'after Enter',
      phase: 'idle',
      dialog: 'open',
      field:
        'sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words sample words',
      err: 'Too long · 233/200',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'cancel-reopen': [
    {
      at: 'reopened before engine done',
      phase: 'idle',
      dialog: 'open',
      field: 'Legal reply',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'double-enter': [
    {
      at: 'two Enters',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'cancel-reopen-final': [
    {
      at: 'reopened, typing, engine done',
      phase: 'idle',
      dialog: 'open',
      field: 'Leg',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'close-animation': [
    {
      at: 'final 40 ms after submit',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'bulk-cancel-reopen-final': [
    {
      at: 'reopened, typing, engine done',
      phase: 'idle',
      dialog: 'open',
      field: 'Leg',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'focus-away': [
    {
      at: 'clicked the title while waiting',
      phase: 'idle',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Set Waiting',
      focus: false,
      calls: 'start,stop',
      clipboard: ['then the security sign-off.'],
      posted: [],
      toasts: ["Dictation couldn't be inserted, so it was copied to the clipboard."]
    }
  ],
  'plain-enter': [
    {
      at: 'not dictating',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: '',
      clipboard: [],
      posted: [{ status: 'waiting', note: 'Legal reply', items: 1 }],
      toasts: []
    }
  ],
  'dictating-elsewhere': [
    {
      at: 'recording in the comment box',
      phase: 'listening',
      dialog: 'gone',
      focus: false,
      calls: 'start',
      clipboard: [],
      posted: [{ status: 'waiting', note: 'Legal reply', items: 1 }],
      toasts: []
    }
  ],
  'plain-empty': [
    {
      at: 'not dictating, empty',
      phase: 'idle',
      dialog: 'open',
      field: '',
      err: 'This field is required.',
      button: 'Set Waiting',
      focus: true,
      calls: '',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  cleanup: [
    {
      at: 'cleaning: claude',
      phase: 'stopping',
      dialog: 'open',
      field: '',
      button: 'Finishing…',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'done',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop,cleanup',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'THE DESIGN REVIEW ON FRIDAY, THEN THE SECURITY SIGN-OFF.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'comment-cleanup-esc': [
    {
      at: 'cleaning',
      phase: 'stopping',
      dialog: 'gone',
      focus: false,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'comment box, Esc during cleanup',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop,cleanup',
      clipboard: [],
      posted: [
        {
          method: 'bots.items.owner.comment',
          botId: 'bot-cos',
          item: 'uid-2910',
          text: 'The design review on Friday.',
          plain: true
        }
      ],
      toasts: ['Something went wrong. Try again.']
    }
  ],
  bulk: [
    {
      at: 'two items',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 2
        }
      ],
      toasts: []
    }
  ],
  'cleanup-esc': [
    {
      at: 'cleaning',
      phase: 'stopping',
      dialog: 'open',
      field: '',
      button: 'Finishing…',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'Esc during cleanup',
      phase: 'idle',
      dialog: 'open',
      field: 'The design review on Friday, then the security sign-off.',
      button: 'Set Waiting',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'second Enter',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop,cleanup',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'bulk-cancel-reopen': [
    {
      at: 'same selection reopened, typing',
      phase: 'idle',
      dialog: 'open',
      field: 'Leg',
      button: 'Set Waiting',
      focus: true,
      calls: 'start,stop',
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'terminal-cleanup-esc': [
    {
      at: 'cleaning',
      phase: 'stopping',
      dialog: 'gone',
      focus: false,
      term: [],
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'terminal, Esc during cleanup',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop,cleanup',
      term: ['list files', '<Enter>'],
      clipboard: [],
      posted: [],
      toasts: []
    }
  ],
  'error-reopen': [
    {
      at: 'reopened after failure',
      phase: 'error',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [{ status: 'waiting', note: 'Legal reply', items: 1 }],
      toasts: []
    }
  ],
  'bulk-reopen-esc-old-cleanup': [
    {
      at: 'reopened, old cleanup running',
      phase: 'stopping',
      dialog: 'open',
      field: 'Leg',
      button: 'Set Waiting',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'Esc during old cleanup',
      phase: 'idle',
      dialog: 'open',
      field: 'Leg',
      button: 'Set Waiting',
      focus: true,
      clipboard: ['The design review on Friday.'],
      posted: [],
      toasts: ["Dictation couldn't be inserted, so it was copied to the clipboard."]
    },
    {
      at: 'new press',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop,cleanup',
      clipboard: ['The design review on Friday.'],
      posted: [{ status: 'waiting', note: 'Leg', items: 2 }],
      toasts: ["Dictation couldn't be inserted, so it was copied to the clipboard."]
    }
  ],
  'hold-release-enter': [
    {
      at: 'released, Enter, engine finishing',
      phase: 'stopping',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Finishing…',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'engine done',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ],
  'hold-click': [
    {
      at: 'clicked while holding',
      phase: 'stopping',
      dialog: 'open',
      field: 'The design review on Friday,',
      button: 'Finishing…',
      focus: true,
      clipboard: [],
      posted: [],
      toasts: []
    },
    {
      at: 'engine done',
      phase: 'idle',
      dialog: 'gone',
      focus: false,
      calls: 'start,stop',
      clipboard: [],
      posted: [
        {
          status: 'waiting',
          note: 'The design review on Friday, then the security sign-off.',
          items: 1
        }
      ],
      toasts: []
    }
  ]
}
const comparable = (rows) =>
  rows.map(({ pill, pillOnTop, ...r }, n) => {
    if (r.dialog === 'closed') {
      r.dialog = 'gone'
      r.focus = false
      delete r.field
      delete r.button
      delete r.err
    }
    if (n < rows.length - 1) delete r.calls
    r.posted = r.posted.map(({ requestId, ...q }) => q)
    return r
  })
const WHOLE = 'The design review on Friday, then the security sign-off.',
  HALF = 'The design review on Friday,'
const saved = (note, items = 1) => [{ status: 'waiting', note, items }]
const kept = (r, field) =>
  expect(r).toMatchObject({ posted: [], dialog: 'open', field, focus: true, button: 'Set Waiting' })
const closed = (r, posted) => {
  expect(r.posted).toEqual(posted)
  expect(r.dialog).not.toBe('open')
}
const FIXED = {
  'held-enter-silence': ([a, b]) => {
    kept(a, 'Legal reply')
    closed(b, saved('Legal reply'))
  },
  'held-enter-error': ([a]) => kept(a, HALF),
  'held-enter-on-button': ([a, b]) => {
    kept(a, HALF)
    closed(b, saved(HALF))
  },
  'held-enter-words': ([a]) => closed(a, saved(WHOLE)),
  'cleanup-failed': ([a]) => closed(a, saved(WHOLE)),
  'comment-cleanup-failed': ([a]) =>
    expect(a.posted).toMatchObject([
      { method: 'bots.items.owner.comment', text: 'The design review on Friday.' }
    ]),
  'empty-while-other-stops': ([a]) =>
    expect(a).toMatchObject({ posted: [], dialog: 'open', err: 'This field is required.' }),
  'enter-partial': ([a, b]) => {
    expect(a).toMatchObject({ button: 'Finishing…', posted: [], dialog: 'open' })
    closed(b, saved(WHOLE))
  },
  'click-partial': ([a, b]) => {
    expect(a).toMatchObject({ button: 'Finishing…', posted: [], dialog: 'open' })
    closed(b, saved(WHOLE))
  },
  'plain-empty': ([a]) =>
    expect(a).toMatchObject({ err: 'This field is required.', button: 'Set Waiting', posted: [] }),
  bulk: ([a]) => closed(a, saved(WHOLE, 2))
}
// Compile the page once so no case pays for a cold start.
test.beforeAll(async ({ browser }) => {
  test.setTimeout(240000)
  console.log(
    'commit',
    execSync('git rev-parse HEAD').toString().trim(),
    'browser',
    browser.version(),
    process.platform
  )
  const p = await browser.newPage()
  await p.goto(test.info().project.use.baseURL + URL + 'place=card', { timeout: 180000 })
  await p.waitForSelector('[data-slot=popover-content]', { timeout: 60000 })
  await p.close()
})
test('every case is checked', () => {
  expect(steps).toHaveLength(37)
  for (const [n] of steps) expect(n in RECORDED || n in FIXED).toBe(true)
  expect(Object.keys({ ...RECORDED, ...FIXED })).toHaveLength(37)
})
for (const s of steps)
  test(s[0], async ({ page }) => {
    const rows = await run(page, s)
    FIXED[s[0]]?.(rows)
    if (RECORDED[s[0]]) expect(comparable(rows)).toEqual(RECORDED[s[0]])
  })
