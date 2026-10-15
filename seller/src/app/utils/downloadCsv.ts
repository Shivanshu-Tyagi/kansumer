import api from '../services/api';

/**
 * Downloads a CSV from an authenticated endpoint. A plain <a href> can't send
 * the bearer token, so fetch it as a blob and hand it to the browser.
 */
export async function downloadCsv(path: string, params: Record<string, any>, fallbackName: string) {
  const res = await api.get(path, { params, responseType: 'blob' });
  const disposition: string = res.headers?.['content-disposition'] || '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] || fallbackName;
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
