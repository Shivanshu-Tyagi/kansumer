// Derives the file-serving origin from the same env var the API client uses
// (VITE_API_BASE_URL, e.g. "https://api.example.com/api") rather than
// hardcoding localhost — a locally-stored (non-S3) image URL like this only
// works when pointed at wherever this deployment's backend actually is.
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

export const getImageUrl = (imagePath: string | undefined) => {
  if (!imagePath) return '/placeholder.jpg';
  if (imagePath.startsWith('http')) return imagePath;
  return `${API_ORIGIN}/uploads/${imagePath}`;
};
