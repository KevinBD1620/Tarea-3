import { defineConfig } from 'vite';

// En desarrollo, /api se redirige a la API Node (api/), así el front no necesita CORS.
export default defineConfig({
    server: {
        proxy: {
            '/api': 'http://localhost:3000',
        },
    },
});
