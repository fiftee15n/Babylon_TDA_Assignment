import { expect, test, type Page } from "@playwright/test";
import data from "../data/dashboard.json";

const TABS = ["Overview", "Compare units", "Inside Jamuna", "Pay checks", "Background numbers", "Data and method"];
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
      await expect(card.locator(".big")).toHaveText(pct(row.output_vs_plan, 1));
      await expect(card).toContainText(row.status);
      await expect(page.getByTestId("bars-rework_rate").locator("figure")).toHaveAttribute("aria-label", new RegExp(`${row.unit_name} ${pct(row.rework_rate, 1)}`));
    }
  }
});

test("every measure works by month and by week", async ({ page }) => {
  await open(page, "Compare units");
  const select = page.getByLabel("Measure");
  const values = await select.locator("option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
  expect(values.length).toBe(13);
  const monthOnly = ["turnover_rate", "gap_per_day", "ot_cost_per_piece", "pay_cost_per_piece", "long_week_share"];
  for (const grain of ["Month", "Week"]) {
    await select.selectOption("output_vs_plan");
    await page.getByRole("button", { name: grain, exact: true }).click();
    for (const v of values) {
      await select.selectOption(v);
      await expect(page.locator(".recharts-line")).toHaveCount(4);
      await expect(page.getByText("This measure is shown by month only")).toHaveCount(monthOnly.includes(v) ? 1 : 0);
    }
  }
});

test("every bar chart shows the pipeline's value for each unit", async ({ page }) => {
  const one = (v: number) => v.toFixed(1), whole = (v: number) => (Math.round(v) || 0).toLocaleString("en-GB");
  const panels = { rework_rate: (v: number) => pct(v, 1), absence_rate: (v: number) => pct(v, 1), ot_per_present_day: one, safety_incidents: whole, long_week_share: (v: number) => pct(v, 1),
    turnover_rate: (v: number) => pct(v, 1), gap_per_day: whole, ot_cost_per_piece: one, pay_cost_per_piece: one };
  for (const [label, month] of [["Jun", "2026-06"], ["Oct", "2026-10"], ["Nov", "2026-11"]]) {
    await page.getByRole("group", { name: "Month" }).getByRole("button", { name: label }).click();
    for (const [key, format] of Object.entries(panels)) {
      const expected = data.units.map((u) => format(data.monthly.find((r) => r.month === month && r.unit_name === u)![key as keyof typeof panels]));
      await expect(page.getByTestId(`bars-${key}`).locator(".ubar b")).toHaveText(expected);
    }
  }
});

test("clicking a unit highlights it and clicking again clears it", async ({ page }) => {
  const card = page.getByTestId("card-Meghna");
  const bars = page.getByTestId("bars-rework_rate").locator(".ubar");
  const opacity = () => bars.evaluateAll((all) => all.map((b) => getComputedStyle(b).opacity));
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect.poll(opacity).toEqual(["0.25", "1", "0.25", "0.25"]);
  // names, badges and figures on the cards never fade
  const faint = await page.locator(".unit, .unit *").evaluateAll((all) => all.filter((e) => getComputedStyle(e).opacity !== "1").length);
  expect(faint).toBe(0);
  await card.click();
  await expect.poll(opacity).toEqual(["1", "1", "1", "1"]);
});

test("safety section shows the log remarks and both totals", async ({ page }) => {
  await open(page, "Inside Jamuna");
  await expect(page.getByRole("region", { name: "Safety remarks" }).locator("tbody tr")).toHaveCount(5);
  await expect(page.getByText(`${data.kpis.safety_by_unit.U3} safety incidents`).last()).toBeVisible();
  await expect(page.getByText("This is not a finding that the law was broken.")).toBeVisible();
  const axis = page.getByRole("heading", { name: "Safety incidents each month" }).locator("..").locator(".recharts-yAxis-tick-labels text");
  const ticks = (await axis.allTextContents()).map(Number);
  expect(ticks.length).toBeGreaterThan(2);
  expect(new Set(ticks.slice(1).map((t, i) => t - ticks[i])).size).toBe(1);      // even steps, so no label was rounded
});

test("the footer gives the name and data period on every page", async ({ page }) => {
  for (const tab of await page.getByRole("tab").all()) {
    await tab.click();
    await expect(page.locator("footer")).toHaveText(/Jahangir Alam Tamal.*1 June to 30 November 2026/);
  }
});

test("the pay case tables need no sideways scrolling", async ({ page }) => {
  await open(page, "Pay checks");
  await page.getByText("See the cases").click();
  for (const spacing of ["normal", "0.08em"]) {      // the second stands in for devices with a wider font
    await page.addStyleTag({ content: `.fit { letter-spacing: ${spacing}; }` });
    for (const name of ["Overtime cases", "Unmatched IDs"]) {
      const table = page.getByRole("region", { name });
      await expect(table).toBeVisible();
      expect(await table.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    }
  }
  if (page.viewportSize()!.width > 1180) {      // side by side, both end on the same line
    const [a, b] = await page.locator(".cases .scroll").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().bottom));
    expect(Math.abs(a - b)).toBeLessThan(1);
  }
});

