import { readdir, readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const DEFAULT_BUDGET = Object.freeze({
  maxTotalGzipBytes: 850 * 1024,
  maxChunkGzipBytes: 650 * 1024,
})

export function measureChunks(chunks) {
  const measured = chunks.map(({ name, source }) => ({
    name,
    rawBytes: Buffer.byteLength(source),
    gzipBytes: gzipSync(source).byteLength,
  }))
  return {
    chunks: measured,
    totalGzipBytes: measured.reduce((total, chunk) => total + chunk.gzipBytes, 0),
    largestGzipBytes: Math.max(0, ...measured.map(chunk => chunk.gzipBytes)),
  }
}

export function budgetViolations(measurement, budget = DEFAULT_BUDGET) {
  const violations = []
  if (measurement.chunks.length === 0) violations.push('No JavaScript chunks were found.')
  if (measurement.totalGzipBytes > budget.maxTotalGzipBytes) {
    violations.push(`Compressed JavaScript total is ${measurement.totalGzipBytes} bytes; budget is ${budget.maxTotalGzipBytes} bytes.`)
  }
  if (measurement.largestGzipBytes > budget.maxChunkGzipBytes) {
    violations.push(`Largest compressed JavaScript chunk is ${measurement.largestGzipBytes} bytes; budget is ${budget.maxChunkGzipBytes} bytes.`)
  }
  return violations
}

export async function checkBundle(directory = resolve('dist/assets'), budget = DEFAULT_BUDGET) {
  const files = (await readdir(directory, { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .sort((a, b) => a.name.localeCompare(b.name))
  const measurement = measureChunks(await Promise.all(files.map(async file => ({
    name: file.name,
    source: await readFile(resolve(directory, file.name)),
  }))))

  for (const chunk of measurement.chunks) {
    console.log(`${chunk.name}: ${(chunk.rawBytes / 1024).toFixed(1)} KiB raw, ${(chunk.gzipBytes / 1024).toFixed(1)} KiB gzip`)
  }
  console.log(`JavaScript total: ${(measurement.totalGzipBytes / 1024).toFixed(1)} KiB gzip (budget ${(budget.maxTotalGzipBytes / 1024).toFixed(0)} KiB); largest chunk ${(measurement.largestGzipBytes / 1024).toFixed(1)} KiB gzip (budget ${(budget.maxChunkGzipBytes / 1024).toFixed(0)} KiB)`)

  const violations = budgetViolations(measurement, budget)
  if (violations.length) throw new Error(violations.join('\n'))
  return measurement
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await checkBundle(process.argv[2] ? resolve(process.argv[2]) : undefined)
  } catch (error) {
    console.error(`Bundle budget failed: ${error.message}`)
    process.exitCode = 1
  }
}
