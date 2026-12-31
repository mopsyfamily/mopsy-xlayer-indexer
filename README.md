<p align="center">
  <a href="https://mopsy.family"><img src="assets/banner.png" width="100%" alt="MOPSY Indexer: every launch, trade and lock on X Layer, in one SQLite file"></a>
</p>

<p align="center">
  <a href="https://mopsy.family"><b>mopsy.family</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/mopsyfamily/mopsy-xlayer-docs">Docs</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/mopsyfamily/mopsy-xlayer-sdk">SDK</a>
  &nbsp;·&nbsp;
  <a href="https://x.com/mopsyfamily">X</a>
  &nbsp;·&nbsp;
  <a href="https://t.me/mopsyfamily">Telegram</a>
</p>

<p align="center">
  <a href="https://github.com/mopsyfamily/mopsy-xlayer-indexer/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/mopsyfamily/mopsy-xlayer-indexer/ci.yml?branch=main&style=flat-square&label=CI&labelColor=111113&color=3b3f46"></a>
  <a href="https://www.oklink.com/xlayer/address/0xCb578a03efE1375479D75373a4fd9637dBaBb50B"><img alt="X Layer: mainnet 196" src="https://img.shields.io/badge/X%20Layer-mainnet%20196-3b3f46?style=flat-square&labelColor=111113"></a>
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-node%3Asqlite-3b3f46?style=flat-square&labelColor=111113">
</p>

A small indexer for the MOPSY V2 contracts on X Layer. It reads launches, trades, graduations, token locks and lock
releases from the chain into one SQLite file, and serves them over a read-only JSON API.

