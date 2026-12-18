import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installGameInput, keyCode } from '../src/game-input.js'

test('keyboard normalization prefers physical codes and maps portable browser fallbacks', () => {
  assert.equal(keyCode({ code: 'KeyQ', key: 'a' }), 'KeyQ')
  assert.equal(keyCode({ code: '', key: 'e' }), 'KeyE')
  assert.equal(keyCode({ code: '', key: ']' }), 'BracketRight')
  assert.equal(keyCode({ code: '', key: ' ' }), 'Space')
  assert.equal(keyCode({ code: '', key: 'Shift' }), 'ShiftLeft')
  assert.equal(keyCode({ code: '', key: 'ArrowLeft' }), 'ArrowLeft')
})

test('keyboard intent is routed once and focus loss releases held input', t => {
  const previousWindow = globalThis.window
  const previousDocument = globalThis.document
  const calls = []
  const window = { astraReport: null }
  const document = { hidden: false, body: { classList: { toggle: name => calls.push(['class', name]) } } }
  globalThis.window = window
  globalThis.document = document
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
  })

  const keys = new Set()
  const canvas = { addEventListener() {} }
  const menu = {
    command: code => code === 'KeyE' ? 'KeyJ' : code,
    assigning: false,
    locked: false,
  }
  const input = installGameInput({
    canvas, freeRoam: false, scripted: false, keys, menu,
    session: { input: (...args) => calls.push(['input', ...args]) },
    settings: { sensitivity: 1 }, desk: null, photos: null,
    atlas: { current: () => false }, cinema: { active: false },
    scope: { active: false }, viewer: {}, local: null, fares: null, pulse: null,
    canRightLook: () => false, canWheelLook: () => false,
    isPaused: () => false, isLost: () => false, isLoading: () => false,
    updateAudio: (...args) => calls.push(['audio', ...args]),
    sound: name => calls.push(['sound', name]), look() {}, pulseKey: () => '',
    actions: {
      drive: false, leap() {}, cableAction() {}, changeCamera() {},
      offerLift: () => calls.push(['offer']), serviceCar() {}, openPhoto() {},
      selectPulse() {}, refill() {}, shoot() {}, toggleGraphics() {},
      leaveCinema() {}, leaveStand() {}, cycleDaylight() {}, cycleWeather() {},
      interact() {}, viewerRequest() {}, inDriverView: () => false,
    },
  })

  const event = {
    code: 'KeyE', key: 'e', repeat: false,
    target: { closest: () => false }, preventDefault() {},
  }
  window.onkeydown(event)
  assert.deepEqual(calls.slice(0, 3), [
    ['input', 'KeyJ', true], ['sound', 'unlock'], ['offer'],
  ])
  assert.equal(keys.has('KeyJ'), true)
  window.onkeyup(event)
  assert.equal(keys.has('KeyJ'), false)
  assert.deepEqual(calls.at(-1), ['input', 'KeyJ', false])

  window.onkeydown({ ...event, code: 'KeyW' })
  assert.equal(keys.has('KeyW'), true)
  window.onblur()
  assert.equal(keys.size, 0)
  assert.equal(input.padReady, false)
  assert.deepEqual(calls.at(-1), ['audio', false])
})