test("three first actions, and the button shows four next ones, each with an owner and a date", async ({ page }) => {
  await open(page, "Overview");
  await expect(page.locator(".actions li:visible")).toHaveCount(3);
  const next = page.locator(".nextbox li");
  await expect(next).toHaveCount(4);
  await expect(next.first()).toBeHidden();
  await page.locator(".fill").scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  const m = await motion(page, async () => {
    await page.getByRole("button", { name: "View 4 more actions" }).click();
    await expect(next.last()).toBeVisible();
    if (page.viewportSize()!.width > 900) {      // the chart stretches with the list, leaving no empty space under it
      for (const spacing of ["normal", "0.08em"]) {      // the second stands in for devices with a wider font
        await page.addStyleTag({ content: `.actions { letter-spacing: ${spacing}; }` });
        const [card, chart] = await page.locator(".card:has(> .fill), .fill").evaluateAll((all) => all.map((e) => e.getBoundingClientRect().bottom));
        expect(card - chart).toBeLessThan(20);
      }
    }
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "View less" }).click();
    await expect(next.first()).toBeHidden();
  });
  expect(m.names.filter((n) => ["draw", "appear"].includes(n))).toEqual([]);      // the chart only changes height
  await page.getByRole("button", { name: "View 4 more actions" }).click();
  for (const item of await page.locator(".actions li").all()) {
    await expect(item.locator(".owner").first()).toHaveText(/^[A-Z].+ \S+/);
    await expect(item.locator("time").first()).toHaveText(/January|March|Next pay run/);
    expect(await item.locator("mark").count()).toBeGreaterThan(0);      // the key words stand out
    expect(await item.innerText()).not.toContain("*");
  }
});

test("the headline and the actions say which month they are based on, whatever month is chosen", async ({ page }) => {
  await page.getByRole("group", { name: "Month" }).getByRole("button", { name: "Oct" }).click();
  await expect(page.locator("h1 + .asof")).toHaveText("Unit status as of November 2026");
  await expect(page.getByRole("heading", { name: "Where to act first" })).toContainText("Based on November 2026");
  // and the headline is true for that month
  const status = (unit: string) => data.monthly.find((r) => r.month === "2026-11" && r.unit_name === unit)!.status;
  expect(["Jamuna", "Padma"].map(status)).toEqual(["Act now", "Watch"]);
});

test("the payroll chart says what November would be without the questioned pay", async ({ page }) => {
  const card = page.locator(".card", { has: page.getByRole("heading", { name: "Jamuna's output fell much faster than its payroll" }) });
  await expect(card).toContainText("Payroll includes the questioned pay. Without it, November would be about 94.");
});

test("no unit shares the grey used for plans and averages", async ({ page }) => {
  const swatch = (name: string) => page.locator(".legend li", { hasText: new RegExp(`^${name}$`) }).first().locator("i").evaluate((e) => getComputedStyle(e).backgroundColor);
  const planned = await swatch("Planned"), units = await Promise.all(data.units.map(swatch));
  await open(page, "Inside Jamuna");
  const average = await swatch("Average of other units");
  expect(new Set([...units, planned, average]).size).toBe(6);
  for (const c of units) { const v = c.match(/\d+/g)!.map(Number); expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(60); }      // a real colour, not a grey
});

