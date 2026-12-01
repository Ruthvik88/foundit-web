const sharp = require('sharp');

const imageTypes = new Set(['jpeg', 'png', 'webp']);

async function prepareImage(bytes) {
  try {
    const image = sharp(bytes, { limitInputPixels: 24_000_000, failOn: 'error' });
    const { format, width, height, pages } = await image.metadata();
    if (!imageTypes.has(format) || !width || !height || pages > 1) return null;
    return await image.autoOrient().resize({
      width: 800, height: 800, fit: 'inside', withoutEnlargement: true,
    }).webp({ quality: 82 }).toBuffer();
  } catch {
    return null;
  }
}

module.exports = { prepareImage };
