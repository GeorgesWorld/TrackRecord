import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    // Keep Next's generated widths aligned with the local cover cache buckets.
    deviceSizes: [480, 640, 960, 1280],
    imageSizes: [96, 160, 240, 320],
  },
};

export default nextConfig;
