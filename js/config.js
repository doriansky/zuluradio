// ZuluRadio settings. Fill these in once, following docs/setup-guide.md.
// Everything here is safe to publish: the Supabase key is the public
// "publishable" (anon) key, and the database rules decide what it may do.
window.ZULU_CONFIG = {
  // AzuraCast server address, no trailing slash, e.g. 'https://zuluradio.duckdns.org'
  STATION_BASE_URL: 'https://zuluradio.duckdns.org',
  // Station short name shown in AzuraCast (Profile page, "Station URL Stub")
  STATION_SHORTCODE: 'zuluradio',
  // How often listeners check whether the show is live (milliseconds)
  NOWPLAYING_POLL_MS: 15000,

  // Supabase: Project Settings > API (or "Connect")
  SUPABASE_URL: 'https://lslzupsjcybwihrzjymq.supabase.co',
  SUPABASE_KEY: 'sb_publishable_7FNKsGWnsH-UeU54Ti8BcQ_UOEMV1f2',
};
