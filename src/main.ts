// mopsy-indexer: sync MOPSY V2 events from X Layer into SQLite and serve them over HTTP.
//   node src/main.ts            sync, then keep following the chain and serve the API
//   node src/main.ts sync       sync once to the safe head and exit
// Environment, all optional: FACTORY and FACTORY_BLOCK: another MOPSY V2 factory and its deployment block, such as a fork's
// (default: X Layer mainnet's factory and TokenLocker). XLAYER_RPC_URL (default: the public RPC), MOPSY_DB (default ./mopsy.db), PORT (default 8787), HOST (default 127.0.0.1), CONFIRMATIONS (default
// 2), POLL_MS (default 4000). TOKEN_LOCKER and TOKEN_LOCKER_BLOCK: the standalone TokenLocker and its deployment block.
// LOG_RANGE: blocks per batch (default 10000 with XLAYER_RPC_URL, 100 on the public RPC, the most it answers).
// V3_FACTORY and V3_BLOCK: the MOPSY V3 factory and its deployment block.
import { createPublicClient, getAddress, isAddress, type Address } from "viem";
import { serve } from "./api.ts";
import { openDb } from "./db.ts";
import { MAINNET, factoryGetters } from "./events.ts";
import { Indexer, viemSource } from "./indexer.ts";
import { rpcHttp } from "./transport.ts";

const env = process.env;
const client = createPublicClient({ transport: rpcHttp(env.XLAYER_RPC_URL ?? "https://rpc.xlayer.tech", { retryCount: 5 }) });
const chainId = await client.getChainId();
if (chainId !== 196) throw new Error(`expected X Layer (196), the RPC is on chain ${chainId}`);

const db = openDb(env.MOPSY_DB ?? "mopsy.db");
const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);
/** The address in `name` and the block in `blockName`: both or neither. */
const at = (name: string, blockName: string) => {
  const [address, block] = [env[name], env[blockName]];
  if (!address && !block) return undefined;
  if (!address || !isAddress(address) || !block || !/^\d+$/.test(block)) throw new Error(`${name} needs an address and ${blockName} its deployment block`);
  return { address: getAddress(address), startBlock: BigInt(block) };
};
const contracts = async (factory: Address) => {
  const read = (functionName: "bonding" | "vault") => client.readContract({ address: factory, abi: factoryGetters, functionName });
  return { factory, bondingCurve: await read("bonding"), vestingVault: await read("vault") };
};
const custom = at("FACTORY", "FACTORY_BLOCK");
const v2 = custom ?? MAINNET.factory;
// Another factory may live on a chain without mainnet's locker, so it only gets the one it names.
const tokenLocker = at("TOKEN_LOCKER", "TOKEN_LOCKER_BLOCK") ?? (custom ? undefined : MAINNET.tokenLocker);
const v3At = at("V3_FACTORY", "V3_BLOCK");
const v3 = v3At && { ...(await contracts(v3At.address)), startBlock: v3At.startBlock };
if (!v3) log("V3_FACTORY unset: indexing V2 only");
const indexer = new Indexer(db, viemSource(client, await contracts(v2.address)), { startBlock: v2.startBlock, batchSize: BigInt(env.LOG_RANGE ?? (env.XLAYER_RPC_URL ? 10_000 : 100)), confirmations: BigInt(env.CONFIRMATIONS ?? 2), log, tokenLocker, v3 });

if (process.argv[2] === "sync") {
  log(`synced to block ${await indexer.sync()}`);
} else {
  await indexer.sync();
  const port = Number(env.PORT ?? 8787);
  const host = env.HOST ?? "127.0.0.1";
  serve(db, port, host);
  log(`API on http://${host}:${port}`);
  const stop = new AbortController();
  process.on("SIGINT", () => stop.abort());
  process.on("SIGTERM", () => stop.abort());
  await indexer.follow(Number(env.POLL_MS ?? 4000), stop.signal);
  process.exit(0);
}
