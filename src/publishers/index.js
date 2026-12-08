// Platform registry. Add a platform = add a file + one line here (X/TikTok intentionally absent).
import * as telegram from './telegram.js';
import * as facebook from './facebook.js';
import * as instagram from './instagram.js';
import * as threads from './threads.js';

export const PUBLISHERS = { telegram, facebook, instagram, threads };

// Platforms that fetch images by URL (must be public before posting).
export const NEEDS_PUBLIC_URL = new Set(['instagram', 'threads']);
