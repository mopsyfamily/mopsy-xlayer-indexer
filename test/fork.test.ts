// On a local Anvil fork of X Layer: a real Direct launch with a locked creator buy, the lock's release, and a real
// reorg (Anvil snapshot and revert) that removes the release. Sends transactions to the fork only.
//   anvil --fork-url https://rpc.xlayer.tech --chain-id 196 --block-time 1
//   ANVIL_RPC_URL=http://127.0.0.1:8545 MOPSY_DEPLOYMENT=deployment.json npm run test:fork
// MOPSY must be deployed on the fork (mopsy-xlayer: ops/rehearse-mainnet.sh or DeployLocal).
import assert from "node:assert/strict";
import { test } from "node:test";
import { createPublicClient, createTestClient, encodeFunctionData, http, parseAbi, parseEther, publicActions, walletActions, zeroAddress, type Hex } from "viem";
import { handle } from "../src/api.ts";
import { openDb } from "../src/db.ts";
import { Indexer, viemSource } from "../src/indexer.ts";
import { deployment, skipFork as noDeployment } from "./deployment.ts";

const url = process.env.ANVIL_RPC_URL;
const creator = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"; // Anvil's first default account (public test key)
const WOKB = "0xe538905cf8410324e03A5A23C1c177a474D59b2b";
const abi = parseAbi([
  "function launch((string name, string symbol, uint256 totalSupply, address quote, int24 startTick, uint16 buyFeeBps, uint16 sellFeeBps, uint16 rewardBps, address feeRecipient, address shareRecipient, uint16 shareBps, uint8 shareKind, uint64 shareSocialId, uint16 lockBps, uint32 lockDuration, uint256 minTokensOut) p) payable returns (address token, uint256 id)",
  "function release(uint256 id) returns (uint256)",
]);

test("locks, releases and a real reorg on a fork", { skip: noDeployment || (!url && "ANVIL_RPC_URL not set"), timeout: 300_000 }, async () => {
  // A fork fetches mainnet state on first touch: allow slow first calls.
  const client = createTestClient({ mode: "anvil", transport: http(url, { timeout: 120_000 }), account: creator }).extend(publicActions).extend(walletActions);
  // On X Layer mainnet Anvil's public test accounts carry EIP-7702 delegations: clear them on the fork.
  await client.setCode({ address: creator, bytecode: "0x" });
  await client.setBalance({ address: creator, value: parseEther("10") });
  const send = async (to: `0x${string}`, data: Hex, value = 0n) => {
    const receipt = await client.waitForTransactionReceipt({ hash: await client.sendTransaction({ to, data, value, chain: null }) });
    assert.equal(receipt.status, "success");
    return receipt;
  };

  const start = (await client.getBlockNumber()) + 1n;
  const db = openDb(":memory:");
  const indexer = new Indexer(db, viemSource(createPublicClient({ transport: http(url, { timeout: 120_000 }) }), deployment), { startBlock: start, confirmations: 0n });

  // The whole creator buy locked for 30 days.
  const params = {
    name: "Indexer fork test", symbol: "IDXF", totalSupply: 10n ** 27n, quote: WOKB, startTick: -168_200,
    buyFeeBps: 100, sellFeeBps: 100, rewardBps: 0, feeRecipient: creator, shareRecipient: zeroAddress,
    shareBps: 0, shareKind: 0, shareSocialId: 0n, lockBps: 10_000, lockDuration: 30 * 86_400, minTokensOut: 0n,
  } as const;
  await send(deployment.factory, encodeFunctionData({ abi, functionName: "launch", args: [params] }), parseEther("0.05"));
  await indexer.sync();

  const get = (u: string) => handle(db, "GET", u).body as Record<string, unknown>[];
  const [launch] = get("/launches?limit=1");
  assert.equal(launch.mode, "direct");
  const [lock] = get(`/locks?beneficiary=${creator}`);
  assert.equal(lock.token, launch.token);
  assert.equal(lock.cliff, lock.end_time);
  const buy = handle(db, "GET", `/launches/${launch.token}`).body as { initialBuy: { locked: string; schedule_id: string } };
  assert.equal(buy.initialBuy.locked, lock.total);
  assert.equal(BigInt(buy.initialBuy.schedule_id), BigInt(lock.schedule_id as number));
  assert.equal(get(`/launches/${launch.token}/trades`).length, 1, "the creator buy is a pool trade");

  await client.increaseTime({ seconds: 30 * 86_400 });
  await client.mine({ blocks: 1 });
  const snapshot = await client.snapshot();
  await send(deployment.vestingVault, encodeFunctionData({ abi, functionName: "release", args: [BigInt(lock.schedule_id as number)] }));
  await client.mine({ blocks: 3 });
  await indexer.sync();
  assert.equal(get(`/releases?beneficiary=${creator}`).length, 1);
  assert.equal((get(`/locks?beneficiary=${creator}`)[0] as { release_count: number }).release_count, 1);

  // Reorg: drop the release block and everything after it, then build a longer chain without the release.
  await client.revert({ id: snapshot });
  await client.mine({ blocks: 6 });
  const head = await client.getBlockNumber();
  await indexer.sync();
  assert.equal(get(`/releases?beneficiary=${creator}`).length, 0, "the release was reorganised away");
  assert.equal(get("/launches").length, 1, "the launch, before the fork point, survives");
  assert.ok(indexer.checkpoint()! >= head, "synced to the new chain's head");
});
