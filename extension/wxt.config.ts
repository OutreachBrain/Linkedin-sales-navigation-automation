import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';
import {
  apiHostPermission,
  isLocalApiHost,
  normalizeApiBase,
} from './lib/api-origin';
import { MANIFEST_DESCRIPTION, PRODUCT_NAME } from './lib/branding';

function hostPermissionsForBuild(): string[] {
  const perms = ['https://www.linkedin.com/*'];
  const apiBase = process.env.VITE_API_BASE?.trim();
  if (apiBase) {
    try {
      const normalized = normalizeApiBase(apiBase);
      if (process.env.NODE_ENV === 'production' && isLocalApiHost(normalized)) {
        console.warn(
          '[wxt] Omitting localhost API host_permission from production manifest.',
        );
      } else {
        perms.push(apiHostPermission(normalized));
      }
    } catch {
      console.warn('[wxt] VITE_API_BASE is invalid; API host_permission omitted.');
    }
  }
  return perms;
}

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: PRODUCT_NAME,
    short_name: PRODUCT_NAME,
    description: MANIFEST_DESCRIPTION,
    permissions: ['storage', 'sidePanel', 'tabs', 'scripting'],
    host_permissions: hostPermissionsForBuild(),
    action: {
      default_title: PRODUCT_NAME,
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
    envPrefix: ['VITE_', 'WXT_'],
  }),
});
