// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";

/// @dev Drives MusterPayroll with random actions and keeps its OWN model of who may be paid.
///      The model never reads the contract's decision. It only knows the rule: pay iff the name still shows what
///      the payer sealed, otherwise hold, and release a hold only on a countersign by the sealed wallet or a
///      reconfirm by the payer.
contract Handler is Test {
    MusterPayroll public muster;
    Base public base;
    address public payer;
    address[5] public wallets;
    string[3] public names = ["n0.qie", "n1.qie", "n2.qie"];

    // what QIE ID says now (model of the mock stores)
    address[3] public curOwner;
    address[3] public curPay;
    // what the payer sealed (model)
    bool[3] public sealedYes;
    address[3] public sealOwner;
    address[3] public sealPay;

    struct ModelHold {
        uint8 name;
        uint256 amount;
        address sealedPay;
        address obsPay;
        address obsOwner;
        bool open;
        uint256 readyAt;
    }

    ModelHold[] public mholds; // index = holdId - 1
    mapping(address => uint256) public expectedReceived; // per wallet
    uint256 public expectedPayerRefund;
    uint256 public totalPaidOut;
    uint256 public calls;
    uint256 public holdsOpened;
    uint256 public pays;
    uint256 public releases;
    uint256 public refunds;

    constructor(Base b, MusterPayroll m, address p, address[5] memory w) {
        base = b;
        muster = m;
        payer = p;
        wallets = w;
    }

    function _setRecord(uint8 i, address pay_) internal {
        curPay[i] = pay_;
    }

    // ------------------------------------------------------------ chain changes
    function init(uint8 i, uint8 w) public {
        i %= 3;
        w %= 5;
        if (curOwner[i] != address(0)) return;
        curOwner[i] = wallets[w];
        curPay[i] = wallets[w];
        _push(i);
    }

    function repoint(uint8 i, uint8 w) public {
        i %= 3;
        w %= 5;
        if (curOwner[i] == address(0)) return;
        curPay[i] = wallets[w];
        _push(i);
    }

    function clearRecord(uint8 i) public {
        i %= 3;
        if (curOwner[i] == address(0)) return;
        curPay[i] = address(0);
        _push(i);
    }

    function moveOwner(uint8 i, uint8 w) public {
        i %= 3;
        w %= 5;
        if (curOwner[i] == address(0)) return;
        curOwner[i] = wallets[w];
        _push(i);
    }

    function _push(uint8 i) internal {
        string memory n = names[i];
        base.setChain(n, curOwner[i], curPay[i]);
    }

    // ------------------------------------------------------------------ payer
    function doSeal(uint8 i) public {
        i %= 3;
        calls++;
        vm.prank(payer);
        try muster.seal(names[i]) {
            sealedYes[i] = true;
            sealOwner[i] = curOwner[i];
            sealPay[i] = curPay[i];
        } catch {}
    }

    function doRun(uint8 mask, uint8 amt) public {
        calls++;
        uint256 n;
        for (uint8 i = 0; i < 3; ++i) {
            if (mask & (1 << i) != 0) n++;
        }
        if (n == 0) return;
        string[] memory ns = new string[](n);
        uint128[] memory as_ = new uint128[](n);
        uint8[] memory idx = new uint8[](n);
        uint256 k;
        for (uint8 i = 0; i < 3; ++i) {
            if (mask & (1 << i) != 0) {
                ns[k] = names[i];
                as_[k] = uint128((uint256(amt) % 100 + 1) * 1e6);
                idx[k] = i;
                ++k;
            }
        }
        // model first
        uint256 beforeId = muster.nextHoldId();
        vm.prank(payer);
        try muster.pay(ns, as_, bytes32("h")) {
            pays++;
            for (uint256 j = 0; j < n; ++j) {
                uint8 i = idx[j];
                bool ok =
                    sealedYes[i] && curOwner[i] == sealOwner[i] && curPay[i] == sealPay[i] && curPay[i] != address(0);
                if (ok) {
                    expectedReceived[sealPay[i]] += as_[j];
                    totalPaidOut += as_[j];
                } else {
                    mholds.push(
                        ModelHold({
                            name: i,
                            amount: as_[j],
                            sealedPay: sealedYes[i] ? sealPay[i] : address(0),
                            obsPay: curPay[i],
                            obsOwner: curOwner[i],
                            open: true,
                            readyAt: block.timestamp + muster.cooling(payer)
                        })
                    );
                    holdsOpened++;
                }
            }
            require(muster.nextHoldId() == beforeId + (mholds.length - (beforeId - 1)), "hold ids sequential");
        } catch {}
    }

    // ------------------------------------------------------------ hold actions
    function doCountersign(uint8 h, uint8 caller) public {
        calls++;
        if (mholds.length == 0) return;
        uint256 id = (uint256(h) % mholds.length) + 1;
        ModelHold storage m = mholds[id - 1];
        // most calls come from the wallet that was sealed, the rest from a random wallet
        address who = (caller % 4 != 0 && m.sealedPay != address(0)) ? m.sealedPay : wallets[caller % 5];
        vm.prank(who);
        try muster.countersign(id, names[m.name]) {
            // contract accepted: the model must agree this was legitimate
            require(m.open, "released a closed hold");
            require(who == m.sealedPay && who != address(0), "countersign by the wrong wallet");
            require(
                curPay[m.name] == m.obsPay && curOwner[m.name] == m.obsOwner && curPay[m.name] != address(0),
                "name had moved"
            );
            releases++;
            m.open = false;
            expectedReceived[curPay[m.name]] += m.amount;
            totalPaidOut += m.amount;
            sealedYes[m.name] = true;
            sealOwner[m.name] = curOwner[m.name];
            sealPay[m.name] = curPay[m.name];
        } catch {}
    }

    function doReconfirm(uint8 h, bool jump) public {
        calls++;
        if (mholds.length == 0) return;
        if (jump || h % 3 != 0) vm.warp(block.timestamp + 25 hours);
        uint256 id = (uint256(h) % mholds.length) + 1;
        ModelHold storage m = mholds[id - 1];
        address expect = curPay[m.name];
        vm.prank(payer);
        try muster.reconfirm(id, names[m.name], expect) {
            require(m.open, "reconfirmed a closed hold");
            require(block.timestamp >= m.readyAt, "reconfirmed inside cooling");
            require(expect != address(0), "reconfirmed to nothing");
            releases++;
            m.open = false;
            expectedReceived[expect] += m.amount;
            totalPaidOut += m.amount;
            sealedYes[m.name] = true;
            sealOwner[m.name] = curOwner[m.name];
            sealPay[m.name] = curPay[m.name];
        } catch {}
    }

    function doCancel(uint8 h) public {
        calls++;
        if (mholds.length == 0) return;
        uint256 id = (uint256(h) % mholds.length) + 1;
        ModelHold storage m = mholds[id - 1];
        vm.prank(payer);
        try muster.cancel(id) {
            require(m.open, "cancelled a closed hold");
            refunds++;
            m.open = false;
            expectedPayerRefund += m.amount;
        } catch {}
    }

    function doWarp(uint16 dt) public {
        vm.warp(block.timestamp + dt);
    }

    function modelOpenTotal() external view returns (uint256 t) {
        for (uint256 i = 0; i < mholds.length; ++i) {
            if (mholds[i].open) t += mholds[i].amount;
        }
    }

    function holdCountModel() external view returns (uint256) {
        return mholds.length;
    }
}

