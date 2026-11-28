// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";

contract MusterStandingTest is Base {
    bytes32 internal constant ID = keccak256("studio-monthly");
    address internal keeper = makeAddr("keeper");

    function _schedule(uint64 firstAt, uint64 every, uint16 runs) internal {
        mintFree("tunde.qie", alice);
        mintFree("priya.qie", bob);
        seal("tunde.qie");
        seal("priya.qie");
        (string[] memory n, uint128[] memory a) = lines2("tunde.qie", uint128(10 * U), "priya.qie", uint128(20 * U));
        vm.prank(payer);
        muster.setStanding(ID, n, a, firstAt, every, runs);
    }

    function test_setStandingStoresSchedule() public {
        _schedule(uint64(block.timestamp + 1 days), 30 days, 3);
        (
            address p,
            uint64 nextAt,
            uint64 every,
            uint16 left,
            uint16 idx,
            bool active,
            string[] memory n,
            uint128[] memory a
        ) = muster.standingOf(ID);
        assertEq(p, payer);
        assertEq(nextAt, block.timestamp + 1 days);
        assertEq(every, 30 days);
        assertEq(left, 3);
        assertEq(idx, 0);
        assertTrue(active);
        assertEq(n.length, 2);
        assertEq(a[1], 20 * U);
    }

    function test_keeperCannotRunBeforeDue() public {
        _schedule(uint64(block.timestamp + 1 days), 30 days, 3);
        vm.prank(keeper);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.NotDue.selector, block.timestamp + 1 days));
        muster.runStanding(ID);
    }

    function test_anyoneCanRunInsideTheWindowAndFundsComeFromThePayer() public {
        _schedule(uint64(block.timestamp + 1 days), 30 days, 3);
        vm.warp(block.timestamp + 1 days + 1 hours);
        uint256 before = usdc.balanceOf(payer);
        vm.prank(keeper);
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(usdc.balanceOf(bob), 20 * U);
        assertEq(usdc.balanceOf(payer), before - 30 * U);
        assertEq(usdc.balanceOf(keeper), 0, "the keeper never touches funds");
    }

    function test_sameSlotCannotRunTwice() public {
        _schedule(uint64(block.timestamp + 1 days), 30 days, 3);
        vm.warp(block.timestamp + 1 days + 1 hours);
        muster.runStanding(ID);
        vm.expectRevert();
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_nextSlotRunsAfterEvery() public {
        _schedule(uint64(block.timestamp + 1 days), 30 days, 3);
        vm.warp(block.timestamp + 1 days + 1 hours);
        muster.runStanding(ID);
        vm.warp(block.timestamp + 30 days);
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 20 * U);
    }

    function test_missedSlotIsSkippedNotPaidLate() public {
        _schedule(uint64(block.timestamp + 1 days), 30 days, 3);
        vm.warp(block.timestamp + 1 days + 7 hours); // window is 6 hours
        vm.expectEmit(true, false, false, true);
        emit MusterPayroll.StandingSkipped(ID, 0);
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 0);
        (, uint64 nextAt,, uint16 left, uint16 idx,,,) = muster.standingOf(ID);
        assertEq(idx, 1);
        assertEq(left, 2);
        assertEq(nextAt, block.timestamp - 7 hours + 30 days);
    }

    function test_windowIsEveryWhenEveryIsShort() public {
        _schedule(uint64(block.timestamp), 1 hours, 5);
        vm.warp(block.timestamp + 90 minutes); // past the first slot's window of one hour
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 0, "skipped");
        muster.runStanding(ID); // now inside the second slot
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_runsLeftEndsTheSchedule() public {
        _schedule(uint64(block.timestamp), 1 days, 1);
        muster.runStanding(ID);
        (,,,,, bool active,,) = muster.standingOf(ID);
        assertFalse(active);
        vm.warp(block.timestamp + 1 days);
        vm.expectRevert(MusterPayroll.StandingInactive.selector);
        muster.runStanding(ID);
    }

    function test_changedNameIsHeldInAStandingRun() public {
        _schedule(uint64(block.timestamp), 1 days, 2);
        repointFree("priya.qie", attacker);
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(usdc.balanceOf(attacker), 0);
        assertEq(hold(1).reason, muster.RECORD_CHANGED());
        assertEq(muster.totalHeld(), 20 * U);
    }

    function test_runStandingEmitsStandingRun() public {
        _schedule(uint64(block.timestamp), 1 days, 2);
        vm.expectEmit(true, true, false, false);
        emit MusterPayroll.StandingRun(ID, payer, 0, bytes32(0));
        muster.runStanding(ID);
    }

    function test_stopStandingOnlyPayer() public {
        _schedule(uint64(block.timestamp), 1 days, 2);
        vm.prank(attacker);
        vm.expectRevert(MusterPayroll.NotPayer.selector);
        muster.stopStanding(ID);
        vm.prank(payer);
        muster.stopStanding(ID);
        vm.expectRevert(MusterPayroll.StandingInactive.selector);
        muster.runStanding(ID);
    }

    function test_idCannotBeReused() public {
        _schedule(uint64(block.timestamp), 1 days, 2);
        (string[] memory n, uint128[] memory a) = lines2("tunde.qie", 1, "priya.qie", 1);
        vm.prank(attacker);
        vm.expectRevert(MusterPayroll.StandingExists.selector);
        muster.setStanding(ID, n, a, 0, 1 days, 1);
    }

    function test_everyTooShort() public {
        (string[] memory n, uint128[] memory a) = lines2("tunde.qie", 1, "priya.qie", 1);
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.EveryTooShort.selector);
        muster.setStanding(ID, n, a, 0, 9 minutes, 1);
    }

    function test_unknownSchedule() public {
        vm.expectRevert(MusterPayroll.StandingUnknown.selector);
        muster.runStanding(keccak256("nope"));
        vm.expectRevert(MusterPayroll.StandingUnknown.selector);
        muster.stopStanding(keccak256("nope"));
    }

    function test_badNameInScheduleRevertsAtSetTime() public {
        (string[] memory n, uint128[] memory a) = lines2("tunde.qie", 1, "bad name", 1);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.BadName.selector, 1));
        muster.setStanding(ID, n, a, 0, 1 days, 1);
    }

    function test_pullFailsWithoutAllowanceThenWorksWhenRestored() public {
        _schedule(uint64(block.timestamp), 1 days, 2);
        vm.prank(payer);
        usdc.approve(address(muster), 0);
        vm.expectRevert();
        muster.runStanding(ID);
        vm.prank(payer);
        usdc.approve(address(muster), type(uint256).max);
        muster.runStanding(ID);
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_pauseBlocksStandingButNotStop() public {
        _schedule(uint64(block.timestamp), 1 days, 2);
        vm.prank(owner);
        muster.pause();
        vm.expectRevert();
        muster.runStanding(ID);
        vm.prank(payer);
        muster.stopStanding(ID);
    }

    function test_zeroRunsIsInactive() public {
        mintFree("tunde.qie", alice);
        (string[] memory n, uint128[] memory a) = lines2("tunde.qie", 1, "tunde.qie", 1);
        vm.prank(payer);
        muster.setStanding(ID, n, a, 0, 1 days, 0);
        (,,,,, bool active,,) = muster.standingOf(ID);
        assertFalse(active);
    }
}
