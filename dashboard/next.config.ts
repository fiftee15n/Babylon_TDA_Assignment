import type { NextConfig } from "next";

// Pin the root so a lockfile elsewhere on the machine cannot confuse the build
const config: NextConfig = { turbopack: { root: __dirname } };
export default config;
