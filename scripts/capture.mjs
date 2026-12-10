import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = "http://127.0.0.1:4173/mood-color-calendar/";

function waitForServer() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(async () => {
      try {
        const response = await fetch(base);
        if (response.ok) {
          clearInterval(timer);
          resolve();
        }
      } catch {
        if (Date.now() - started > 90_000) {
          clearInterval(timer);
          reject(new Error("preview did not start"));
        }
      }
    }, 400);
  });
}

await mkdir("docs", { recursive: true });
await mkdir("/tmp/mood-video", { recursive: true });

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], {
  stdio: "inherit",
  env: process.env,
  detached: true,
});

try {
  await waitForServer();
  const browser = await chromium.launch();
  const clock = new Date("2026-12-10T10:00:00+09:00");

  const hero = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    deviceScaleFactor: 2,
  });
  const heroPage = await hero.newPage();
  await heroPage.clock.install({ time: clock });
  await heroPage.goto(`${base}?demo=1`);
  await heroPage.getByText("은행잎").waitFor();
  await heroPage.evaluate(() => document.fonts.ready);
  await heroPage.waitForTimeout(400);
  await heroPage.screenshot({ path: "docs/hero.png" });
  await hero.close();

  const film = await browser.newContext({
    viewport: { width: 1100, height: 760 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    recordVideo: { dir: "/tmp/mood-video", size: { width: 1100, height: 760 } },
  });
  const page = await film.newPage();
  await page.clock.install({ time: clock });
  await page.goto(`${base}?demo=1`);
  await page.getByText("은행잎").waitFor();
  await page.evaluate(() => document.fonts.ready);
  const box = page.getByRole("textbox", { name: "오늘 한 줄" });
  await box.click();
  await box.fill("");
  await box.pressSequentially("동아리 무대가 내일이라서 가슴이 계속 설렌다", { delay: 45 });
  await page.getByText(/설렘 ·/).waitFor();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "남기기" }).click();
  await page.getByText("이 날의 마음을 남겼어요.").waitFor();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "한 해" }).click();
  await page.getByRole("grid", { name: /2026년 감정/ }).waitFor();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "흐름" }).click();
  await page.getByRole("button", { name: "올해" }).click();
  await page.getByText("가장 많아요").waitFor();
  await page.waitForTimeout(1200);
  const video = page.video();
  await film.close();
  const source = await video?.path();
  if (!source) throw new Error("missing video");
  await new Promise((resolve, reject) => {
    const ffmpeg = spawn(
      "ffmpeg",
      [
        "-y",
        "-ss",
        "0.6",
        "-i",
        source,
        "-vf",
        "fps=10,scale=880:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4",
        "docs/demo.gif",
      ],
      { stdio: "inherit" },
    );
    ffmpeg.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))));
  });
  await browser.close();
  console.log("captured docs/hero.png and docs/demo.gif");
} finally {
  try {
    process.kill(-preview.pid, "SIGTERM");
  } catch {
    preview.kill("SIGTERM");
  }
}
