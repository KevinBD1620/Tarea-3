import { defineConfig } from 'vite';

// En desarrollo, /api se redirige a la API en Python (api/), así el front no necesita CORS.
export default defineConfig({
    server: {
        proxy: {
            '/api': 'http://127.0.0.1:8000',
        },
    },
});