test("ring charts show each unit's share of the six-month total", async ({ page }) => {
  for (const [key, title] of [["short", "Pieces short of plan"], ["leavers", "People who left"], ["safety_incidents", "Safety incidents"]] as const) {
    const ring = page.getByRole("figure", { name: `${title}: Padma` });
    const total = data.shares.reduce((sum, r) => sum + r[key], 0);
    await expect(ring.locator(".middle b")).toHaveText(total.toLocaleString("en-US"));
    await expect(ring.locator("li b")).toHaveText(data.shares.map((r) => pct(r[key] / total)));
  }
});

// Names of the animations that start while `act` runs, and whether any of them moves text
async function motion(page: Page, act: () => Promise<unknown>) {
  await page.evaluate(() => {
    const w = window as unknown as { seen: Set<string>; text: string[] };
    w.seen = new Set(); w.text = [];
    for (const type of ["animationstart", "transitionrun"]) document.addEventListener(type, (e) => {
      const el = e.target as Element;
      if (el.matches(".recharts-tooltip-wrapper, .unit")) return;      // these follow the mouse and are not part of the chart animations
      w.seen.add(e instanceof AnimationEvent ? e.animationName : `to ${(e as TransitionEvent).propertyName}`);
      if (el.textContent?.trim() && !el.matches(".recharts-surface")) w.text.push(el.outerHTML.slice(0, 80));
    });
  });
  await act();
  await page.waitForTimeout(1300);
  return page.evaluate(() => { const w = window as unknown as { seen: Set<string>; text: string[] }; return { names: [...w.seen], text: w.text }; });
}

test("charts animate on a new page, a new month and on scrolling, but text does not", async ({ page }) => {
  const tab = await motion(page, () => open(page, "Inside Jamuna"));
  expect(tab.names).toEqual(expect.arrayContaining(["draw", "appear"]));
  const back = await motion(page, () => open(page, "Overview"));
  expect(back.names).toEqual(expect.arrayContaining(["dial"]));
  const scroll = await motion(page, async () => {
    for (const f of await page.locator("figure").all()) await f.scrollIntoViewIfNeeded();
  });
  expect(scroll.names).toEqual(expect.arrayContaining(["sweep", "grow-right", "grow-up"]));
  const month = await motion(page, () => page.getByRole("group", { name: "Month" }).getByRole("button", { name: "Jun" }).click());
  expect(month.names).toEqual(expect.arrayContaining(["to stroke-dasharray", "to width", "grow-up"]));
  for (const m of [tab, back, scroll, month]) expect(m.text).toEqual([]);
});

test("unit cards lift under the mouse, settle back and stay steady at the edge", async ({ page }) => {
  const card = page.getByTestId("card-Meghna");
  const lift = () => card.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).f);
  await card.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1);      // the very bottom edge
  await expect.poll(lift).toBe(-4);
  await page.waitForTimeout(300);
  expect(await lift()).toBe(-4);
  await page.mouse.move(0, 0);
  await expect.poll(lift).toBe(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await card.hover();
  expect(await lift()).toBe(0);
});

test("animations wait for the page to be ready, then always finish", async ({ page }) => {
  expect(await (await page.request.get("/")).text()).toContain("data-hold");      // held from the very first paint
  for (const name of ["Overview", ...TABS]) {
    await open(page, name);
    await expect(page.locator("main")).not.toHaveAttribute("data-hold", "");
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState !== "finished").length)).toBe(0);
  }
});

