const API_BASE = "";

export function getToken() {
  return localStorage.getItem("secureshield_token") || "";
}

export function setToken(token) {
  if (token) localStorage.setItem("secureshield_token", token);
  else localStorage.removeItem("secureshield_token");
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    const err = new Error(data?.detail || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function formatINR(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return "₹0";
  const num = Math.round(Number(amount));
  return "₹" + num.toLocaleString("en-IN");
}

export function formatCoverLabel(sumInsured) {
  const lakhs = Number(sumInsured) / 100000;
  return `₹${lakhs} Lakh`;
}
