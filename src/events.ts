import { parseAbi, type Address } from "viem";

/** X Layer, and the Uniswap v4 PoolManager MOPSY pools live in. */
export const CHAIN_ID = 196;
export const POOL_MANAGER: Address = "0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32";

/** The contracts of one factory (V2 or V3). */
export type Contracts = { factory: Address; bondingCurve: Address; vestingVault: Address };

/** MOPSY V2 and the TokenLocker on X Layer mainnet, with their deployment blocks (mopsy-xlayer, deployments/196*.json). */
export const MAINNET = {
  factory: { address: "0xCb578a03efE1375479D75373a4fd9637dBaBb50B", startBlock: 79938944n },
  tokenLocker: { address: "0x0553779B1A993e20b81d8B1a3360d84D305Ce41F", startBlock: 79939088n },
} as const satisfies Record<string, { address: Address; startBlock: bigint }>;

/** The events indexed, exactly as the deployed contracts declare them. */
export const coreEvents = parseAbi([
  "event Launched(uint256 indexed id, address indexed token, address indexed creator, address quote, bytes32 poolId, uint256 positionId, uint256 totalSupply, uint256 liquidityTokens, int24 startTick, bool pureFair)",
  "event InitialBuy(uint256 indexed launchId, address indexed creator, uint256 quoteIn, uint256 tokensOut, uint256 locked, uint256 scheduleId, uint64 lockUntil)",
  "event BondingGraduated(uint256 indexed id, uint256 positionId, uint128 liquidity, uint256 tokens, uint256 quote)",
  "event Opened(address indexed token, uint256 indexed launchId, uint256 supply, uint256 startMcap, (uint256 q0, uint256 t0, uint256 tGrad) curve)",
  "event Trade(address indexed token, address indexed trader, bool isBuy, uint256 quote, uint256 tokens, uint256 fee, uint256 q, uint256 t)",
  "event GraduationPending(address indexed token, bytes reason)",
  "event Graduated(address indexed token, uint256 indexed launchId, uint256 tokens, uint256 quote)",
  "event ScheduleCreated(uint256 indexed id, address indexed token, address indexed beneficiary, uint256 total, uint64 cliff, uint64 end)",
  "event Released(uint256 indexed id, address indexed beneficiary, uint256 amount)",
]);

/** TokenLocker events, indexed only when a locker is configured (TOKEN_LOCKER). LockCreated comes from the locker;
 *  Claimed and Forwarded from each lock's own contract. */
export const lockerEvents = parseAbi([
  "event LockCreated(uint256 indexed id, address indexed token, address indexed beneficiary, address lock, address creator, uint256 amount, uint40 start, uint40 cliff, uint40 end)",
]);
export const lockEvents = parseAbi([
  "event Claimed(address indexed beneficiary, uint256 amount)",
  "event Forwarded(address indexed asset, address indexed beneficiary, uint256 amount)",
]);

/** Both factories name their curve and vault. V3 (launches quoted in MOPSY) emits the same events as V2 (coreEvents),
 *  and its pools live in the same PoolManager, so their swaps are matched by pool id like V2's. */
export const factoryGetters = parseAbi(["function bonding() view returns (address)", "function vault() view returns (address)"]);

export const swapEvent = parseAbi([
  "event Swap(bytes32 indexed id, address indexed sender, int128 amount0, int128 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick, uint24 fee)",
]);
