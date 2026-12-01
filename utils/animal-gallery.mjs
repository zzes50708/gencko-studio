export function animalGallery(cover, images) {
  const urls = Array.isArray(images) ? images : []
  return [...new Set([cover, ...urls].filter((url) => typeof url === 'string').map((url) => url.trim()).filter(Boolean))]
}

export async function readWithAnimalGallery(read, fields) {
  const result = await read(`${fields},images`)
  if (['42703', 'PGRST204'].includes(result.error?.code) && /\bimages\b/.test(result.error?.message || '')) {
    return read(fields)
  }
  return result
}
