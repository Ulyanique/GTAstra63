import { mouseCapture } from './mouse-capture.js'

export function keyCode(event) {
  if (event.code) return event.code
  if (event.key === ']') return 'BracketRight'
  if (event.key === ' ') return 'Space'
  if (event.key === 'Shift') return 'ShiftLeft'
  return /^[a-z]$/i.test(event.key) ? 'Key' + event.key.toUpperCase() : event.key
}

// Browser events are translated to the game's existing semantic command
// names here; simulation and mode-specific actions remain owned by game.js.
export function installGameInput({
  canvas, freeRoam, scripted,
  keys, menu, session, settings, desk, photos, atlas, cinema, scope, viewer,
  local, fares, pulse, canRightLook, canWheelLook, isPaused, isLost, isLoading,
  updateAudio, sound, look, pulseKey,
  actions: { drive, leap, cableAction, changeCamera, offerLift, serviceCar, openPhoto,
    selectPulse, refill, shoot, toggleGraphics, leaveCinema, leaveStand,
    cycleDaylight, cycleWeather, interact, clips, radio, viewerRequest, inDriverView },
}) {
  let looking = false
  let padReady = false

  const mouse = freeRoam ? mouseCapture(canvas,
    () => !isPaused() && !isLost() && !scope.active && !cinema.active &&
      !window.astraReport && !document.hidden && !isLoading(),
    () => {
      looking = false
      keys.delete('Aim')
      keys.delete('Fire')
      keys.delete('PulseDrag')
      pulse?.interrupt()
    }, () => sound('unlock')) : null

  function clearInput() {
    mouse?.release()
    pulse?.interrupt()
    fares?.interrupt()
    padReady = false
    looking = false
    if (!drive) keys.clear()
    session?.input('blur')
    updateAudio(false)
  }

  window.onkeydown = event => {
    if (scripted || window.astraReport || event.metaKey || event.ctrlKey || event.altKey) return
    const raw = keyCode(event)
    if (desk?.active) {
      event.preventDefault()
      if (!event.repeat) desk.key(raw)
      return
    }
    if (photos?.active) return photos.key(event, menu.command(raw) === 'KeyP')
    if (event.repeat) {
      if (isPaused() && ['Enter', 'Space'].includes(raw)) event.preventDefault()
      return
    }
    if (menu.assigning) {
      event.preventDefault()
      menu.bind(raw)
      return
    }
    const command = menu.command(raw)
    const mapKey = command === 'KeyM'
    if (atlas.current()) {
      if (event.key === 'Escape' || mapKey) {
        event.preventDefault()
        atlas.toggle()
      } else if (command === 'KeyI' && local) {
        event.preventDefault()
        atlas.hours()
      } else if (atlas.key(raw)) event.preventDefault()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      if (mouse?.release()) return
      if (cinema.active && !isPaused()) leaveCinema()
      else if (scope.active && !isPaused()) leaveStand()
      else if (!menu.locked) menu.toggle()
      return
    }
    if (isPaused() || isLost() || event.target.closest?.('button') && raw === 'Space') return
    if (cinema.active && !['KeyE', 'KeyC', 'KeyB', 'KeyG', 'KeyH'].includes(command)) {
      if (command?.startsWith('Arrow') || command === 'Space') event.preventDefault()
      return
    }
    if (mapKey) {
      event.preventDefault()
      atlas.toggle()
      return
    }
    if (!command) return
    if (desk && command === 'KeyU') {
      event.preventDefault()
      return serviceCar()
    }
    if (command === 'KeyN') return cycleDaylight()
    if (command === 'KeyV') return cycleWeather()
    if (command === 'KeyP') {
      event.preventDefault()
      return openPhoto()
    }
    if (command === 'KeyB') {
      event.preventDefault()
      local?.dismissArrival()
      return clips?.toggle()
    }
    if (command === 'KeyL' || command === 'KeyK') return radio?.tune(command === 'KeyK')
    if (command === 'KeyI' && local && !scope.active) return atlas.hours()
    if (command.startsWith('Arrow') || command === 'Space') event.preventDefault()
    session?.input(command, true)
    if (command === 'KeyG') return toggleGraphics()
    if (command === 'KeyH') document.body.classList.toggle('clean')
    sound('unlock')
    keys.add(command)
    if (command === 'KeyJ') return offerLift()
    if (command === 'KeyE') return interact()
    if (scope.active) {
      if (command === 'Space') viewerRequest()
      if (command === 'KeyC') scope.cycle()
      return
    }
    if (command === 'KeyC') changeCamera()
    if (command === 'KeyT') cableAction()
    if (command === 'Space') leap()
    if (pulse && raw === pulseKey(menu)) return selectPulse()
    if (pulse?.state.active) {
      if (command === 'KeyR') return pulse.stop()
      if (command === 'KeyF') return pulse.press()
    }
    if (command === 'KeyR') refill()
    if (command === 'KeyF') shoot()
  }

  window.onkeyup = event => {
    if (scripted || isPaused()) return
    const code = menu.command(keyCode(event))
    session?.input(code, false)
    keys.delete(code)
  }

  window.onblur = () => {
    desk?.close()
    clearInput()
  }
  window.oncontextmenu = event => { if (event.target === canvas) event.preventDefault() }
  window.onmousedown = event => {
    if (cinema.active || event.target !== canvas || window.astraReport || scripted ||
        isPaused() || isLost() || event.button === 1) return
    sound('unlock')
    if (event.button === 2 && canRightLook()) {
      looking = true
      return
    }
    if (event.button === 0 && pulse?.state.active) {
      keys.add('PulseDrag')
      return pulse.press()
    }
    const code = event.button === 0 ? 'Fire' : 'Aim'
    session?.input(code, true)
    keys.add(code)
    if (!scope.active && code === 'Fire') shoot()
  }
  window.onmouseup = event => {
    if (event.button === 0 && keys.delete('PulseDrag')) return
    if (event.button === 2) looking = false
    if (scripted || isPaused()) return
    const code = event.button === 0 ? 'Fire' : 'Aim'
    session?.input(code, false)
    keys.delete(code)
  }
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey || isLost() || isPaused() || window.astraReport || scripted) return
    if (canWheelLook() || inDriverView()) {
      event.preventDefault()
      const scale = event.deltaMode === 0 ? 1 : 14
      const limit = 1 / settings.sensitivity
      look(Math.max(-105 * limit, Math.min(105 * limit, .75 * event.deltaX * scale)),
        Math.max(-107 * limit, Math.min(107 * limit, event.deltaY * scale)))
      return
    }
    if (!scope.active) return
    event.preventDefault()
    const amount = -Math.max(-.45, Math.min(.45,
      event.deltaY * (event.deltaMode === 0 ? .0018 : .048)))
    scope.turn(amount)
    session?.zoom(amount)
  }, { passive: false })
  window.onmousemove = event => {
    if (!cinema.active && !scripted && !isPaused() && !isLost() &&
        (looking || keys.has('PulseDrag') || keys.has('Aim') || keys.has('Fire') || mouse?.locked)) {
      look(event.movementX, event.movementY)
    }
  }

  return {
    mouse,
    clearInput,
    get padReady() { return padReady },
    setPadReady(value) { padReady = value },
  }
}
