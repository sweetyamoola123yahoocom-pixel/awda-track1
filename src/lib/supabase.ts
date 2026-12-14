import './storage';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// These two values are PUBLIC by design (Supabase calls it the "publishable" key).
// Row Level Security in the database is what protects the data.
// They come from the .env file, which git ignores.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

export const supabase = createClient(
  url ?? 'https://not-configured.supabase.co',
  key ?? 'not-configured',
  {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Keep the login fresh only while the app is on screen.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
