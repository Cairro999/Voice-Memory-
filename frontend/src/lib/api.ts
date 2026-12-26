export type Persona = {
  id: string;
  name: string;
  age: number;
  notes: string;
  referenceSeconds: number;
  createdAt: number;
  avatar: string | null; // path relatif, mis. /personas/ibu/avatar
};

export type Health = {
  status: string;
  providerConfigured: boolean;
  models: string[];
  personas: number;
};

/**
 * Alamat backend. Jika NEXT_PUBLIC_API_URL tidak diisi, pakai host yang sama
 * dengan halaman (agar bisa dibuka dari perangkat lain di LAN), port 8000.
 */
export function apiBase(): string {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, "");
  if (typeof window === "undefined") return "http://localhost:8000";
  return `${window.location.protocol}//${window.location.hostname}:8000`;
}

export function avatarUrl(p: Persona): string | null {
  return p.avatar ? `${apiBase()}${p.avatar}` : null;
}

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body.detail === "string") return body.detail;
  } catch {
    /* bukan JSON */
  }
  return `Server membalas HTTP ${res.status}`;
}

export async function fetchHealth(signal?: AbortSignal): Promise<Health> {
  const res = await fetch(`${apiBase()}/health`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function fetchPersonas(signal?: AbortSignal): Promise<Persona[]> {
  const res = await fetch(`${apiBase()}/personas`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function createPersona(input: {
  name: string;
  age: number;
  notes: string;
  sample: File;
  avatar?: File | null;
}): Promise<Persona> {
  const form = new FormData();
  form.append("name", input.name);
  form.append("age", String(input.age));
  form.append("notes", input.notes);
  form.append("file", input.sample);
  if (input.avatar) form.append("avatar", input.avatar);
  const res = await fetch(`${apiBase()}/personas`, { method: "POST", body: form });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function deletePersona(id: string): Promise<void> {
  const res = await fetch(`${apiBase()}/personas/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(await readError(res));
}

export async function generateSpeech(personaId: string, text: string, model: string): Promise<Blob> {
  const res = await fetch(`${apiBase()}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ persona: personaId, text, model }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.blob();
}
