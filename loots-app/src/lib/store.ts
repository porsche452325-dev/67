import type { Store } from './types';
import { createDemoStore } from './demoStore';
import { createSupabaseStore } from './supabaseStore';
import { config } from './config';

// Shared database when Supabase keys are set, otherwise demo mode on this device.
export const store: Store = config.supabaseUrl && config.supabaseAnonKey ? createSupabaseStore(config.supabaseUrl, config.supabaseAnonKey) : createDemoStore();
