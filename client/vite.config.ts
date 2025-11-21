import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import fs from "node:fs";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const sslCert = path.resolve(process.cwd(), env.VITE_SSL_CERT ?? "../certs/localhost.pem");
  const sslKey = path.resolve(process.cwd(), env.VITE_SSL_KEY ?? "../certs/localhost-key.pem");

  const httpsOptions = fs.existsSync(sslCert) && fs.existsSync(sslKey)
    ? { cert: fs.readFileSync(sslCert), key: fs.readFileSync(sslKey) }
    : false;

  return {
    plugins: [react()],
    server: {
      host: "0.0.0.0",
      port: Number(env.CLIENT_DEV_PORT ?? 5173),
      https: httpsOptions || undefined,
      proxy: {
        "/api": {
          target: env.VITE_API_BASE_URL ?? "https://localhost",
          changeOrigin: true,
          secure: false
        }
      }
    },
    preview: {
      https: httpsOptions || undefined
    }
  };
});
