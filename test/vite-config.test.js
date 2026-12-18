import assert from 'node:assert/strict'
import { test } from 'node:test'
import config, { allowedPreviewHosts } from '../vite.config.js'

test('Vite isolates Three.js in its own cacheable production chunk', () => {
  const groups = config.build.rolldownOptions.output.codeSplitting.groups
  assert.equal(groups.length, 1)
  assert.equal(groups[0].name, 'three')
  assert.equal(groups[0].test.test('/project/node_modules/three/src/Three.Core.js'), true)
  assert.equal(groups[0].test.test('/project/src/game.js'), false)
})

test('Vite allows the current sandbox preview host without enabling arbitrary hosts', () => {
  assert.deepEqual(allowedPreviewHosts({ E2B_SANDBOX_ID: 'sample-sandbox' }), [
    '5173-sample-sandbox.e2b.app',
  ])
  assert.deepEqual(allowedPreviewHosts({}), [])
})

test('Vite retains explicit preview overrides and expands port templates safely', () => {
  assert.deepEqual(allowedPreviewHosts({
    E2B_SANDBOX_ID: 'sample-sandbox',
    NITESHIFT_PORT_5173_URL: 'https://5173-custom.example.test/game/',
    NITESHIFT_PREVIEW_URL_TEMPLATE: 'https://{port}-custom.example.test/',
  }), [
    '5173-custom.example.test',
    '5173-sample-sandbox.e2b.app',
  ])
})
