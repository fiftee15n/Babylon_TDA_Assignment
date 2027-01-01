import { expect, test, type Page } from "@playwright/test";
import data from "../data/dashboard.json";

const TABS = ["Overview", "Compare units", "Inside Jamuna", "Pay checks", "Data and method"];
const open = (page: Page, name: string) => page.getByRole("tab", { name }).click();
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
});
test.afterEach(() => expect(errors).toEqual([]));

for (const name of TABS) {
  test(`${name}: opens, has no bad values and fits the screen`, async ({ page }, info) => {
    await open(page, name);
    await expect(page.getByRole("tab", { name })).toHaveAttribute("aria-selected", "true");
    await page.waitForTimeout(300);
    expect(await page.locator("main").innerText()).not.toMatch(/NaN|undefined|null|Infinity|\[object/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath("page.png"), fullPage: true });
  });
}

test("unit cards match the pipeline for every month", async ({ page }) => {
  for (const month of data.months) {
    const short = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    await page.getByRole("group", { name: "Month" }).getByRole("button", { name: short }).click();
    for (const row of data.monthly.filter((r) => r.month === month)) {
      const card = page.getByTestId(`card-${row.unit_name}`);
      await expect(card.locator(".big")).toHaveText(pct(row.output_vs_plan));
      await expect(card).toContainText(row.status);
      await expect(card).toContainText(pct(row.rework_rate, 1));
    }
  }
});

test("every measure works by month and by week", async ({ page }) => {
  await open(page, "Compare units");
  const select = page.getByLabel("Measure");
  const values = await select.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
  expect(values.length).toBe(8);
  for (const grain of ["Month", "Week"]) {
    await page.getByRole("button", { name: grain, exact: true }).click();
    for (const v of values) {
      await select.selectOption(v);
      await expect(page.locator(".recharts-line")).toHaveCount(4);
    }
  }
});

test("units can be switched off, including all of them", async ({ page }) => {
  await open(page, "Compare units");
  const units = page.getByRole("group", { name: "Units" });
  await units.getByRole("button", { name: "Padma" }).click();
  await expect(page.locator(".recharts-line")).toHaveCount(3);
  for (const u of ["Meghna", "Jamuna", "Karnaphuli"]) await units.getByRole("button", { name: u }).click();
  await expect(page.getByText("Choose at least one unit.")).toBeVisible();
});

test("leaver views and the staffing estimate respond", async ({ page }) => {
  await open(page, "Inside Jamuna");
  for (const b of ["Department", "Month", "Reason"]) {
    await page.getByRole("button", { name: b, exact: true }).click();
    const labels = await page.locator(".recharts-label-list text").allTextContents();
    expect(labels.reduce((s, t) => s + Number(t), 0)).toBe(data.kpis.leavers_by_unit.U3);
  }
  await page.getByRole("slider").fill("157");
  await expect(page.getByTestId("people")).toHaveText("157");
  await expect(page.getByTestId("share")).toHaveText(pct((157 * data.kpis.jamuna_pcs_per_person_day_nov) / data.kpis.jamuna_plan_per_day));
});

test("keyboard moves between tabs and downloads exist", async ({ page, request }) => {
  await page.getByRole("tab", { name: "Overview" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Compare units" })).toBeFocused();
  await open(page, "Data and method");
  for (const link of await page.locator("a[download]").all()) {
    const res = await request.get((await link.getAttribute("href"))!);
    expect(res.ok()).toBeTruthy();
    expect((await res.text()).length).toBeGreaterThan(500);
  }
});
