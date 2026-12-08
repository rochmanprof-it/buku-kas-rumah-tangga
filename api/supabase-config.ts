interface ServerlessRequest {
  method?: string;
}

interface ServerlessResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}

export default function handler(_req: ServerlessRequest, res: ServerlessResponse) {
  const url = (
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).trim();

  const anonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(200).json({
    configured: Boolean(url && anonKey && !url.includes('placeholder')),
    url,
    anonKey,
  });
}
