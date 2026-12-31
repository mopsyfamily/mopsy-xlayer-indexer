// The live test indexes X Layer mainnet. MOPSY_DEPLOYMENT names another deployment instead: a JSON file with factory,
// bondingCurve, vestingVault and startBlock (mopsy-sdk's tests read the same file).
import { readFileSync } from "node:fs";
import { MAINNET, type Contracts } from "../src/events.ts";

const path = process.env.MOPSY_DEPLOYMENT;
export const deployment: Contracts & { startBlock: number } = path
  ? JSON.parse(readFileSync(path, "utf8"))
  : { factory: MAINNET.factory.address, bondingCurve: "0x761e4AE29C894BEfa367026C733e9e91B3EEcdcB", vestingVault: "0x47Be29D80b28D451cb6ACe3828DF4dB94e9245F6", startBlock: Number(MAINNET.factory.startBlock) };
/** The fork test sends transactions, so it needs a deployment of its own. */
export const skipFork = !path && "MOPSY_DEPLOYMENT not set";
