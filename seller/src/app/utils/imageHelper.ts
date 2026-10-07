// Derives the file-serving origin from the same env var the API client uses
// (VITE_API_URL, e.g. "https://api.example.com/api") rather than hardcoding
// localhost — a locally-stored (non-S3) image URL like this only works when
// pointed at wherever this deployment's backend actually is.
const API_ORIGIN = ((import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

export const getImageUrl = (imagePath: string | null | undefined) => {
  if (!imagePath) return '';
  if (imagePath.startsWith('http')) return imagePath;
  return `${API_ORIGIN}/uploads/${imagePath}`;
};
