import { BaseError, ContractFunctionRevertedError } from "viem";

/** One plain sentence for every refusal the contract can give, and for the common wallet failures. */
const SENTENCES: Record<string, (a: readonly unknown[]) => string> = {
  BadName: () => "One of the names is not a valid .qie name. Names use letters, digits and hyphens and end in .qie.",
  LengthMismatch: () => "Each name needs exactly one amount.",
  EmptyRun: () => "Add at least one line before you sign.",
  RunTooLarge: () => "A run holds at most 50 lines. Split it in two.",
  ZeroAmount: () => "A line has an amount of zero.",
  NameNotResolvable: (a) => `QIE ID has no payout address for ${String(a[0])} right now, so it cannot be sealed.`,
  NotPayer: () => "Only the wallet that ran the payroll can do this.",
  NotSealedAddress: () => "Only the wallet that was confirmed for this name can countersign.",
  HoldNotOpen: () => "This hold is already settled.",
  CoolingNotOver: (a) => `The cooling period is not over. You can reconfirm from ${new Date(Number(a[0]) * 1000).toLocaleString()}.`,
  NameMovedAgain: () => "The name has changed again since this was held. Nothing was paid. Check the new address and try again.",
  StillUnresolved: () => "QIE ID still has no payout address for this name, so there is nothing to confirm.",
  TransferShort: () => "The token sent less than the amount requested, so Muster refused it.",
  CoolingOutOfRange: () => "Cooling must be between 5 minutes and 7 days.",
  FeeAboveCap: () => "The fee is above the 0.5% cap.",
  NoTreasury: () => "No treasury is set.",
  BadPrice: () => "The price feed returned no usable price, so a QIE funded run is refused. Fund the run in QUSDC instead.",
  StalePrice: (a) => `The price feed is ${Math.round(Number(a[0]) / 3600)} hours old, so a QIE funded run is refused. Fund the run in QUSDC instead.`,
  PriceAboveBound: () => "The swap costs more than the oracle allows, so the run is refused. Fund it in QUSDC or try again later.",
  QieInTooHigh: () => "The swap costs more QIE than your limit.",
  ValueTooLow: () => "You sent less QIE than the swap needs.",
  StandingExists: () => "A schedule with this id already exists.",
  StandingUnknown: () => "No schedule with this id.",
  StandingInactive: () => "This schedule has finished or was stopped.",
  EveryTooShort: () => "A schedule must repeat at most every 10 minutes.",
  NotDue: (a) => `This run is not due until ${new Date(Number(a[0]) * 1000).toLocaleString()}.`,
  EnforcedPause: () => "Muster is paused for new runs. Countersign, reconfirm and cancel still work.",
  ERC20InsufficientBalance: () => "Your wallet does not hold enough QUSDC for this run.",
  ERC20InsufficientAllowance: () => "Approve QUSDC for Muster first.",
};

export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    const rev = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = rev?.data?.errorName;
    if (name && SENTENCES[name]) return SENTENCES[name](rev?.data?.args ?? []);
    if (name) return `The contract refused this (${name}).`;
    const msg = e.shortMessage || e.message;
    if (/user rejected|denied|rejected the request/i.test(msg)) return "You closed the request in your wallet. Nothing was sent.";
    if (/insufficient funds/i.test(msg)) return "Your wallet does not hold enough QIE for gas.";
    if (/does not match the target chain|chain mismatch|wrong network|switch/i.test(msg) || /does not match the target chain/i.test(e.message)) return "Your wallet is on the wrong network. Switch to QIE Mainnet.";
    return msg.split("\n")[0];
  }
  return e instanceof Error ? e.message.split("\n")[0] : "Something went wrong.";
}

export const REASONS: Record<number, { code: string; sentence: string }> = {
  1: { code: "RECORD_CHANGED", sentence: "The payout address for this name changed after you confirmed it." },
  2: { code: "OWNER_CHANGED", sentence: "A different wallet owns this name than when you confirmed it." },
  3: { code: "UNRESOLVED", sentence: "QIE ID gives no usable payout address for this name right now. It may be empty, malformed or expired." },
  4: { code: "NOT_SEALED", sentence: "You have not confirmed this name yet." },
};
