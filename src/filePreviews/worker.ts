import { extractPreview, type PreviewRequest } from './formats.ts'

// The original is still a usable file when it has no decodable thumbnail.
self.onmessage = async ({ data }: MessageEvent<PreviewRequest>) => {
  self.postMessage(await extractPreview(data).catch(() => undefined))
}
