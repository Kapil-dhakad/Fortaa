const express = require('express');
const path = require('path');
const { createPresignedPost } = require('@aws-sdk/s3-presigned-post');
const router = express.Router();
const s3 = require('../config/s3');
const { uploadImageMemory, uploadDocument, uploadVideoTemp } = require('../middleware/upload.middleware');
const { processAndUploadImage } = require('../services/image.service');
const { processAndUploadVideo, getMediaUrl } = require('../services/video.service');

const PRESIGN_VIDEO_EXTS = new Set([
  '.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.3gp', '.3gpp', '.mpeg', '.mpg', '.ogv',
]);
const PRESIGN_IMAGE_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif',
]);

function inferPresignMime(ext, requestedMime, isVideo) {
  const cleanMime = String(requestedMime || '').trim().toLowerCase();
  if (isVideo) {
    if (cleanMime.startsWith('video/')) return cleanMime;
    const vMap = {
      '.mp4': 'video/mp4',
      '.m4v': 'video/mp4',
      '.mov': 'video/quicktime',
      '.webm': 'video/webm',
      '.mkv': 'video/x-matroska',
      '.avi': 'video/x-msvideo',
      '.3gp': 'video/3gpp',
      '.3gpp': 'video/3gpp',
      '.ogv': 'video/ogg',
      '.mpeg': 'video/mpeg',
      '.mpg': 'video/mpeg',
    };
    return vMap[ext] || 'video/mp4';
  }
  if (cleanMime.startsWith('image/')) return cleanMime;
  const iMap = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
  };
  return iMap[ext] || 'image/jpeg';
}

/**
 * @route   POST /api/upload/presign
 * @desc    Generate a direct-to-S3 Presigned POST policy so mobile/web uploads bypass Nginx size/timeout limits
 */
router.post('/presign', async (req, res) => {
  try {
    const {
      filename = 'upload.mp4',
      contentType = '',
      folder = 'videos',
      kind = 'video',
    } = req.body || {};

    const isVideo = kind === 'video' || String(contentType).toLowerCase().startsWith('video/');
    const rawExt = path.extname(String(filename || '')).toLowerCase();
    const fallbackExt = isVideo ? '.mp4' : '.jpg';
    const validExts = isVideo ? PRESIGN_VIDEO_EXTS : PRESIGN_IMAGE_EXTS;
    const finalExt = validExts.has(rawExt) ? rawExt : fallbackExt;

    const cleanBase = path
      .basename(String(filename || 'upload'), rawExt)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60) || 'media';
    const safeFolder = String(folder || (isVideo ? 'videos' : 'images'))
      .replace(/[^a-zA-Z0-9_-]/g, '') || (isVideo ? 'videos' : 'images');

    const key = `${safeFolder}/${Date.now()}-${cleanBase}${finalExt}`;
    const resolvedContentType = inferPresignMime(finalExt, contentType, isVideo);
    const bucket = process.env.AWS_S3_BUCKET || 'fortaa-media-storage';
    const maxBytes = isVideo ? 105 * 1024 * 1024 : 25 * 1024 * 1024;
    const cacheControl = 'public, max-age=31536000, immutable';

    const { url, fields } = await createPresignedPost(s3, {
      Bucket: bucket,
      Key: key,
      Conditions: [
        ['content-length-range', 1, maxBytes],
        ['eq', '$Content-Type', resolvedContentType],
        ['eq', '$Cache-Control', cacheControl],
      ],
      Fields: {
        'Content-Type': resolvedContentType,
        'Cache-Control': cacheControl,
      },
      Expires: 600,
    });

    return res.status(200).json({
      success: true,
      uploadUrl: url,
      fields,
      key,
      publicUrl: getMediaUrl(key),
      contentType: resolvedContentType,
    });
  } catch (err) {
    console.error('[Presign Upload Error]:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to prepare direct media upload',
      error: err.message,
    });
  }
});

/**
 * @route   POST /api/upload/image
 * @desc    Upload single image (automatically resized & WebP-compressed via Sharp before S3)
 * @query   ?folder=avatars | posts | products | companies | stories
 */
router.post('/image', (req, res) => {
  uploadImageMemory.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Image upload failed',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No image file provided in form field "file"',
      });
    }

    try {
      const folder = req.query.folder || 'images';
      const result = await processAndUploadImage(req.file, folder);

      return res.status(200).json({
        success: true,
        message: result.optimized
          ? 'Image compressed & uploaded successfully'
          : 'Image uploaded successfully',
        url: result.url,
        key: result.key,
        size: result.size,
        mimetype: result.mimetype,
        optimized: result.optimized,
      });
    } catch (uploadErr) {
      console.error('[Image Optimization/Upload Error]:', uploadErr);
      return res.status(500).json({
        success: false,
        message: 'Failed to process and upload image',
        error: uploadErr.message,
      });
    }
  });
});

/**
 * @route   POST /api/upload/images
 * @desc    Upload multiple images (automatically resized & WebP-compressed via Sharp before S3)
 * @query   ?folder=gallery | products
 */
router.post('/images', (req, res) => {
  uploadImageMemory.array('files', 10)(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Multiple images upload failed',
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No image files provided in form field "files"',
      });
    }

    try {
      const folder = req.query.folder || 'gallery';
      // Process sequentially to avoid Sharp memory spikes on small EC2 instances
      const uploaded = [];
      for (const file of req.files) {
        uploaded.push(await processAndUploadImage(file, folder));
      }

      return res.status(200).json({
        success: true,
        message: `${uploaded.length} images uploaded successfully`,
        files: uploaded,
      });
    } catch (uploadErr) {
      console.error('[Multiple Image Upload Error]:', uploadErr);
      return res.status(500).json({
        success: false,
        message: 'Failed to process and upload images',
        error: uploadErr.message,
      });
    }
  });
});

/**
 * @route   POST /api/upload/document
 * @desc    Upload documents (business proof, catalog, govt ID)
 * @query   ?folder=business_docs | catalogs | kyc
 */
router.post('/document', (req, res) => {
  uploadDocument.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Document upload failed',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No document file provided in form field "file"',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Document uploaded successfully',
      url: req.file.location,
      key: req.file.key,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });
  });
});

/**
 * @route   POST /api/upload/video
 * @desc    Upload video for post, reel, or story (automatically compresses & adds faststart if FFmpeg is available)
 * @query   ?folder=videos | posts | stories
 */
router.post('/video', (req, res) => {
  uploadVideoTemp.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Video upload failed',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No video file provided in form field "file"',
      });
    }

    try {
      const folder = req.query.folder || 'videos';
      const result = await processAndUploadVideo(req.file, folder);

      return res.status(200).json({
        success: true,
        message: result.compressed
          ? 'Video compressed & uploaded successfully'
          : 'Video uploaded successfully',
        url: result.url,
        key: result.key,
        size: result.size,
        compressed: result.compressed,
        mimetype: result.mimetype,
      });
    } catch (uploadErr) {
      console.error('[Video Processing/Upload Error]:', uploadErr);
      return res.status(500).json({
        success: false,
        message: 'Failed to process and upload video',
        error: uploadErr.message,
      });
    }
  });
});

module.exports = router;
