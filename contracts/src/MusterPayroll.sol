// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Address} from "@openzeppelin/contracts/utils/Address.sol";

import {IQieIdRegistry, IQieIdMetadata, IQieIdReverse} from "./interfaces/IQieId.sol";
import {IAggregatorV3, IQieDexRouter} from "./interfaces/IQieMarket.sol";
import {QieIdLens} from "./lib/QieIdLens.sol";
import {QieName} from "./lib/QieName.sol";

/// @title MusterPayroll
/// @notice Stablecoin payroll paid to `.qie` names. Before any pay leaves, the contract reads QIE ID itself and
///         compares the name with what the payer confirmed (the seal). A name whose owner or payout address has
///         changed is held, not paid, until the payee countersigns or the payer reconfirms.
/// @dev Nothing off chain decides anything. Payer and payee wallets sign everything. The seal is read by this
///      contract from QIE ID, never supplied by the caller. The owner can pause new runs, set a fee within a hard
///      cap and a treasury. The owner can never move held funds or change a seal.
contract MusterPayroll is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ------------------------------------------------------------- constants

    /// hold reasons
    uint8 public constant RECORD_CHANGED = 1;
    uint8 public constant OWNER_CHANGED = 2;
    uint8 public constant UNRESOLVED = 3; // empty, zero, malformed, reverted or expired
    uint8 public constant NOT_SEALED = 4;
    /// returned by `preview` for a line that is not a valid name
    uint8 public constant INVALID_NAME = 255;

    /// hold status
    uint8 public constant OPEN = 0;
    uint8 public constant RELEASED = 1; // payee countersigned
    uint8 public constant RECONFIRMED = 2; // payer reconfirmed
    uint8 public constant CANCELLED = 3; // payer cancelled, refunded

    uint256 public constant MAX_LINES = 50;
    uint16 public constant FEE_CAP_BPS = 50; // 0.5%
    uint16 public constant BPS = 10_000;

    uint64 public constant MIN_COOLING = 5 minutes; // demo books use 10 minutes
    uint64 public constant DEFAULT_COOLING = 24 hours;
    uint64 public constant MAX_COOLING = 7 days;

    uint64 public constant MIN_EVERY = 10 minutes;
    uint64 public constant MAX_WINDOW = 6 hours;

    // ------------------------------------------------------------- immutables

    IERC20 public immutable qusdc;
    IQieIdRegistry public immutable regPaid; // QIE ID registry A, paid names
    IQieIdRegistry public immutable regFree; // QIE ID registry B, free names
    IQieIdMetadata public immutable storePaid; // QIE ID record store of registry A
    IQieIdMetadata public immutable storeFree; // QIE ID record store of registry B
    IQieIdReverse public immutable reverseResolver; // QIE ID default resolver, a claim only
    IQieDexRouter public immutable router; // QIEDEX
    address public immutable wqie;
    IAggregatorV3 public immutable oracle; // QIE/USD feed, bounds the QIE funded swap only
    uint32 public immutable maxOracleAge; // seconds
    uint16 public immutable oracleSlackBps; // swap may exceed the oracle value by this much

    struct Deps {
        address qusdc;
        address regPaid;
        address regFree;
        address storePaid;
        address storeFree;
        address reverseResolver;
        address router;
        address wqie;
        address oracle;
        uint32 maxOracleAge;
        uint16 oracleSlackBps;
    }

    // ---------------------------------------------------------------- storage

    struct Seal {
        address owner; // registry owner when sealed
        uint8 source; // which record answered when sealed
        uint64 sealedAt;
        address payTo; // payout address when sealed
        bytes32 recordsHash; // other chain records when sealed
    }

    struct Hold {
        address payer;
        uint40 heldAt;
        uint40 readyAt; // reconfirm allowed from here
        uint8 reason;
        uint8 status;
        uint128 amount;
        address sealedPayTo;
        address observedPayTo;
        address observedOwner;
        bytes32 nameKey;
        bytes32 runRef;
    }

    struct Standing {
        address payer;
        uint64 nextAt;
        uint64 every;
        uint16 runsLeft;
        uint16 runIndex;
        bool active;
        string[] names;
        uint128[] amounts;
    }

    mapping(address payer => mapping(bytes32 nameKey => Seal)) private _seals;
    mapping(address payer => uint64) private _cooling;
    mapping(uint256 holdId => Hold) private _holds;
    mapping(bytes32 id => Standing) private _standings;

    uint256 public nextHoldId = 1;
    /// @notice Sum of amounts in OPEN holds. Invariant: qusdc.balanceOf(this) == totalHeld + feesAccrued.
    uint256 public totalHeld;
    uint256 public feesAccrued;
    uint16 public feeBps;
    address public treasury;

    // ----------------------------------------------------------------- events

    event Sealed(
        address indexed payer,
        bytes32 indexed nameKey,
        string name,
        address owner,
        address payTo,
        uint8 source,
        bytes32 recordsHash
    );
    event Paid(
        address indexed payer,
        bytes32 indexed runRef,
        bytes32 indexed nameKey,
        string name,
        address to,
        uint256 amount,
        uint256 fee
    );
    event Held(
        address indexed payer,
        uint256 indexed holdId,
        bytes32 indexed nameKey,
        string name,
        uint8 reason,
        address sealedPayTo,
        address observedPayTo,
        address observedOwner,
        uint128 amount,
        bytes32 runRef
    );
    event RunExecuted(
        address indexed payer,
        bytes32 indexed runRef,
        uint16 paidCount,
        uint16 heldCount,
        uint256 paidTotal,
        uint256 heldTotal
    );
    event Countersigned(address indexed payer, uint256 indexed holdId, address to, uint256 amount);
    event Reconfirmed(address indexed payer, uint256 indexed holdId, address to, uint256 amount);
    event Cancelled(address indexed payer, uint256 indexed holdId, uint256 amount);
    event CoolingSet(address indexed payer, uint64 secondsOfCooling);
    event StandingSet(
        bytes32 indexed id,
        address indexed payer,
        uint64 firstAt,
        uint64 every,
        uint16 runs,
        uint256 lines,
        uint256 total
    );
    event StandingRun(bytes32 indexed id, address indexed payer, uint256 index, bytes32 runRef);
    event StandingSkipped(bytes32 indexed id, uint256 index);
    event StandingStopped(bytes32 indexed id);
    event FeeSet(uint16 bps, address treasury);
    event FeesWithdrawn(address indexed treasury, uint256 amount);

    // ----------------------------------------------------------------- errors

    error BadName(uint256 index);
    error LengthMismatch();
    error EmptyRun();
    error RunTooLarge();
    error ZeroAmount(uint256 index);
    error NameNotResolvable(string name);
    error NotPayer();
    error NotSealedAddress();
    error HoldNotOpen();
    error CoolingNotOver(uint256 readyAt);
    error NameMovedAgain();
    error StillUnresolved();
    error TransferShort();
    error CoolingOutOfRange();
    error FeeAboveCap();
    error NoTreasury();
    error BadPrice();
    error StalePrice(uint256 age);
    error PriceAboveBound(uint256 quoted, uint256 bound);
    error QieInTooHigh(uint256 quoted, uint256 maxQieIn);
    error ValueTooLow(uint256 quoted, uint256 sent);
    error StandingExists();
    error StandingUnknown();
    error StandingInactive();
    error EveryTooShort();
    error NotDue(uint256 nextAt);
    error ZeroAddress();
    error UnexpectedQie();

    // ------------------------------------------------------------ constructor

    constructor(Deps memory d, address initialOwner) Ownable(initialOwner) {
        if (
            d.qusdc == address(0) || d.regPaid == address(0) || d.regFree == address(0) || d.storePaid == address(0)
                || d.storeFree == address(0) || d.reverseResolver == address(0) || d.router == address(0)
                || d.wqie == address(0) || d.oracle == address(0)
        ) revert ZeroAddress();
        qusdc = IERC20(d.qusdc);
        regPaid = IQieIdRegistry(d.regPaid);
        regFree = IQieIdRegistry(d.regFree);
        storePaid = IQieIdMetadata(d.storePaid);
        storeFree = IQieIdMetadata(d.storeFree);
        reverseResolver = IQieIdReverse(d.reverseResolver);
        router = IQieDexRouter(d.router);
        wqie = d.wqie;
        oracle = IAggregatorV3(d.oracle);
        maxOracleAge = d.maxOracleAge;
        oracleSlackBps = d.oracleSlackBps;
    }

    /// @dev The router refunds unused QIE here only if the quote moved inside the same transaction.
    receive() external payable {
        if (msg.sender != address(router)) revert UnexpectedQie();
    }

    // ------------------------------------------------------------------ seals

    /// @notice Confirm a name: read QIE ID now and store what it says for the caller.
    /// @dev The values come from QIE ID inside this call. A caller cannot supply or fake them.
    function seal(string calldata name) external whenNotPaused {
        _seal(msg.sender, name);
    }

    /// @notice Seal many names in one transaction.
    function sealBatch(string[] calldata names) external whenNotPaused {
        if (names.length == 0) revert EmptyRun();
        if (names.length > MAX_LINES) revert RunTooLarge();
        for (uint256 i = 0; i < names.length; ++i) {
            _seal(msg.sender, names[i]);
        }
    }

    function _seal(address payer, string memory name) private {
        (bool ok, string memory norm) = QieName.normalize(name);
        if (!ok) revert BadName(0);
        QieIdLens.NameState memory s = QieIdLens.read(_stores(), norm);
        if (!s.found || s.payTo == address(0)) revert NameNotResolvable(norm);
        bytes32 key = QieName.key(norm);
        bytes32 rh = QieIdLens.recordsHash(_stores(), norm, s.registry);
        _seals[payer][key] = Seal({
            owner: s.owner, source: s.source, sealedAt: uint64(block.timestamp), payTo: s.payTo, recordsHash: rh
        });
        emit Sealed(payer, key, norm, s.owner, s.payTo, s.source, rh);
    }

    // ------------------------------------------------------------------- runs

    /// @notice Pay every line by name, funded in QUSDC the caller approved to this contract.
    /// @param names `.qie` names
    /// @param amounts QUSDC base units (6 decimals), one per name
    /// @param runRef a label for this run, shown in events and receipts
    function pay(string[] calldata names, uint128[] calldata amounts, bytes32 runRef)
        external
        nonReentrant
        whenNotPaused
    {
        uint256 total = _checkRun(names.length, amounts);
        _pull(msg.sender, total);
        _execute(msg.sender, names, amounts, runRef);
    }

    /// @notice As `pay`, funded from QIE: swaps exactly the run total through QIEDEX, bounded by the oracle.
    /// @dev Refuses a stale or non positive oracle price, and any quote above oracle value plus the slack.
    ///      Payouts, holds, releases and refunds never read the oracle. Only this swap does.
    function payWithQie(
        string[] calldata names,
        uint128[] calldata amounts,
        bytes32 runRef,
        uint256 maxQieIn,
        uint256 deadline
    ) external payable nonReentrant whenNotPaused {
        uint256 total = _checkRun(names.length, amounts);

        (, int256 answer,, uint256 updatedAt,) = oracle.latestRoundData();
        if (answer <= 0) revert BadPrice();
        uint256 age = block.timestamp > updatedAt ? block.timestamp - updatedAt : 0;
        if (age > maxOracleAge) revert StalePrice(age);

        address[] memory path = new address[](2);
        path[0] = wqie;
        path[1] = address(qusdc);
        uint256 quoted = router.getAmountsIn(total, path)[0];
        uint256 bound = _qieBound(total, uint256(answer));
        if (quoted > bound) revert PriceAboveBound(quoted, bound);
        if (quoted > maxQieIn) revert QieInTooHigh(quoted, maxQieIn);
        if (msg.value < quoted) revert ValueTooLow(quoted, msg.value);

        uint256 before = qusdc.balanceOf(address(this));
        router.swapETHForExactTokens{value: quoted}(total, path, address(this), deadline);
        if (qusdc.balanceOf(address(this)) - before != total) revert TransferShort();

        uint256 change = msg.value - quoted;
        if (change > 0) Address.sendValue(payable(msg.sender), change);

        _execute(msg.sender, names, amounts, runRef);
    }

    /// @dev QIE (18 decimals) worth `total` QUSDC (6 decimals) at the oracle price (8 decimals), plus the slack.
    ///      Assumes 1 QUSDC = 1 USD, rounded up so the bound is never tighter than the oracle says.
    function _qieBound(uint256 total, uint256 price) private view returns (uint256) {
        uint256 fair = (total * 1e20 + price - 1) / price;
        return (fair * (BPS + oracleSlackBps) + BPS - 1) / BPS;
    }

    function _checkRun(uint256 n, uint128[] calldata amounts) private pure returns (uint256 total) {
        if (n != amounts.length) revert LengthMismatch();
        if (n == 0) revert EmptyRun();
        if (n > MAX_LINES) revert RunTooLarge();
        for (uint256 i = 0; i < n; ++i) {
            if (amounts[i] == 0) revert ZeroAmount(i);
            total += amounts[i];
        }
    }

    function _pull(address from, uint256 total) private {
        uint256 before = qusdc.balanceOf(address(this));
        qusdc.safeTransferFrom(from, address(this), total);
        if (qusdc.balanceOf(address(this)) - before != total) revert TransferShort();
    }

    /// @dev The decision loop. Funds for the whole run are already in this contract.
    function _execute(address payer, string[] memory names, uint128[] memory amounts, bytes32 runRef) private {
        QieIdLens.Stores memory st = _stores();
        uint16 paidCount;
        uint16 heldCount;
        uint256 paidTotal;
        uint256 heldTotal;
        for (uint256 i = 0; i < names.length; ++i) {
            (bool ok, string memory norm) = QieName.normalize(names[i]);
            if (!ok) revert BadName(i);
            bytes32 key = QieName.key(norm);
            QieIdLens.NameState memory s = QieIdLens.read(st, norm);
            Seal storage sl = _seals[payer][key];
            uint8 reason = _reason(sl, s);
            uint128 amt = amounts[i];
            if (reason == 0) {
                uint256 fee = (uint256(amt) * feeBps) / BPS;
                if (fee > 0) feesAccrued += fee;
                qusdc.safeTransfer(sl.payTo, amt - fee);
                emit Paid(payer, runRef, key, norm, sl.payTo, amt, fee);
                paidTotal += amt;
                ++paidCount;
            } else {
                _openHold(payer, key, norm, amt, sl.payTo, s, reason, runRef);
                heldTotal += amt;
                ++heldCount;
            }
        }
        totalHeld += heldTotal;
        emit RunExecuted(payer, runRef, paidCount, heldCount, paidTotal, heldTotal);
    }

    /// @dev The one rule that matters. Returns 0 to pay, or the reason to hold.
    function _reason(Seal storage sl, QieIdLens.NameState memory s) private view returns (uint8) {
        if (sl.sealedAt == 0) return NOT_SEALED;
        if (!s.found || s.payTo == address(0)) return UNRESOLVED;
        if (s.owner != sl.owner) return OWNER_CHANGED;
        if (s.payTo != sl.payTo) return RECORD_CHANGED;
        return 0;
    }

    function _openHold(
        address payer,
        bytes32 key,
        string memory name,
        uint128 amount,
        address sealedPayTo,
        QieIdLens.NameState memory s,
        uint8 reason,
        bytes32 runRef
    ) private {
        uint256 id = nextHoldId++;
        uint40 nowTs = uint40(block.timestamp);
        _holds[id] = Hold({
            payer: payer,
            heldAt: nowTs,
            readyAt: nowTs + uint40(cooling(payer)),
            reason: reason,
            status: OPEN,
            amount: amount,
            sealedPayTo: sealedPayTo,
            observedPayTo: s.payTo,
            observedOwner: s.owner,
            nameKey: key,
            runRef: runRef
        });
        emit Held(payer, id, key, name, reason, sealedPayTo, s.payTo, s.owner, amount, runRef);
    }

    // ------------------------------------------------------ resolving a hold

    /// @notice The payee's own act. The wallet that was sealed confirms that the name's new state is theirs.
    /// @dev Only the sealed payout address can call. The name must still show the state that was observed when the
    ///      pay was held. The payer's seal is updated to that state.
    function countersign(uint256 holdId, string calldata name) external nonReentrant {
        Hold storage h = _openHoldRef(holdId);
        if (h.sealedPayTo == address(0) || msg.sender != h.sealedPayTo) revert NotSealedAddress();
        (QieIdLens.NameState memory live, string memory norm) = _liveFor(h, name);
        if (!live.found || live.payTo == address(0) || live.payTo != h.observedPayTo || live.owner != h.observedOwner) {
            revert NameMovedAgain();
        }
        address payer = h.payer;
        uint256 amount = h.amount;
        h.status = RELEASED;
        totalHeld -= amount;
        _reseal(payer, h.nameKey, norm, live);
        qusdc.safeTransfer(live.payTo, amount);
        emit Countersigned(payer, holdId, live.payTo, amount);
    }

    /// @notice The payer's judgment, after the cooling period and ideally after a call to the payee.
    /// @param expectedPayTo the address the payer read in the app. The call fails if the name has moved again.
    function reconfirm(uint256 holdId, string calldata name, address expectedPayTo) external nonReentrant {
        Hold storage h = _openHoldRef(holdId);
        if (msg.sender != h.payer) revert NotPayer();
        if (block.timestamp < h.readyAt) revert CoolingNotOver(h.readyAt);
        (QieIdLens.NameState memory live, string memory norm) = _liveFor(h, name);
        if (!live.found || live.payTo == address(0)) revert StillUnresolved();
        if (live.payTo != expectedPayTo) revert NameMovedAgain();
        uint256 amount = h.amount;
        h.status = RECONFIRMED;
        totalHeld -= amount;
        _reseal(h.payer, h.nameKey, norm, live);
        qusdc.safeTransfer(live.payTo, amount);
        emit Reconfirmed(h.payer, holdId, live.payTo, amount);
    }

    /// @notice Refund a held pay to the payer. Allowed at any time, also while paused.
    function cancel(uint256 holdId) external nonReentrant {
        Hold storage h = _openHoldRef(holdId);
        if (msg.sender != h.payer) revert NotPayer();
        uint256 amount = h.amount;
        h.status = CANCELLED;
        totalHeld -= amount;
        qusdc.safeTransfer(h.payer, amount);
        emit Cancelled(h.payer, holdId, amount);
    }

    /// @dev A hold that was never written has payer zero and status 0, so existence is checked explicitly.
    function _openHoldRef(uint256 holdId) private view returns (Hold storage h) {
        h = _holds[holdId];
        if (h.payer == address(0) || h.status != OPEN) revert HoldNotOpen();
    }

    function _liveFor(Hold storage h, string calldata name)
        private
        view
        returns (QieIdLens.NameState memory live, string memory norm)
    {
        bool ok;
        (ok, norm) = QieName.normalize(name);
        if (!ok || QieName.key(norm) != h.nameKey) revert BadName(0);
        live = QieIdLens.read(_stores(), norm);
    }

    function _reseal(address payer, bytes32 key, string memory norm, QieIdLens.NameState memory live) private {
        bytes32 rh = QieIdLens.recordsHash(_stores(), norm, live.registry);
        _seals[payer][key] = Seal({
            owner: live.owner,
            source: live.source,
            sealedAt: uint64(block.timestamp),
            payTo: live.payTo,
            recordsHash: rh
        });
        emit Sealed(payer, key, norm, live.owner, live.payTo, live.source, rh);
    }

    // --------------------------------------------------------------- cooling

    /// @notice Choose how long a hold waits before the payer may reconfirm it. Default 24 hours.
    function setCooling(uint64 secondsOfCooling) external {
        if (secondsOfCooling < MIN_COOLING || secondsOfCooling > MAX_COOLING) revert CoolingOutOfRange();
        _cooling[msg.sender] = secondsOfCooling;
        emit CoolingSet(msg.sender, secondsOfCooling);
    }

    function cooling(address payer) public view returns (uint64) {
        uint64 c = _cooling[payer];
        return c == 0 ? DEFAULT_COOLING : c;
    }

    // -------------------------------------------------------------- standing

    /// @notice Sign a schedule once. After that anyone may trigger a run inside its due window.
    /// @dev Pulls by allowance at run time. Names and amounts are fixed. The keeper can do nothing else.
    function setStanding(
        bytes32 id,
        string[] calldata names,
        uint128[] calldata amounts,
        uint64 firstAt,
        uint64 every,
        uint16 runs
    ) external whenNotPaused {
        Standing storage st = _standings[id];
        if (st.payer != address(0)) revert StandingExists();
        if (every < MIN_EVERY) revert EveryTooShort();
        uint256 total = _checkRun(names.length, amounts);
        // validate and store normalised names
        for (uint256 i = 0; i < names.length; ++i) {
            (bool ok, string memory norm) = QieName.normalize(names[i]);
            if (!ok) revert BadName(i);
            st.names.push(norm);
            st.amounts.push(amounts[i]);
        }
        st.payer = msg.sender;
        st.nextAt = firstAt;
        st.every = every;
        st.runsLeft = runs;
        st.active = runs > 0;
        emit StandingSet(id, msg.sender, firstAt, every, runs, names.length, total);
    }

    /// @notice Trigger a due run of a signed schedule. Callable by anyone.
    /// @dev A run is only possible inside its window: from `nextAt` until the earlier of `nextAt + every` and
    ///      `nextAt + 6 hours`. A missed slot is skipped, never paid late, never paid twice.
    function runStanding(bytes32 id) external nonReentrant whenNotPaused {
        Standing storage st = _standings[id];
        if (st.payer == address(0)) revert StandingUnknown();
        if (!st.active) revert StandingInactive();
        if (block.timestamp < st.nextAt) revert NotDue(st.nextAt);
        uint64 window = st.every < MAX_WINDOW ? st.every : MAX_WINDOW;
        uint64 slot = st.nextAt;
        uint16 index = st.runIndex;
        address payer = st.payer;

        // advance the schedule first, so a slot can never run twice
        st.runIndex = index + 1;
        st.nextAt = slot + st.every;
        st.runsLeft -= 1;
        if (st.runsLeft == 0) st.active = false;

        if (block.timestamp >= slot + window) {
            emit StandingSkipped(id, index);
            return;
        }
        bytes32 runRef = keccak256(abi.encode(id, index));
        string[] memory names = st.names;
        uint128[] memory amounts = st.amounts;
        uint256 total;
        for (uint256 i = 0; i < amounts.length; ++i) {
            total += amounts[i];
        }
        _pull(payer, total);
        _execute(payer, names, amounts, runRef);
        emit StandingRun(id, payer, index, runRef);
    }

    /// @notice Stop a schedule. Payer only.
    function stopStanding(bytes32 id) external {
        Standing storage st = _standings[id];
        if (st.payer == address(0)) revert StandingUnknown();
        if (msg.sender != st.payer) revert NotPayer();
        st.active = false;
        emit StandingStopped(id);
    }

    function standingOf(bytes32 id)
        external
        view
        returns (
            address payer,
            uint64 nextAt,
            uint64 every,
            uint16 runsLeft,
            uint16 runIndex,
            bool active,
            string[] memory names,
            uint128[] memory amounts
        )
    {
        Standing storage st = _standings[id];
        return (st.payer, st.nextAt, st.every, st.runsLeft, st.runIndex, st.active, st.names, st.amounts);
    }

    // ------------------------------------------------------------------ views

    /// @notice What a run would do for `payer` right now, line by line, before anyone signs.
    /// @return verdicts 0 pay, 1 to 4 the hold reason, 255 invalid name
    /// @return payTo the address that would be paid, or the live address when held
    function preview(address payer, string[] calldata names)
        external
        view
        returns (uint8[] memory verdicts, address[] memory payTo)
    {
        QieIdLens.Stores memory st = _stores();
        verdicts = new uint8[](names.length);
        payTo = new address[](names.length);
        for (uint256 i = 0; i < names.length; ++i) {
            (bool ok, string memory norm) = QieName.normalize(names[i]);
            if (!ok) {
                verdicts[i] = INVALID_NAME;
                continue;
            }
            QieIdLens.NameState memory s = QieIdLens.read(st, norm);
            Seal storage sl = _seals[payer][QieName.key(norm)];
            uint8 reason = _reason(sl, s);
            verdicts[i] = reason;
            payTo[i] = reason == 0 ? sl.payTo : s.payTo;
        }
    }

    /// @notice What QIE ID says about a name right now, and what a seal of it would store.
    function previewName(string calldata name)
        external
        view
        returns (
            bool valid,
            string memory normalized,
            QieIdLens.NameState memory state,
            address currencyQie,
            bool split,
            bytes32 recordsHash
        )
    {
        (valid, normalized) = QieName.normalize(name);
        if (!valid) return (false, "", state, address(0), false, bytes32(0));
        QieIdLens.Stores memory st = _stores();
        (state, currencyQie, split) = QieIdLens.readFull(st, normalized);
        recordsHash = QieIdLens.recordsHash(st, normalized, state.registry);
    }

    function sealOf(address payer, string calldata name) external view returns (Seal memory) {
        (bool ok, string memory norm) = QieName.normalize(name);
        if (!ok) revert BadName(0);
        return _seals[payer][QieName.key(norm)];
    }

    function holdOf(uint256 holdId) external view returns (Hold memory) {
        return _holds[holdId];
    }

    /// @notice Reverse name of an address. A claim: anyone can set a default name. Use only when the forward
    ///         lookup of that name returns the same address.
    function reverseClaim(address who) external view returns (string memory) {
        return reverseResolver.resolve(who);
    }

    // ------------------------------------------------------------------ admin

    /// @notice Stop new runs, seals and schedules. Countersign, reconfirm and cancel keep working.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Set a fee on paid lines (never on holds, releases or refunds). Hard cap 0.5%. Default 0.
    function setFee(uint16 bps, address newTreasury) external onlyOwner {
        if (bps > FEE_CAP_BPS) revert FeeAboveCap();
        if (bps > 0 && newTreasury == address(0)) revert NoTreasury();
        feeBps = bps;
        treasury = newTreasury;
        emit FeeSet(bps, newTreasury);
    }

    /// @notice Send accrued fees to the treasury. Callable by anyone.
    function withdrawFees() external nonReentrant {
        address t = treasury;
        uint256 amount = feesAccrued;
        if (t == address(0)) revert NoTreasury();
        feesAccrued = 0;
        qusdc.safeTransfer(t, amount);
        emit FeesWithdrawn(t, amount);
    }

    // ---------------------------------------------------------------- helpers

    function _stores() private view returns (QieIdLens.Stores memory) {
        return QieIdLens.Stores({regPaid: regPaid, regFree: regFree, storePaid: storePaid, storeFree: storeFree});
    }
}
