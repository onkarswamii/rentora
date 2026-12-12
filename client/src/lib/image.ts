export const ACCEPTED_IMAGES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/**
 * Downscale large photos in the browser before upload (max 1600px, JPEG ~0.82).
 * Keeps uploads fast on mobile data and reduces storage. Falls back to the original file.
 */
export async function compressImage(file: File, maxDim = 1600): Promise<File> {
  if (!ACCEPTED_IMAGES.includes(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size < 600 * 1024) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' })
  } catch {
    return file
  }
}

export function validateImage(file: File): string | null {
  if (!ACCEPTED_IMAGES.includes(file.type)) return `${file.name}: only JPG, PNG or WebP images are allowed.`
  if (file.size > 15 * 1024 * 1024) return `${file.name}: file is larger than 15 MB.`
  return null
}
