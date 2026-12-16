import type { NextConfig } from "next";

// standalone output = a self-contained server for Azure App Service / Container Apps
const config: NextConfig = { output: "standalone" };
export default config;
