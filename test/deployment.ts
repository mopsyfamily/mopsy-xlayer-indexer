// The live and fork tests need a deployment. MOPSY is not on X Layer mainnet yet: MOPSY_DEPLOYMENT names a JSON file with
// factory, bondingCurve, vestingVault and startBlock (mopsy-sdk's tests read the same file).
import { readFileSync } from "node:fs";
import type { Contracts } from "../src/events.ts";

const path = process.env.MOPSY_DEPLOYMENT;
export const deployment = path ? (JSON.parse(readFileSync(path, "utf8")) as Contracts & { startBlock: number }) : undefined;
export const skip = !deployment && "MOPSY_DEPLOYMENT not set: MOPSY is not deployed on X Layer yet";
