import { check, list, number, region, type Args } from './cliEdits.ts'
import { validPose, initialPose, type Pose } from './orbit.ts'

const maxTiles = 36
export function integer(value: unknown, min: number, max: number) {
  const n = number(value, min, max)
  check(Number.isSafeInteger(n), 'Expected an integer')
  return n
}

export function markdownLines(text: string, arg: Args) {
  // Keep the exact original (including CRLF) for a full read. For a range,
  // slice at newline boundaries instead of splitting a large file into strings.
  const start = integer(arg.start ?? 1, 1, text.length + 1)
  const end = arg.end === undefined ? undefined : integer(arg.end, start, text.length + 1)
  let totalLines = 1,
    lo = 0,
    hi = text.length
  for (const match of text.matchAll(/\r\n|\r|\n/g)) {
    if (totalLines === end) hi = match.index
    if (++totalLines === start) lo = match.index + match[0].length
  }
  check((end ?? start) <= totalLines, 'Line number exceeds document length')
  return { text: text.slice(lo, hi), start, end: end ?? totalLines, totalLines }
}

export function frameTimes(arg: Args, duration: number) {
  check(Number.isFinite(duration) && duration > 0, 'Expected a finite video duration')
  const range = arg.start !== undefined || arg.end !== undefined || arg.count !== undefined
  check(
    [range, arg.time !== undefined, arg.times !== undefined].filter(Boolean).length <= 1,
    'Use time, times or start/end/count',
  )
  const time = (v: unknown) => number(v, 0, duration)
  let values: number[]
  if (arg.time !== undefined) values = [time(arg.time)]
  else if (arg.times !== undefined) values = list(arg.times, maxTiles).map(time)
  else {
    const start = time(arg.start ?? 0),
      end = time(arg.end ?? duration)
    const count = integer(arg.count ?? 12, 1, maxTiles)
    check(end > start, 'Expected end after start')
    values = Array.from({ length: count }, (_, i) => start + ((end - start) * i) / Math.max(1, count - 1))
  }
  // The duration itself is just beyond the last decodable frame.
  return values.map((v) => (v >= duration ? Math.max(0, duration - 0.001) : v))
}

export function pageNumbers(arg: Args, total: number, current: number) {
  const page = (v: unknown) => integer(v, 1, total)
  const range = arg.start !== undefined || arg.end !== undefined
  check(
    [range, arg.page !== undefined, arg.pages !== undefined].filter(Boolean).length <= 1,
    'Use page, pages or start/end',
  )
  if (arg.pages !== undefined) return list(arg.pages, maxTiles).map(page)
  if (!range) return [page(arg.page ?? current)]
  const start = page(arg.start ?? 1),
    end = page(arg.end ?? total)
  check(end >= start && end - start < maxTiles, 'Expected an increasing range of at most 36 pages')
  return Array.from({ length: end - start + 1 }, (_, i) => start + i)
}

export function imageArea(arg: Args, width: number, height: number) {
  const area = arg.region === undefined ? { x: 0, y: 0, w: width, h: height } : region(arg.region)
  const { x, y, w, h } = area
  check(
    [x, y, w, h].every(Number.isInteger) && x >= 0 && y >= 0 && x + w <= width && y + h <= height,
    'Region must be inside the original image in whole pixels',
  )
  const scale = arg.edge === undefined ? 1 : Math.min(1, integer(arg.edge, 1, 16384) / Math.max(w, h))
  const outW = Math.max(1, Math.round(w * scale)),
    outH = Math.max(1, Math.round(h * scale))
  check(
    Math.max(outW, outH) <= 16384 && outW * outH <= 32e6,
    'Image too large. Supply a smaller region or edge.',
  )
  return { area, outW, outH }
}

export function viewPose(arg: Args, current: Pose = initialPose): Pose {
  const pose = { ...current }
  if (arg.yaw !== undefined) pose.yaw = ((number(arg.yaw) % 360) * Math.PI) / 180
  if (arg.pitch !== undefined) {
    const pitch = number(arg.pitch, -90, 90)
    pose.pitch = Math.sign(pitch) * Math.min((Math.abs(pitch) * Math.PI) / 180, Math.PI / 2 - 0.001)
  }
  for (const key of ['zoom', 'x', 'y'] as const) if (arg[key] !== undefined) pose[key] = number(arg[key])
  check(validPose(pose), 'Invalid model view')
  return pose
}

export function timecode(seconds: number) {
  const ms = Math.round(seconds * 1000)
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return (
    two(ms / 3600000) +
    ':' +
    two((ms / 60000) % 60) +
    ':' +
    two((ms / 1000) % 60) +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
