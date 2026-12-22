import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import fs from "fs";
import { componentTagger } from "lovable-tagger";

function localBackgroundUploadPlugin(turnstileSecret?: string): Plugin {
  const verifiedUsers = new Set<string>();

  type MiddlewareHost = {
    middlewares: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      use: (route: string, handler: (req: any, res: any, next?: () => void) => void) => unknown;
    };
  };

  // Dùng chung cho cả dev server và preview server (bản build production).
  const attachBackgroundApi = (server: MiddlewareHost) => {
      // Tài nguyên có hash/ít đổi: cho trình duyệt cache lâu để lần sau tải nhanh hơn.
      server.middlewares.use((req, res, next) => {
        const url = String(req.url || "");
        if (/^\/(assets\/|backgrounds\/|fonts\/|logo-|favicon-)/.test(url)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
        next?.();
      });
      // Tệp chuẩn cho tác nhân AI: llms.txt và ARD manifest.
      server.middlewares.use("/llms.txt", (_req, res) => {
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.end(fs.readFileSync(path.resolve(import.meta.dirname, "public/llms.txt"), "utf-8"));
      });
      server.middlewares.use("/.well-known/ard.json", (_req, res) => {
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.end(fs.readFileSync(path.resolve(import.meta.dirname, "public/.well-known/ard.json"), "utf-8"));
      });
      server.middlewares.use("/api/upload-background", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        const maxPayloadBytes = 8 * 1024 * 1024; // ~5MB file in base64

        req.on("data", (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxPayloadBytes) {
            res.statusCode = 413;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "File quá lớn (tối đa 5MB)" }));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });

        req.on("end", async () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
            const dataUrl = String(body?.dataUrl || "");
            const userId = String(body?.userId || "user").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "user";
            const captchaToken = String(body?.captchaToken || "");

            if (turnstileSecret && !verifiedUsers.has(userId)) {
              if (!captchaToken) {
                res.statusCode = 403;
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify({ error: "Vui lòng xác thực Captcha trước khi tải ảnh lên" }));
                return;
              }
              const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ secret: turnstileSecret, response: captchaToken }),
              });
              const verifyData = (await verifyRes.json()) as { success?: boolean };
              if (!verifyData?.success) {
                res.statusCode = 403;
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify({ error: "Xác thực Captcha thất bại" }));
                return;
              }
              verifiedUsers.add(userId);
            }

            const match = dataUrl.match(/^data:(image\/(webp|gif|png|jpeg|bmp|avif)|video\/(mp4|webm|quicktime|x-m4v));base64,([A-Za-z0-9+/=\s]+)$/);
            if (!match) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Định dạng file không hợp lệ" }));
              return;
            }

            const isVideoUpload = match[1].startsWith("video/");
            const rawExt = isVideoUpload ? match[3] : match[2];
            const ext = isVideoUpload
              ? (rawExt === "quicktime" ? "mov" : rawExt === "x-m4v" ? "m4v" : rawExt)
              : rawExt === "jpeg" ? "jpg" : rawExt;
            const buffer = Buffer.from(match[4], "base64");
            if (buffer.length > 5 * 1024 * 1024) {
              res.statusCode = 413;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: isVideoUpload ? "Video vượt quá giới hạn 5MB" : "Ảnh vượt quá giới hạn 5MB" }));
              return;
            }

            // Kiểm tra chữ ký đầu file thật phải khớp loại ảnh đã khai, chặn file lạ/virus đội lốt ảnh
            const startsWith = (sig: number[], offset = 0) =>
              sig.every((b, i) => buffer[offset + i] === b);
            const isWebp = buffer.length >= 12 && startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
            const isGif = startsWith([0x47, 0x49, 0x46, 0x38]);
            const isPng = startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
            const isJpeg = startsWith([0xff, 0xd8, 0xff]);
            const isBmp = startsWith([0x42, 0x4d]); // 'BM'
            const isAvif =
              buffer.length >= 12 &&
              startsWith([0x66, 0x74, 0x79, 0x70], 4) &&
              (startsWith([0x61, 0x76, 0x69, 0x66], 8) || startsWith([0x61, 0x76, 0x69, 0x73], 8)); // brand 'avif'/'avis'
            const isMp4Family =
              buffer.length >= 12 &&
              startsWith([0x66, 0x74, 0x79, 0x70], 4); // 'ftyp' ở byte 4-7 (mp4, mov, m4v)
            const isWebm = startsWith([0x1a, 0x45, 0xdf, 0xa3]); // EBML header của WebM
            const signatureOk = isVideoUpload
              ? ext === "webm"
                ? isWebm
                : isMp4Family
              : (ext === "webp" && isWebp) ||
                (ext === "gif" && isGif) ||
                (ext === "png" && isPng) ||
                (ext === "jpg" && isJpeg) ||
                (ext === "bmp" && isBmp) ||
                (ext === "avif" && isAvif);
            if (!signatureOk) {
              res.statusCode = 400;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Nội dung file không đúng định dạng ảnh đã khai. File đã bị từ chối." }));
              return;
            }

            const uploadDir = path.resolve(import.meta.dirname, "public/backgrounds");
            fs.mkdirSync(uploadDir, { recursive: true });
            const existingUserFiles = fs.readdirSync(uploadDir).filter((f) => f.startsWith(`${userId}-`));
            if (existingUserFiles.length >= 10) {
              res.statusCode = 429;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ error: "Bạn đã đạt giới hạn tối đa 10 file trên máy chủ" }));
              return;
            }
            const fileName = `${userId}-${Date.now()}.${ext}`;
            fs.writeFileSync(path.join(uploadDir, fileName), buffer);
            // Bản build production phục vụ file từ dist/backgrounds: ghi thêm vào đó để ảnh mới có hiệu lực ngay.
            const distDir = path.resolve(import.meta.dirname, "dist");
            if (fs.existsSync(distDir)) {
              const distUploadDir = path.join(distDir, "backgrounds");
              fs.mkdirSync(distUploadDir, { recursive: true });
              fs.writeFileSync(path.join(distUploadDir, fileName), buffer);
            }

            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ url: `/backgrounds/${fileName}` }));
          } catch (err) {
            console.error("[upload-background]", err);
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Không thể xử lý dữ liệu tải lên" }));
          }
        });
      });

      server.middlewares.use("/api/delete-background", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
            const oldUrl = String(body?.oldUrl || "");
            const userId = String(body?.userId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16);
            if (userId && oldUrl.startsWith("/backgrounds/")) {
              const oldFileName = path.basename(oldUrl.split("?")[0]);
              if (oldFileName && oldFileName.startsWith(`${userId}-`)) {
                for (const dir of ["public/backgrounds", "dist/backgrounds"]) {
                  const oldFilePath = path.resolve(import.meta.dirname, dir, oldFileName);
                  if (fs.existsSync(oldFilePath)) fs.unlinkSync(oldFilePath);
                }
              }
            }
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Invalid request" }));
          }
        });
      });
  };

  return {
    name: "local-background-upload",
    configureServer(server) {
      attachBackgroundApi(server as unknown as MiddlewareHost);
    },
    configurePreviewServer(server) {
      attachBackgroundApi(server as unknown as MiddlewareHost);
    },
  };
}

