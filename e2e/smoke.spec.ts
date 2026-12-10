import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-10T10:00:00+09:00") });
});

test("writes a line, paints the day, and keeps it on this device", async ({ page }) => {
  await page.goto("/mood-color-calendar/");
  await expect(page.getByRole("heading", { name: "12월", exact: true })).toBeVisible();
  const composer = page.getByRole("textbox", { name: "오늘 한 줄" });
  await composer.fill("오늘 친구와 웃어서 정말 기뻤다");
  await expect(page.getByText(/기쁨 ·/)).toBeVisible();
  const save = page.getByRole("button", { name: "남기기" });
  const box = await save.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await save.click();
  await expect(page.getByText("이 날의 마음을 남겼어요.")).toBeVisible();
  await expect(page.getByRole("gridcell", { name: /12월 10일.*기쁨/ })).toBeVisible();

  await page.getByRole("button", { name: "한 해" }).click();
  await expect(page.getByRole("grid", { name: /2026년 감정/ })).toBeVisible();
  await page.getByRole("button", { name: "흐름" }).click();
  await expect(page.getByText("가장 많아요")).toBeVisible();
});

test("demo mode shows last month and search on a phone-sized screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mood-color-calendar/?demo=1");
  await expect(page.getByText("지난달 오늘")).toBeVisible();
  await expect(page.getByText("은행잎")).toBeVisible();
  const nav = page.getByRole("button", { name: "찾기" });
  const box = await nav.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await nav.click();
  await page.getByPlaceholder("문장 속 단어를 적어 보세요").fill("은행잎");
  await expect(page.getByRole("button", { name: /은행잎/ })).toBeVisible();
  await page.getByRole("button", { name: "설정" }).click();
  await page.getByRole("button", { name: "어둡게" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
