let token = localStorage.getItem('dawaai_token');
export const setToken = (t) => {
  token = t;
  t ? localStorage.setItem('dawaai_token', t) : localStorage.removeItem('dawaai_token');
};
export const hasToken = () => !!token;

async function request(path, { method = 'GET', body, form, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) { setToken(null); window.dispatchEvent(new Event('dawaai-logout')); }
    throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  }
  if (raw) return res;
  return res.status === 204 ? null : res.json();
}

export const api = {
  signup: (b) => request('/auth/signup', { method: 'POST', body: b }),
  login: (b) => request('/auth/login', { method: 'POST', body: b }),
  me: () => request('/me'),
  updateMe: (b) => request('/me', { method: 'PATCH', body: b }),
  prescriptions: () => request('/prescriptions'),
  uploadPrescription: (file) => { const f = new FormData(); f.append('image', file); return request('/prescriptions', { method: 'POST', form: f }); },
  savePrescriptionText: (id, text) => request(`/prescriptions/${id}`, { method: 'PATCH', body: { text } }),
  deletePrescription: (id) => request(`/prescriptions/${id}`, { method: 'DELETE' }),
  prescriptionImage: async (id) => URL.createObjectURL(await (await request(`/prescriptions/${id}/image`, { raw: true })).blob()),
  translate: (texts, target) => request('/translate', { method: 'POST', body: { texts, target } }),
  chat: (message, language) => request('/chat', { method: 'POST', body: { message, language } }),
  tts: async (text, language) => URL.createObjectURL(await (await request('/tts', { method: 'POST', body: { text, language }, raw: true })).blob()),
  cart: () => request('/cart'),
  addToCart: (item) => request('/cart', { method: 'POST', body: item }),
  setQty: (id, qty) => request(`/cart/${id}`, { method: 'PATCH', body: { qty } }),
  removeFromCart: (id) => request(`/cart/${id}`, { method: 'DELETE' }),
  searchMedicines: (q) => request(`/medicines/search?q=${encodeURIComponent(q)}`),
  sos: (pos) => request('/sos', { method: 'POST', body: pos })
};
