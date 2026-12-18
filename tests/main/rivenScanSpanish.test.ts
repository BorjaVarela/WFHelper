import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { parseRivenStats } from "../../ipc/overlay/rivenScanText";
import { recognizeStatArea, rivenOcrOnnxAvailable } from "../../services/rivenOcrOnnx";

// OCR lines of a Spanish-language card: the PaddleOCR CH model reads Latin text, so the
// parser has to map DE's Spanish stat names back to the English ones the rest speaks.
function names(text: string): string[] {
  return parseRivenStats(text).map((stat) => stat.name);
}

describe("parseRivenStats with a Spanish card", () => {
  it("maps names and reads comma decimals", () => {
    const stats = parseRivenStats(
      "+120,5% Probabilidad crítica\n+90,1% Multidisparo\n+55,2% Daño crítico\n-45,3% Duración de estado",
    );
    expect(stats).toEqual([
      { name: "Critical Chance", positive: true, value: 120.5 },
      { name: "Multishot", positive: true, value: 90.1 },
      { name: "Critical Damage", positive: true, value: 55.2 },
      { name: "Status Duration", positive: false, value: 45.3 },
    ]);
  });

  it("ignores the DE particle between value and name", () => {
    const stats = parseRivenStats(
      "+90,1% de multidisparo\n+60,2% de daño\n-30,1% de velocidad de recarga",
    );
    expect(stats.map((s) => [s.name, s.value, s.positive])).toEqual([
      ["Multishot", 90.1, true],
      ["Damage", 60.2, true],
      ["Reload Speed", 30.1, false],
    ]);
  });

  it("survives lost accents, uppercase and a dropped enie", () => {
    const stats = parseRivenStats(
      "+120,5% PROBABILIDAD CRITICA\n+55,2% Dano a los Grineer\n+40,1% Cadencia de fuego\n-20,3% Daiio a los corpus",
    );
    expect(stats.map((s) => [s.name, s.value, s.positive])).toEqual([
      ["Critical Chance", 120.5, true],
      ["Damage to Grineer", 55.2, true],
      ["Fire Rate", 40.1, true],
      ["Damage to Corpus", 20.3, false],
    ]);
  });

  it("reads a faction multiplier with a comma", () => {
    const stats = parseRivenStats("+120,5% Probabilidad crítica\nx1,3 Daño a los infestados");
    expect(stats[1]).toEqual({
      name: "Damage to Infested",
      positive: true,
      value: 1.3,
      multiplier: true,
    });
  });

  it("flips recoil polarity like English", () => {
    const stats = parseRivenStats("+120,5% Probabilidad crítica\n-60,5% Retroceso");
    expect(stats[1]).toMatchObject({
      name: "Weapon Recoil",
      positive: true,
      displayPositive: false,
      value: 60.5,
    });
  });

  it("rejoins a name wrapped onto a second line", () => {
    const stats = parseRivenStats("+120,5% Probabilidad\ncrítica\n+45,2% Capacidad de\ncargador");
    expect(stats.map((s) => [s.name, s.value])).toEqual([
      ["Critical Chance", 120.5],
      ["Magazine Capacity", 45.2],
    ]);
  });

  it("tells slide attack crit from plain crit and melee attack speed from fire rate", () => {
    expect(
      names("+80,1% Probabilidad crítica en ataque deslizante\n+30,2% Velocidad de ataque"),
    ).toEqual(["Critical Chance for Slide Attack", "Attack Speed"]);
  });

  it("maps elements and drops the heavy attack qualifier", () => {
    expect(names("+60,1% Calor\n+50,2% Frío\n+99,1% Cadencia de fuego (x2 para arcos)")).toEqual([
      "Heat",
      "Cold",
      "Fire Rate",
    ]);
  });

  it("leaves English cards alone", () => {
    expect(names("+120.5% Critical Chance\n-45.3% Status Duration")).toEqual([
      "Critical Chance",
      "Status Duration",
    ]);
  });
});

// Real Spanish reroll screen (1467x960): old and new card side by side, dotted decimals,
// element icons inside the lines and wrapped names ("probabilidad / critica").
const REROLL = join(__dirname, "..", "fixtures", "riven", "es-reroll-paris.png");
const REROLL_CARDS = {
  left: { left: 120, top: 525, width: 580, height: 260 },
  right: { left: 895, top: 480, width: 470, height: 250 },
};

async function readRerollCard(card: keyof typeof REROLL_CARDS) {
  const rect = REROLL_CARDS[card];
  const { data, info } = await sharp(REROLL)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const result = await recognizeStatArea(data, info.width, info.height);
  return {
    lines: result.lines.map((line) => line.text),
    stats: parseRivenStats(result.text).map((s) => [s.name, s.positive, s.value]),
  };
}

describe.runIf(rivenOcrOnnxAvailable())("Spanish reroll screen on a saved capture", () => {
  it("reads the left card", async () => {
    const { lines, stats } = await readRerollCard("left");
    expect(lines).toContain("+230.7% de probabilidad");
    expect(stats).toEqual([
      ["Cold", true, 130],
      ["Critical Chance", true, 230.7],
      ["Puncture", false, 113.5],
    ]);
  }, 120000);

  it("reads the right card", async () => {
    const { stats } = await readRerollCard("right");
    expect(stats).toEqual([
      ["Status Duration", true, 158.7],
      ["Ammo Maximum", true, 74.3],
      ["Multishot", false, 50.4],
    ]);
  }, 120000);
});

it("parses the OCR lines of that capture", () => {
  const text =
    "Paris Critado\n+130% de *frio\n+230.7% de probabilidad\ncritica\n-113.5% de perforacion,\n" +
    "Paris Decibin\n+158.7% de duracion de\nestado\n+74.3% de municion\nmaxima\n-50.4% de multidisparo";
  expect(parseRivenStats(text).map((s) => [s.name, s.positive, s.value])).toEqual([
    ["Cold", true, 130],
    ["Critical Chance", true, 230.7],
    ["Puncture", false, 113.5],
    ["Status Duration", true, 158.7],
    ["Ammo Maximum", true, 74.3],
    ["Multishot", false, 50.4],
  ]);
});
