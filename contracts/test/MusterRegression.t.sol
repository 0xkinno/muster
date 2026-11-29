// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Vm} from "forge-std/Vm.sol";
import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";

/// @dev Tests added after mutation testing found behaviour the first suite did not pin down:
///      the numeric reason and status codes the web app decodes, each constructor address check,
///      the exact QIE-in limit, the swap path, a swap while escrow is held, the Held and FeeSet events,
///      the exact end of a standing window, and the records hash a preview returns.
contract MusterRegressionTest is Base {
    function _deps() internal view returns (MusterPayroll.Deps memory) {
        return MusterPayroll.Deps({
            qusdc: address(usdc),
            regPaid: address(regA),
            regFree: address(regB),
            storePaid: address(storeA),
            storeFree: address(storeB),
            reverseResolver: address(reverse),
            router: address(router),
            wqie: wqie,
            oracle: address(oracle),
            maxOracleAge: 12 hours,
            oracleSlackBps: 300
        });
    }

    function test_reasonAndStatusCodesAreAPublicContract() public view {
        assertEq(muster.RECORD_CHANGED(), 1);
        assertEq(muster.OWNER_CHANGED(), 2);
        assertEq(muster.UNRESOLVED(), 3);
        assertEq(muster.NOT_SEALED(), 4);
        assertEq(muster.INVALID_NAME(), 255);
        assertEq(muster.OPEN(), 0);
        assertEq(muster.RELEASED(), 1);
        assertEq(muster.RECONFIRMED(), 2);
        assertEq(muster.CANCELLED(), 3);
        assertEq(muster.MAX_LINES(), 50);
        assertEq(muster.FEE_CAP_BPS(), 50);
    }

    function test_constructorRejectsEachZeroAddress() public {
        for (uint256 i = 0; i < 9; i++) {
            MusterPayroll.Deps memory d = _deps();
            if (i == 0) d.qusdc = address(0);
            if (i == 1) d.regPaid = address(0);
            if (i == 2) d.regFree = address(0);
            if (i == 3) d.storePaid = address(0);
            if (i == 4) d.storeFree = address(0);
            if (i == 5) d.reverseResolver = address(0);
            if (i == 6) d.router = address(0);
            if (i == 7) d.wqie = address(0);
            if (i == 8) d.oracle = address(0);
            vm.expectRevert(MusterPayroll.ZeroAddress.selector);
            new MusterPayroll(d, owner);
        }
    }

    function _qieLines() internal returns (string[] memory n, uint128[] memory a) {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        n = one("tunde.qie");
        a = one(uint128(10 * U));
    }

    function test_qieInLimitEqualToTheQuoteIsAllowed() public {
        (string[] memory n, uint128[] memory a) = _qieLines();
        vm.prank(payer);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 63 ether, block.timestamp + 1 hours);
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_swapPathIsWqieThenQusdc() public {
        (string[] memory n, uint128[] memory a) = _qieLines();
        vm.prank(payer);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
        assertEq(router.lastPath0(), wqie);
        assertEq(router.lastPath1(), address(usdc));
    }

    function test_qieRunWorksWhileEscrowIsHeld() public {
        // an open hold keeps 10 QUSDC in the contract, so the swap check must compare against a non zero balance
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        repointFree("tunde.qie", bob);
        runOne("tunde.qie", uint128(10 * U));
        assertEq(usdc.balanceOf(address(muster)), 10 * U);
        mintFree("ola.qie", carol);
        seal("ola.qie");
        vm.prank(payer);
        muster.payWithQie{value: 70 ether}(
            one("ola.qie"), one(uint128(10 * U)), bytes32("q2"), 70 ether, block.timestamp + 1 hours
        );
        assertEq(usdc.balanceOf(carol), 10 * U);
        assertEq(usdc.balanceOf(address(muster)), 10 * U, "escrow untouched");
    }

    function test_heldEventIsEmittedWithPayerAndHoldId() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        repointFree("tunde.qie", bob);
        vm.recordLogs();
        runOne("tunde.qie", uint128(10 * U));
        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 found;
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].emitter == address(muster) && logs[i].topics[0] == MusterPayroll.Held.selector) {
                found++;
                assertEq(address(uint160(uint256(logs[i].topics[1]))), payer);
                assertEq(uint256(logs[i].topics[2]), 1);
            }
        }
        assertEq(found, 1, "one Held event");
    }

    function test_feeSetEventIsEmitted() public {
        address treasury = makeAddr("treasury");
        vm.expectEmit(false, false, false, true, address(muster));
        emit MusterPayroll.FeeSet(25, treasury);
        vm.prank(owner);
        muster.setFee(25, treasury);
    }

    function test_standingSlotIsSkippedExactlyAtTheEndOfItsWindow() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        uint64 firstAt = uint64(block.timestamp + 1 days);
        vm.prank(payer);
        muster.setStanding(bytes32("w"), one("tunde.qie"), one(uint128(10 * U)), firstAt, 30 days, 3);
        vm.warp(firstAt + muster.MAX_WINDOW()); // the window is [nextAt, nextAt + 6h), so this instant is late
        muster.runStanding(bytes32("w"));
        assertEq(usdc.balanceOf(alice), 0, "skipped, not paid late");
    }

    function test_standingSlotOneSecondBeforeTheWindowEndsStillPays() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        uint64 firstAt = uint64(block.timestamp + 1 days);
        vm.prank(payer);
        muster.setStanding(bytes32("w"), one("tunde.qie"), one(uint128(10 * U)), firstAt, 30 days, 3);
        vm.warp(firstAt + muster.MAX_WINDOW() - 1);
        muster.runStanding(bytes32("w"));
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_previewReturnsTheRecordsHashASealWouldStore() public {
        mintFree("tunde.qie", alice);
        (,,,,, bytes32 h) = muster.previewName("tunde.qie");
        seal("tunde.qie");
        assertTrue(h != bytes32(0), "a preview carries the records hash");
        assertEq(h, muster.sealOf(payer, "tunde.qie").recordsHash, "and it matches what a seal stores");
    }
}
