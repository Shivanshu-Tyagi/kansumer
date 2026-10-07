const fs = require('fs');
const path = require('path');

/**
 * Local-disk storage is the default and always available with zero config
 * (matches how this app has always worked), but it does not survive a
 * redeploy and does not work across multiple instances — see
 * backend/README.md "File storage" for the full tradeoff. Set
 * STORAGE_PROVIDER=s3 (plus the S3_* vars below) to store uploads in S3 or
 * any S3-compatible service (MinIO, DigitalOcean Spaces, Cloudflare R2...)
 * instead. Both providers expose the same three-method interface so nothing
 * above this file needs to know which one is active.
 */
const PROVIDER = process.env.STORAGE_PROVIDER === 's3' ? 's3' : 'local';
const LOCAL_DIR = path.join(__dirname, '../uploads');

let s3Client;
let S3Commands;
const S3_BUCKET = process.env.S3_BUCKET;

if (PROVIDER === 's3') {
  if (!S3_BUCKET || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
    throw new Error(
      'STORAGE_PROVIDER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY to be set.',
    );
  }
  // Lazy-required so a local-only deployment never needs @aws-sdk/client-s3
  // installed at all.
  S3Commands = require('@aws-sdk/client-s3');
  const config = {
    region: process.env.S3_REGION || 'us-east-1',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    },
  };
  if (process.env.S3_ENDPOINT) {
    // Any S3-compatible service (MinIO, R2, Spaces...) rather than real AWS.
    config.endpoint = process.env.S3_ENDPOINT;
    config.forcePathStyle = true;
  }
  s3Client = new S3Commands.S3Client(config);
}

const getUrl = (key) => {
  if (PROVIDER === 's3') {
    if (process.env.S3_PUBLIC_URL) return `${process.env.S3_PUBLIC_URL.replace(/\/$/, '')}/${key}`;
    if (process.env.S3_ENDPOINT) return `${process.env.S3_ENDPOINT.replace(/\/$/, '')}/${S3_BUCKET}/${key}`;
    return `https://${S3_BUCKET}.s3.${process.env.S3_REGION || 'us-east-1'}.amazonaws.com/${key}`;
  }
  return `/uploads/${key}`;
};

/** Stores a buffer under `key` (a flat filename, same as this app has always used) and returns its public URL. */
const saveBuffer = async (buffer, key, contentType = 'application/octet-stream') => {
  if (PROVIDER === 's3') {
    await s3Client.send(
      new S3Commands.PutObjectCommand({ Bucket: S3_BUCKET, Key: key, Body: buffer, ContentType: contentType }),
    );
    return getUrl(key);
  }
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOCAL_DIR, key), buffer);
  return getUrl(key);
};

const remove = async (key) => {
  if (PROVIDER === 's3') {
    await s3Client.send(new S3Commands.DeleteObjectCommand({ Bucket: S3_BUCKET, Key: key }));
    return;
  }
  const filePath = path.join(LOCAL_DIR, key);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
};

module.exports = { provider: PROVIDER, saveBuffer, getUrl, remove };
