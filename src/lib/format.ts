/**
 * Human-readable formatting helpers for file metadata.
 */

/** Bytes per unit step. Binary (1024), matching `ls -lh` and `du -h`. */
const STEP = 1024

/** Units above bytes, in ascending order; each is `STEP` times the previous. */
const UNITS = ['KB', 'MB', 'GB', 'TB'] as const

/**
 * Formats a byte count as a short human-readable size.
 *
 * - Under 1 KB the exact count is shown: `"0 bytes"`, `"1 byte"`, `"842 bytes"`.
 * - From 1 KB up, the largest fitting unit with one decimal: `"1.2 MB"`, `"14.0 GB"`.
 * - Negative values (e.g. a size change) keep their sign: `"-1.5 KB"`.
 *
 * @param bytes - Size in bytes; fractional values are rounded to whole bytes.
 * @returns The formatted size.
 * @throws {RangeError} If `bytes` is `NaN` or infinite.
 */
export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes)) {
    throw new RangeError(`formatSize: expected a finite number, got ${bytes}`)
  }

  const abs = Math.round(Math.abs(bytes))
  // Decide the sign after rounding so -0 and -0.4 print as "0 bytes", not "-0 bytes".
  const sign = bytes < 0 && abs > 0 ? '-' : ''

  if (abs < STEP) {
    return `${sign}${abs} ${abs === 1 ? 'byte' : 'bytes'}`
  }

  let value = abs / STEP
  let unit = 0
  // Step up while the value would display as 1024.0 or more, so 1048575 bytes
  // reads "1.0 MB" instead of "1024.0 KB".
  while (unit < UNITS.length - 1 && Number(value.toFixed(1)) >= STEP) {
    value /= STEP
    unit++
  }

  return `${sign}${value.toFixed(1)} ${UNITS[unit]}`
}

/**
 * Shortens a path longer than `maxLength` by replacing middle segments with `"..."`,
 * always keeping the first and last segments intact (so the result may still exceed `maxLength`).
 *
 * @param fullPath - `/`-separated path to shorten.
 * @param maxLength - Target maximum length in characters. Defaults to 40.
 * @returns The path unchanged if it fits or has no middle segments, otherwise e.g. `"/Users/.../src/lib/format.ts"`.
 */
export function formatPath(fullPath: string, maxLength = 40): string {
  if (fullPath.length <= maxLength) {
    return fullPath
  }

  // Keep a leading "/" outside the segments so the first kept segment is a real name, not "".
  const root = fullPath.startsWith('/') ? '/' : ''
  const segments = fullPath.slice(root.length).split('/')
  if (segments.length < 3) {
    return fullPath
  }

  const head = `${root}${segments[0]}/.../`
  const tail = [segments[segments.length - 1]]
  // Add trailing segments back, nearest the file first, while the result still fits.
  for (let i = segments.length - 2; i > 0; i--) {
    if (head.length + segments[i].length + 1 + tail.join('/').length > maxLength) {
      break
    }
    tail.unshift(segments[i])
  }

  return head + tail.join('/')
}

/**
 * Describes what a folder holds, for the folder card.
 *
 * @param folderCount - Number of direct child folders.
 * @param fileCount - Number of direct child files.
 * @returns `"Empty"`, or e.g. `"1 folder, 3 files"`, `"2 files"`, `"1 folder"`.
 */
export function describeContents(folderCount: number, fileCount: number): string {
  const parts: string[] = []
  if (folderCount > 0) parts.push(`${folderCount} ${folderCount === 1 ? 'folder' : 'folders'}`)
  if (fileCount > 0) parts.push(`${fileCount} ${fileCount === 1 ? 'file' : 'files'}`)
  return parts.length === 0 ? 'Empty' : parts.join(', ')
}

/**
 * Summarises how many items a filtered list shows.
 *
 * @param shown - Number of items left after filtering.
 * @param total - Number of items before filtering.
 * @returns `"No items"` when the list is empty, the plain total (`"1 item"`, `"10 items"`)
 *   when nothing is hidden, otherwise e.g. `"3 of 10 items"`.
 */
export function describeFilteredCount(shown: number, total: number): string {
  if (total === 0) return 'No items'
  const noun = total === 1 ? 'item' : 'items'
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`
}
