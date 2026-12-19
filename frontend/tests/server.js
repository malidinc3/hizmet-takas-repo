import { createServer } from "vite";
export default async function setup() {
  const server = await createServer({
    cacheDir: "node_modules/.vite-tests",
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify(""),
    },
    server: { port: 5189, strictPort: true, host: "127.0.0.1" },
  });
  const apiServer = await createServer({
    cacheDir: "node_modules/.vite-api-tests",
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify("http://127.0.0.1:8199"),
      "import.meta.env.VITE_LOCAL_DEMO_ACTORS": JSON.stringify("true"),
    },
    server: { port: 5190, strictPort: true, host: "127.0.0.1" },
  });
  const codeServer = await createServer({
    cacheDir: "node_modules/.vite-code-tests",
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify("http://127.0.0.1:8199"),
      "import.meta.env.VITE_EMAIL_CODE_AUTH": JSON.stringify("true"),
    },
    server: { port: 5191, strictPort: true, host: "127.0.0.1" },
  });
  const servers = [server, apiServer, codeServer];
  await Promise.all(servers.map((instance) => instance.listen()));
  return async () => {
    await Promise.all(servers.map((instance) => instance.close()));
  };
}