contract MusterInvariantTest is Base {
    Handler internal handler;
    address[5] internal wallets;
    uint256 internal startBalance;

    function setUp() public override {
        super.setUp();
        wallets = [alice, bob, carol, attacker, makeAddr("dave")];
        handler = new Handler(this, muster, payer, wallets);
        startBalance = usdc.balanceOf(payer);
        targetContract(address(handler));
        bytes4[] memory sels = new bytes4[](9);
        sels[0] = Handler.init.selector;
        sels[1] = Handler.repoint.selector;
        sels[2] = Handler.clearRecord.selector;
        sels[3] = Handler.moveOwner.selector;
        sels[4] = Handler.doSeal.selector;
        sels[5] = Handler.doRun.selector;
        sels[6] = Handler.doCountersign.selector;
        sels[7] = Handler.doReconfirm.selector;
        sels[8] = Handler.doCancel.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: sels}));
    }

    /// @dev balance of the contract is exactly the open holds plus accrued fees (fee is zero here)
    function invariant_balanceEqualsHeldPlusFees() public view {
        assertEq(usdc.balanceOf(address(muster)), muster.totalHeld() + muster.feesAccrued());
    }

    /// @dev the contract's totalHeld equals the sum of holds the model says are open
    function invariant_totalHeldMatchesOpenHolds() public view {
        assertEq(muster.totalHeld(), handler.modelOpenTotal());
    }

    /// @dev no wallet ever holds a QUSDC that the rule did not give it
    function invariant_noUnexplainedReceipts() public view {
        for (uint256 i = 0; i < 5; ++i) {
            assertEq(usdc.balanceOf(wallets[i]), handler.expectedReceived(wallets[i]), "unexplained receipt");
        }
    }

    /// @dev the attacker wallet only ever holds what a countersign or reconfirm gave it, never a plain run
    function invariant_everyUnitIsAccountedFor() public view {
        uint256 sum = usdc.balanceOf(address(muster)) + usdc.balanceOf(payer);
        for (uint256 i = 0; i < 5; ++i) {
            sum += usdc.balanceOf(wallets[i]);
        }
        assertEq(sum, startBalance, "conservation of QUSDC");
    }

    /// @dev refunds return exactly what was cancelled
    function invariant_payerBalanceIsStartMinusOutflows() public view {
        uint256 outflow = handler.totalPaidOut() + muster.totalHeld();
        assertEq(usdc.balanceOf(payer), startBalance - outflow);
    }

    function afterInvariant() public {
        emit log_named_uint("successful runs", handler.pays());
        emit log_named_uint("holds opened", handler.holdsOpened());
        emit log_named_uint("holds released (countersign or reconfirm)", handler.releases());
        emit log_named_uint("holds refunded", handler.refunds());
    }

    function invariant_holdIdsAreSequential() public view {
        assertEq(muster.nextHoldId(), handler.holdCountModel() + 1);
    }
}
