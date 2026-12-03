import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // onnxruntime-node and ffmpeg-static ship native binaries, so Next must not try to bundle them.
  serverExternalPackages: ["onnxruntime-node", "ffmpeg-static"],
};

export default nextConfig;
