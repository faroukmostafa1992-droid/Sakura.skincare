import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        storefront: resolve(process.cwd(), 'index.html'),
        admin: resolve(process.cwd(), 'admin.html'),
        adminAccess: resolve(process.cwd(), 'admin-access.html'),
        adminDashboardPreview: resolve(process.cwd(), 'admin-dashboard-preview.html')
      }
    }
  }
});
