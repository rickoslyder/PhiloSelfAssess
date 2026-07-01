import { fileURLToPath } from "url";
import { dirname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pin the workspace root — a stray package-lock.json in $HOME confuses Next's inference.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
