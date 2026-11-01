let alExpirar = () => {};
export const alExpirarSesion = (fn) => { alExpirar = fn; };

async function pedir(metodo, ruta, cuerpo) {
  const r = await fetch(ruta, { method: metodo, credentials: 'same-origin',
    headers: cuerpo ? { 'Content-Type': 'application/json' } : {}, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401 && ruta !== '/api/sesion') alExpirar();
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}
export const api = {
  get: (r) => pedir('GET', r), post: (r, c) => pedir('POST', r, c || {}), put: (r, c) => pedir('PUT', r, c || {}), del: (r) => pedir('DELETE', r),
};
export const qs = (o) => '?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString();