It is one process with one dependency, [viem](https://viem.sh). SQLite and the HTTP server are built into Node.
It indexes MOPSY V2 on X Layer mainnet out of the box: the factory
[`0xCb578a03efE1375479D75373a4fd9637dBaBb50B`](https://www.oklink.com/xlayer/address/0xCb578a03efE1375479D75373a4fd9637dBaBb50B) from block
79938944, and the TokenLocker [`0x0553779B1A993e20b81d8B1a3360d84D305Ce41F`](https://www.oklink.com/xlayer/address/0x0553779B1A993e20b81d8B1a3360d84D305Ce41F)
from block 79939088. Set `FACTORY` and `FACTORY_BLOCK` to index a local fork instead.

It needs no database server, no queue and no API key; the public X Layer RPC is enough.

## Run it

```sh
git clone https://github.com/mopsyfamily/mopsy-xlayer-indexer && cd mopsy-xlayer-indexer
npm ci
npm start               # sync, then follow the chain and serve http://127.0.0.1:8787
npm run sync            # or: sync once to the safe head and exit
```

Node 22.18 or newer runs the TypeScript sources directly; there is no build step. X Layer makes a block every
second and its public RPCs answer 100 blocks of logs at a time (a dedicated one usually 10,000), so a first sync takes a few requests for every 10,000
blocks (about nine batches per day of history).

| Variable | Default | |
|---|---|---|
| `FACTORY`, `FACTORY_BLOCK` | mainnet's | Another MOPSY V2 factory and its deployment block. The curve and vault are read from it |
| `XLAYER_RPC_URL` | `https://rpc.xlayer.tech` | The process exits if the RPC isn't chain 196 |
| `LOG_RANGE` | 10000 with `XLAYER_RPC_URL`, else 100 | Blocks per batch. The public RPC answers at most 100, so use a dedicated one for a long first sync |
| `MOPSY_DB` | `mopsy.db` | SQLite file |
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Set `HOST=0.0.0.0` to listen beyond this machine |
| `CONFIRMATIONS` | `2` | Blocks behind the head to index up to |
| `POLL_MS` | `4000` | How often to look for new blocks |
| `TOKEN_LOCKER`, `TOKEN_LOCKER_BLOCK` | mainnet's; unset when `FACTORY` is set | The standalone TokenLocker and its deployment block |
| `V3_FACTORY`, `V3_BLOCK` | unset | The MOPSY V3 factory and its deployment block. Leave unset to index V2 only |

## What it indexes

| Table | From | |
|---|---|---|
| `launches` | Factory `Launched` | Token, creator, quote, pool id, mode (`direct` or `bonding`), supply, opening tick, version (2 or 3) |
| `curves` | BondingCurve `Opened` | Start market cap and curve parameters of bonding launches |
| `initial_buys` | Factory `InitialBuy` | The creator's buy at launch, and the lock it went into |
| `trades` | BondingCurve `Trade`, PoolManager `Swap` | Every buy and sell, on the curve (`venue = curve`) or in a MOPSY pool (`venue = pool`) |
| `graduations` | BondingCurve `Graduated`, Factory `BondingGraduated` | Curve to pool moves, with the new LP position |
| `graduation_pending` | BondingCurve `GraduationPending` | Graduations that failed and wait for `graduate(token)` |
| `locks` | VestingVault `ScheduleCreated` | Token locks: token, beneficiary, amount, unlock time |
| `releases` | VestingVault `Released` | Each release of unlocked tokens |
| `locker_locks` | TokenLocker `LockCreated` | Standalone locks and vestings: lock contract, token, beneficiary, creator, amount, start, cliff, end |
| `locker_events` | Each lock's `Claimed`, `Forwarded` | Claims of unlocked tokens, and other tokens (holder rewards) forwarded to the beneficiary |

Pool swaps are matched to launches by pool id, so swaps in other Uniswap v4 pools are never stored. Amounts are
decimal strings in wei, because they exceed what a float holds exactly. `price` is a float in WOKB per token, for
display and sorting only (MOPSY per token for V3 launches).

For pool trades, `account` is the address that called the PoolManager, usually Universal Router. For the signer,
look up the transaction by `tx`. Curve trades record the trader.

## API

`GET` only. Every response is JSON. Lists take `limit` (1–500, default 50) and `offset`.

| Route | Returns |
|---|---|
| `/health` | Chain id, the last indexed block, and the token locker and V3 factory indexed (or `null`) |
| `/launches?mode=direct\|bonding` | Launches, newest first, with curve parameters, trade count and graduation |
| `/launches/{token}` | One launch, with its creator buy, graduation and any failed graduation attempts |
| `/launches/{token}/trades` | Its trades, newest first |
| `/trades` | All trades, newest first |
| `/graduations` | Graduations, newest first |
| `/locks?beneficiary=&token=` | Locks, with the amount released so far and the number of releases |
| `/releases?beneficiary=` | Releases, newest first |
| `/token-locks?beneficiary=&token=&creator=` | Standalone locks, with the amount claimed so far |
| `/token-locks/{lock}/events` | One lock's claims and forwards, newest first |

```sh
curl "http://127.0.0.1:8787/launches/0x..."
curl "http://127.0.0.1:8787/locks?beneficiary=0x..."
```

### Token locks

The standalone TokenLocker lets anyone lock or vest any ERC-20, before or after a launch. Mainnet's is indexed by default. With a factory of your own, the `token-locks` routes stay empty until
`TOKEN_LOCKER` and `TOKEN_LOCKER_BLOCK` are set. Set them on an empty database, or one not yet indexed past the deployment block; otherwise the indexer
refuses to start, since earlier locks would be missing. Each lock is its own contract (an EIP-1167 clone), found
from the locker's `LockCreated`; claims and forwards are read from those lock contracts only.

### MOPSY V3 (not deployed yet)

V3 launches are quoted in MOPSY instead of WOKB. Until `V3_FACTORY` and `V3_BLOCK` are set the indexer reads V2 only
and says so at start. Once set, it reads the bonding curve and vesting vault from the factory and indexes the same
events from them. Every launch, creator buy, lock and release has a `version` (2 or 3), and launches keep their
`quote`, so V2 and V3 rows are told apart; V3 launch and schedule ids start over from 0, so they are keyed by version
and id. The same start rule as the token locker applies. A database from before V3 is upgraded in place on start,
every existing row as version 2.

The indexer serves what happened on chain. Whether a lock can be released now, current curve reserves and live
quotes are contract reads: use [mopsy-xlayer-sdk](https://github.com/mopsyfamily/mopsy-xlayer-sdk) for those.

## Checkpoints and reorgs

The indexer works in batches of up to 10,000 blocks. Each batch's events and the new checkpoint are written in one
SQLite transaction, so a crash leaves the database at the last complete batch. Restarting continues from there.

It stores the hash of every block it indexed an event from, and of each batch's last block. The most recent 2,000
are kept. Before each batch, it compares the checkpoint's hash with the node's. If they differ, it walks back to
the newest block both still agree on, deletes every row above it, and indexes the new branch from there. A reorg
deeper than every stored hash restarts from the deployment block.

## Tests

```sh
npm test            # offline: a scripted chain drives batching, swap matching, reorgs and every route
npm run test:live   # read-only: indexes X Layer mainnet and checks the contracts agree
npm run test:fork   # on a local Anvil fork: a launch with a lock, its release, and a real reorg (needs ANVIL_RPC_URL and MOPSY_DEPLOYMENT)
```

The live test compares the index with the contracts at the last indexed block. The launch count and ids must match the
factory. Each curve's reserves must equal what its indexed trades add up to. Each Direct creator buy must equal its
pool swap. The fork test launches a token with its creator buy locked for 30 days and indexes it. It then moves time
forward, releases the lock and indexes the release. Last, it reverts the fork to before the release and mines a
longer chain, and checks that the release is gone and the launch is kept. The fork test needs
`MOPSY_DEPLOYMENT`, a JSON file with `factory`, `bondingCurve`, `vestingVault` and `startBlock`; the live test reads it too
when it is set. `INDEX_UNTIL` stops the live test at a block, which keeps it short on the public RPC. CI runs the offline tests.

## MOPSY repositories

| Repository | |
|---|---|
| [mopsy-xlayer](https://github.com/mopsyfamily/mopsy-xlayer) | Contracts, the mopsy.family app, keeper |
| [mopsy-xlayer-sdk](https://github.com/mopsyfamily/mopsy-xlayer-sdk) | TypeScript SDK |
| **mopsy-xlayer-indexer** | This event indexer |
| [mopsy-xlayer-integrations](https://github.com/mopsyfamily/mopsy-xlayer-integrations) | ABIs, addresses, events and guides for integrators |
| [mopsy-xlayer-docs](https://github.com/mopsyfamily/mopsy-xlayer-docs) | Documentation for creators, traders and developers |

## License

No license has been chosen yet, so all rights are reserved for now. viem is MIT-licensed.
