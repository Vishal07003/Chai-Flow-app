import { Platform } from 'react-native';

// Production backend URL (HTTPS). No trailing slash: callers append '/endpoint/'.
export const PRODUCTION_API_URL = 'https://pos.nerdtech.in/api/v1';

// Development Localhost URLs for emulators / direct dev servers
export const DEVELOPMENT_API_URL = Platform.select({
  android: 'http://127.0.0.1:8000/api/v1',
  ios: 'http://192.168.31.8:8000/api/v1',
  default: 'http://127.0.0.1:8000/api/v1',
})!;

// Debug builds use the live server by default. Set to true only when a backend runs on this Mac:
//   python manage.py runserver 0.0.0.0:8000   and   adb reverse tcp:8000 tcp:8000
// (with it on and no local server, every request fails with "Network request failed").
const USE_LOCAL_BACKEND = false;

export const API_BASE_URL = __DEV__ && USE_LOCAL_BACKEND ? DEVELOPMENT_API_URL : PRODUCTION_API_URL;

export const STORAGE_KEYS = {
  ACCESS_TOKEN: '@chaiflow_access_token',
  REFRESH_TOKEN: '@chaiflow_refresh_token',
  USER_PROFILE: '@chaiflow_user_profile',
};
