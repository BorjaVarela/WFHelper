import { test, expect } from "@playwright/test";

import {
  closeElectronTestHarness,
  launchElectronTestHarness,
  type ElectronTestHarness,
} from "./electronTestHarness";

const SYNTH_DECONSTRUCT = "/Lotus/Upgrades/Mods/Sets/Synth/SentinelSynthDeconstructMod";
const SERRATION = "/Lotus/Upgrades/Mods/Rifle/WeaponDamageAmountMod";

function inventory() {
  return {
    Suits: [],
    RawUpgrades: [
      { ItemType: SYNTH_DECONSTRUCT, ItemCount: 1 },
      { ItemType: SERRATION, ItemCount: 2 },
    ],
  };
}

async function visibleNames(page: ElectronTestHarness["page"]): Promise<string[]> {
  return page
    .locator(".item-name")
    .evaluateAll((els) => els.map((el) => el.textContent?.trim() ?? ""));
}

test.describe("Inventory mod collection", () => {
  test.setTimeout(180_000);

  let harness: ElectronTestHarness | undefined;

  test.beforeAll(async () => {
    harness = await launchElectronTestHarness("wfh-mod-collection-", { inventory: inventory() });
    await harness.page.locator('#sidebar [data-view="inventory"]').click();
    await harness.page.locator('[data-tour-tab="mods"]').click();
    await expect(harness.page.locator("[data-mod-collection-bar]")).toBeVisible({
      timeout: 15_000,
    });
  });

  test.afterAll(async () => {
    await closeElectronTestHarness(harness);
  });

  test("groups the mod filters under labelled headings", async () => {
    const page = harness!.page;
    for (const group of ["collection", "mod", "source"]) {
      await expect(page.locator(`[data-mod-group="${group}"] legend`)).toBeVisible();
    }
  });

  test("lists only owned mods until the collection widens", async () => {
    const page = harness!.page;
    await expect
      .poll(async () => (await visibleNames(page)).sort())
      .toEqual(["Serration", "Synth Deconstruct"]);
  });

  test("a set shows the whole set, owned or not, with progress", async ({
    browserName: _browserName,
  }, testInfo) => {
    const page = harness!.page;
    await page.locator('[data-segment-value="all"]').click();
    await page.locator('[data-mod-filter="set"]').selectOption("Synth");

    await expect
      .poll(async () => (await visibleNames(page)).sort())
      .toEqual(["Synth Charge", "Synth Deconstruct", "Synth Fiber", "Synth Reflex"]);
    await expect(page.locator("[data-mod-set-progress]")).toHaveText("Synth set: 1 of 4 owned");
    await expect(page.locator("[data-card-missing]")).toHaveCount(3);
    // Card art is lazy; wait for it so the screenshot shows the real cards.
    await expect
      .poll(() =>
        page
          .locator(".item-card .item-img")
          .evaluateAll((els) => els.every((el) => (el as HTMLImageElement).complete)),
      )
      .toBe(true);
    await page.screenshot({ path: testInfo.outputPath("mod-collection-synth.png") });

    await page.locator('[data-segment-value="missing"]').click();
    await expect
      .poll(async () => (await visibleNames(page)).sort())
      .toEqual(["Synth Charge", "Synth Fiber", "Synth Reflex"]);
  });

  test("source and planet narrow the list, and Clear resets them", async () => {
    const page = harness!.page;
    await page.locator('[data-mod-filter="source"]').selectOption("bounty");
    await page.locator('[data-mod-filter="place"]').selectOption("Venus");
    const names = await visibleNames(page);
    expect(names.length).toBeGreaterThan(0);
    expect(names).toContain("Synth Reflex");

    await page.locator("[data-mod-filter-clear]").click();
    await expect(page.locator('[data-mod-filter="set"]')).toHaveValue("");
    await expect(page.locator("[data-mod-filter-clear]")).toHaveCount(0);
    await expect.poll(async () => (await visibleNames(page)).length).toBeGreaterThan(100);
  });

  test("the choice survives a reload", async () => {
    const page = harness!.page;
    await page.reload();
    await expect(page.locator("#sidebar")).toBeVisible({ timeout: 90_000 });
    await page.locator('#sidebar [data-view="inventory"]').click();
    await expect(page.locator('[data-segment-value="missing"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.locator('[data-segment-value="owned"]').click();
  });
});