test("every chart is fully drawn within half a second", async ({ page }) => {
  for (const name of ["Inside Jamuna", "Overview", "Pay checks"]) {
    await open(page, name);
    const slowest = await page.evaluate(() => {
      document.querySelectorAll("[data-wait]").forEach((e) => e.removeAttribute("data-wait"));      // count the charts further down too
      // read from the styles, so it does not matter whether an animation has already ended
      const seconds = (v: string) => Math.max(...v.split(",").map(parseFloat));
      return 1000 * Math.max(...[...document.querySelectorAll("figure *, .dial")].map((e) => getComputedStyle(e)).filter((s) => s.animationName !== "none").map((s) => seconds(s.animationDuration) + seconds(s.animationDelay)));
    });
    expect(slowest).toBeGreaterThan(0);
    expect(slowest).toBeLessThanOrEqual(500);
  }
});

test("resizing the window does not make the charts draw again from empty", async ({ page }) => {
  const main = page.locator("main");
  await expect(main).not.toHaveAttribute("data-hold", "");
  await page.locator(".fill").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const { width, height } = page.viewportSize()!;
  const started = await page.evaluateHandle(() => {
    const names: string[] = [];
    document.addEventListener("animationstart", (e) => names.push(e.animationName));
    return names;
  });
  await page.setViewportSize({ width: width === 390 ? 800 : 700, height });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width, height: height + 1500 });
  await page.waitForTimeout(400);
  expect(await started.jsonValue()).toEqual([]);
  await expect(page.locator(".fill .recharts-line-curve")).toHaveCount(8);
  // A new tab animates as usual
  await open(page, "Compare units");
  await expect(main).not.toHaveAttribute("data-still", "");
});

test("nothing moves when the device asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const m = await motion(page, () => open(page, "Pay checks"));
  expect(m.names).toEqual([]);
});

test("the chosen unit comes to the front and no chart is redrawn", async ({ page }) => {
  const figure = page.getByRole("figure", { name: "Output vs plan by unit and month" });
  await expect(figure.locator(".recharts-line.front")).toHaveCount(4);
  const shown = (kind: string) => figure.locator(`.recharts-line.${kind}`).evaluateAll((all) => all.map((l) => Number(getComputedStyle(l).opacity)));
  await expect(page.locator("main")).not.toHaveAttribute("data-hold", "");
  await page.waitForTimeout(1300);
  await page.evaluate(() => document.querySelectorAll(".recharts-line-curve, .recharts-symbols").forEach((e) => e.setAttribute("data-original", "")));
  const m = await motion(page, async () => {
    for (const unit of data.units) {
      await page.getByTestId(`card-${unit}`).click();
      await expect.poll(() => shown("front")).toEqual(data.units.map((u) => (u === unit ? 1 : 0)));
      await expect.poll(() => shown("u")).toEqual(data.units.map((u) => (u === unit ? 1 : 0.15)));
      // the dots are drawn in a layer of their own, so check them too
      const bright = () => figure.locator(".recharts-line-dot").evaluateAll((all) => all.filter((d) => getComputedStyle(d).opacity === "1").map((d) => d.getAttribute("class")!));
      await expect.poll(async () => (await bright()).length).toBe(12);      // six months, the normal dot and the bold one
      expect((await bright()).every((c) => c.includes(`-${unit}`))).toBe(true);
    }
    await page.getByTestId(`card-${data.units.at(-1)}`).click();
    await expect.poll(() => shown("u")).toEqual([1, 1, 1, 1]);
  });
  expect(m.names.filter((n) => ["draw", "appear", "grow-up"].includes(n))).toEqual([]);      // fades only, nothing is drawn again
  await expect(page.locator(".recharts-line-curve:not([data-original]), .recharts-symbols:not([data-original])")).toHaveCount(0);
});

test("background numbers change with the period and are all explained", async ({ page }) => {
  await open(page, "Background numbers");
  const made = page.getByRole("region", { name: "Background numbers" }).getByRole("row", { name: "Actual production" }).getByRole("cell").nth(3);
  for (const [label, month] of [["All six months", "all"], ["Aug", "2026-08"]]) {
    await page.getByRole("button", { name: label }).click();
    await expect(made).toHaveText(data.background.find((r) => r.month === month && r.unit_name === "Jamuna")!.produced_pcs.toLocaleString("en-GB"));
  }
  await expect(page.getByRole("region", { name: "Descriptions" }).locator("tbody tr")).toHaveCount(9);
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