// Nhúng CSS toàn cục vào HTML của bản build.
// CSS hiện là một tệp duy nhất và cần có ngay khi vẽ trang; gửi kèm HTML sẽ bỏ được
// một vòng tải mạng chặn hiển thị (Lighthouse: render-blocking request), giúp FCP/LCP sớm hơn.
// Chỉ áp dụng cho build production, không ảnh hưởng dev server.
function inlineCssPlugin(): Plugin {
  let outDir = "dist";

  return {
    name: "zendaka-inline-css",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const htmlPath = path.resolve(outDir, "index.html");
      if (!fs.existsSync(htmlPath)) return;

      let html = fs.readFileSync(htmlPath, "utf-8");
      let inlineCss = "";

      html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (tag) => {
        const href = tag.match(/href="([^"]+\.css)"/)?.[1];
        if (!href || /^(https?:)?\/\//.test(href)) return tag;

        const cssPath = path.resolve(outDir, href.replace(/^\//, ""));
        if (!fs.existsSync(cssPath)) return tag;

        // Đóng thẻ </style> trong nội dung CSS (nếu có) để không cắt sớm khối style.
        inlineCss += fs.readFileSync(cssPath, "utf-8").replace(/<\/style/gi, "<\\/style") + "\n";
        fs.unlinkSync(cssPath);
        return "";
      });

      if (inlineCss) {
        // Đặt CSS ngay trong <head> để trình duyệt có style trước khi vẽ nội dung.
        html = html.replace("</head>", () => `  <style>${inlineCss}</style>\n  </head>`);
      }
      fs.writeFileSync(htmlPath, html);
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    server: {
      host: "0.0.0.0",
      port: 8080,
      hmr: {
        overlay: false,
        clientPort: 443,
        host: 'zendakavn.dpdns.org',
        protocol: 'wss',
      },
      allowedHosts: [
        "www.zendakavn.dpdns.org",
        "zendakavn.dpdns.org",
        "all"
      ],
    },
    // Chạy `npm run build` rồi `npm run preview` để phục vụ bản production nhẹ và nhanh hơn dev server.
    preview: {
      host: "0.0.0.0",
      port: 8080,
      allowedHosts: [
        "www.zendakavn.dpdns.org",
        "zendakavn.dpdns.org",
        "all"
      ],
    },
    plugins: [react(), tailwindcss(), localBackgroundUploadPlugin(env.TURNSTILE_SECRET_KEY), mode === "development" && componentTagger(), inlineCssPlugin()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            // Tách React core để cache lâu dài vì ít thay đổi
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            // Tách các thư viện UI/Icons (thường là phần nặng nhất)
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            // Tách Supabase
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            // Các node_modules khác
            return 'vendor';
          }
        },
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
  };
});