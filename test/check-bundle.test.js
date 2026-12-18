import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { budgetViolations, measureChunks } from '../tools/check-bundle.mjs'

test('bundle measurements report compressed total and largest chunk separately', () => {
  const measurement = measureChunks([
    { name: 'app.js', source: randomBytes(80_000) },
    { name: 'three.js', source: randomBytes(30_000) },
  ])
  assert.equal(measurement.chunks.length, 2)
  assert.equal(measurement.totalGzipBytes,
    measurement.chunks.reduce((sum, chunk) => sum + chunk.gzipBytes, 0))
  assert.equal(measurement.largestGzipBytes,
    Math.max(...measurement.chunks.map(chunk => chunk.gzipBytes)))
  assert.deepEqual(budgetViolations(measurement, {
    maxTotalGzipBytes: measurement.totalGzipBytes,
    maxChunkGzipBytes: measurement.largestGzipBytes,
  }), [])
})

test('bundle checks catch aggregate growth, a single oversized chunk, and missing output', () => {
  const measurement = measureChunks([
    { name: 'app.js', source: randomBytes(80_000) },
    { name: 'three.js', source: randomBytes(30_000) },
  ])
  const failures = budgetViolations(measurement, {
    maxTotalGzipBytes: measurement.totalGzipBytes - 1,
    maxChunkGzipBytes: measurement.largestGzipBytes - 1,
  })
  assert.equal(failures.length, 2)
  assert.match(failures[0], /total/)
  assert.match(failures[1], /Largest/)
  assert.match(budgetViolations(measureChunks([]))[0], /No JavaScript chunks/)
})
