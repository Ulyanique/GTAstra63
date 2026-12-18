import * as T from 'three'
import { atmosphere } from './sky'
import { createGpuProfile } from './gpu-profile.js'
import { setupGraphics } from './graphics.js'
import { setupDaylight } from './daylight.js'
import { setupWeather } from './weather.js'
import { skyPanel } from './sky-panel.js'
import { createStartup, tenTrips } from './startup.js'
import { world } from './world.js'

export function createGameEnvironment({ params, recording, drive, replay, touring, prepare }) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true })
  if (!context) {
    const loading = document.querySelector('#loading')
    loading.classList.remove('splash')
    loading.textContent = 'Enable WebGL 2 and hardware acceleration to play Grand Theft Astra 6.3.'
    loading.style.font = '600 18px Arial'
    throw new Error('WebGL 2 unavailable')
  }

  const renderer = new T.WebGLRenderer({ canvas, context })
  document.body.append(renderer.domElement)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 1, .06, 2000)
  const profile = recording && (params.has('profile') || tenTrips(params))
    ? createGpuProfile(renderer, scene, camera)
    : null
  const startup = recording ? createStartup(params, { renderer, profile, live: !drive }) : null
  const graphicsButton = setupGraphics(scene, camera, renderer, params, replay || drive)
  const scripted = !!replay || drive || touring
  const daylight = setupDaylight(params, scripted || recording)
  const weather = setupWeather(scene, params, scripted || recording)
  const skyControls = skyPanel(daylight, weather, params, scripted || recording)
  const light = atmosphere(scene, canvas)
  const freeRoam = !scripted && !recording

  world(scene, freeRoam)
  return {
    canvas, context, renderer, scene, camera, profile, startup, graphicsButton,
    scripted, daylight, weather, skyControls, light, freeRoam,
  }
}
