import { createServer } from "vite";
export default async function setup() {
  const server = await createServer({
    cacheDir: "node_modules/.vite-tests",
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify("http://127.0.0.1:8199"),
    },
    server: { port: 5189, strictPort: true, host: "127.0.0.1" },
  });
  await server.listen();
  return async () => {
    await server.close();
  };
}
