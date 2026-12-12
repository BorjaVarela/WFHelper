const DETHCUBE = "/Lotus/Types/Sentinels/SentinelPowersuits/DethCubePowerSuit";
const TRAINING = "/Lotus/Weapons/Sentients/OperatorAmplifiers/SentTrainingAmplifier";

// No export lists these items, so we maintain their names and icon sources by hand.
export const UNLISTED_ITEMS = [
  {
    uniqueName: "/Lotus/Types/Sentinels/SentinelPrecepts/BoomStick",
    name: "Boom Stick",
    iconFrom: DETHCUBE,
  },
  {
    uniqueName: "/Lotus/Types/Sentinels/SentinelPrecepts/SwiftDeth",
    name: "Swift Deth",
    iconFrom: DETHCUBE,
  },
  {
    uniqueName: `${TRAINING}/OperatorTrainingAmpWeapon`,
    name: "Mote Amp",
    iconFrom: `${TRAINING}/SentAmpTrainingBarrel`,
  },
] as const;

export function borrowedIconUrl(
  uniqueName: string,
  items: Readonly<Record<string, { imageUrl: string | null }>>,
): string | null {
  const row = UNLISTED_ITEMS.find((item) => item.uniqueName === uniqueName);
  if (row) return items[row.iconFrom]?.imageUrl ?? null;

  // A store wrapper sells the underlying item itself, so its art is exact.
  if (uniqueName.includes("/StoreItems/")) {
    return items[uniqueName.replace("/StoreItems/", "/")]?.imageUrl || null;
  }
  return null;
}
