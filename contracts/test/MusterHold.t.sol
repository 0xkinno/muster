// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";

contract MusterHoldTest is Base {
    /// @dev tunde.qie sealed to alice, then repointed to bob, then a run of 10 QUSDC is held (hold id 1).
    function _held() internal {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        repointFree("tunde.qie", bob);
        runOne("tunde.qie", uint128(10 * U));
    }

    // ------------------------------------------------------------ countersign

    function test_countersignReleasesToNewAddressAndReseals() public {
        _held();
        vm.prank(alice); // the sealed wallet
        muster.countersign(1, "tunde.qie");
        assertEq(usdc.balanceOf(bob), 10 * U);
        assertEq(usdc.balanceOf(address(muster)), 0);
        assertEq(muster.totalHeld(), 0);
        assertEq(hold(1).status, muster.RELEASED());
        assertEq(muster.sealOf(payer, "tunde.qie").payTo, bob, "seal now follows the confirmed move");
        // the next run pays the new address with no hold
        runOne("tunde.qie", uint128(5 * U));
        assertEq(usdc.balanceOf(bob), 15 * U);
        assertEq(muster.nextHoldId(), 2);
    }

    function test_countersignEmits() public {
        _held();
        vm.expectEmit(true, true, false, true);
        emit MusterPayroll.Countersigned(payer, 1, bob, 10 * U);
        vm.prank(alice);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignByStrangerReverts() public {
        _held();
        vm.prank(attacker);
        vm.expectRevert(MusterPayroll.NotSealedAddress.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignByNewWalletReverts() public {
        _held();
        vm.prank(bob); // the new address cannot approve its own arrival
        vm.expectRevert(MusterPayroll.NotSealedAddress.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignByPayerReverts() public {
        _held();
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.NotSealedAddress.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignRevertsWhenNameMovedAgain() public {
        _held();
        repointFree("tunde.qie", attacker);
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NameMovedAgain.selector);
        muster.countersign(1, "tunde.qie");
        assertEq(usdc.balanceOf(attacker), 0);
        assertEq(hold(1).status, muster.OPEN());
    }

    function test_countersignRevertsWhenRecordCleared() public {
        _held();
        storeB.setMeta("tunde.qie", "evm", "");
        storeB.setCurrency("tunde.qie", "qie", address(0));
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NameMovedAgain.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignRevertsWhenOwnerChangedSinceHold() public {
        _held();
        regB.setOwner("tunde.qie", attacker);
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NameMovedAgain.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignOnlyOnce() public {
        _held();
        vm.prank(alice);
        muster.countersign(1, "tunde.qie");
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignWithWrongNameReverts() public {
        _held();
        mintFree("other.qie", carol);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.BadName.selector, 0));
        muster.countersign(1, "other.qie");
    }

    function test_countersignOnNotSealedHoldReverts() public {
        mintFree("tunde.qie", alice);
        runOne("tunde.qie", uint128(10 * U)); // unsealed
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NotSealedAddress.selector);
        muster.countersign(1, "tunde.qie");
    }

    function test_countersignWorksWhilePaused() public {
        _held();
        vm.prank(owner);
        muster.pause();
        vm.prank(alice);
        muster.countersign(1, "tunde.qie");
        assertEq(usdc.balanceOf(bob), 10 * U);
    }

    function test_countersignOwnerChangedSamePayToPaysSealedWallet() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        regB.setOwner("tunde.qie", bob); // owner moved, record still points at alice
        runOne("tunde.qie", uint128(10 * U));
        assertEq(hold(1).reason, muster.OWNER_CHANGED());
        vm.prank(alice);
        muster.countersign(1, "tunde.qie");
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(muster.sealOf(payer, "tunde.qie").owner, bob);
    }

    function test_countersignOnUnresolvedHoldRevertsWhileStillUnresolved() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        storeB.setExpired("tunde.qie", true);
        runOne("tunde.qie", uint128(10 * U));
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NameMovedAgain.selector);
        muster.countersign(1, "tunde.qie");
    }

    // -------------------------------------------------------------- reconfirm

    function test_reconfirmBeforeCoolingReverts() public {
        _held();
        uint256 readyAt = hold(1).readyAt;
        assertEq(readyAt, block.timestamp + 24 hours);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.CoolingNotOver.selector, readyAt));
        muster.reconfirm(1, "tunde.qie", bob);
    }

    function test_reconfirmAfterCoolingPaysLiveAddress() public {
        _held();
        vm.warp(block.timestamp + 24 hours);
        vm.prank(payer);
        muster.reconfirm(1, "tunde.qie", bob);
        assertEq(usdc.balanceOf(bob), 10 * U);
        assertEq(hold(1).status, muster.RECONFIRMED());
        assertEq(muster.totalHeld(), 0);
        assertEq(muster.sealOf(payer, "tunde.qie").payTo, bob);
    }

    function test_reconfirmEmits() public {
        _held();
        vm.warp(block.timestamp + 24 hours);
        vm.expectEmit(true, true, false, true);
        emit MusterPayroll.Reconfirmed(payer, 1, bob, 10 * U);
        vm.prank(payer);
        muster.reconfirm(1, "tunde.qie", bob);
    }

    function test_reconfirmOnlyPayer() public {
        _held();
        vm.warp(block.timestamp + 24 hours);
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NotPayer.selector);
        muster.reconfirm(1, "tunde.qie", bob);
        vm.prank(attacker);
        vm.expectRevert(MusterPayroll.NotPayer.selector);
        muster.reconfirm(1, "tunde.qie", bob);
    }

    function test_reconfirmFailsIfNameMovedAfterPayerLooked() public {
        _held();
        vm.warp(block.timestamp + 24 hours);
        repointFree("tunde.qie", attacker); // moved between the payer reading and signing
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.NameMovedAgain.selector);
        muster.reconfirm(1, "tunde.qie", bob);
        assertEq(usdc.balanceOf(attacker), 0);
    }

    function test_reconfirmRevertsWhileStillUnresolved() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        storeB.setExpired("tunde.qie", true);
        runOne("tunde.qie", uint128(10 * U));
        vm.warp(block.timestamp + 24 hours);
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.StillUnresolved.selector);
        muster.reconfirm(1, "tunde.qie", alice);
    }

    function test_reconfirmWorksForNotSealedAfterCooling() public {
        mintFree("tunde.qie", alice);
        runOne("tunde.qie", uint128(10 * U));
        vm.warp(block.timestamp + 24 hours);
        vm.prank(payer);
        muster.reconfirm(1, "tunde.qie", alice);
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(muster.sealOf(payer, "tunde.qie").payTo, alice, "now sealed");
    }

    function test_reconfirmOnlyOnce() public {
        _held();
        vm.warp(block.timestamp + 24 hours);
        vm.startPrank(payer);
        muster.reconfirm(1, "tunde.qie", bob);
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.reconfirm(1, "tunde.qie", bob);
        vm.stopPrank();
    }

    function test_coolingIsLockedAtHoldTime() public {
        vm.prank(payer);
        muster.setCooling(1 days);
        _held();
        uint256 readyAt = hold(1).readyAt;
        vm.prank(payer);
        muster.setCooling(5 minutes); // shortening later does not shorten this hold
        vm.warp(block.timestamp + 10 minutes);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.CoolingNotOver.selector, readyAt));
        muster.reconfirm(1, "tunde.qie", bob);
    }

    function test_demoCoolingTenMinutes() public {
        vm.prank(payer);
        muster.setCooling(10 minutes);
        _held();
        vm.warp(block.timestamp + 10 minutes);
        vm.prank(payer);
        muster.reconfirm(1, "tunde.qie", bob);
        assertEq(usdc.balanceOf(bob), 10 * U);
    }

    // ----------------------------------------------------------------- cancel

    function test_cancelRefundsExactlyToPayer() public {
        _held();
        uint256 before = usdc.balanceOf(payer);
        vm.prank(payer);
        muster.cancel(1);
        assertEq(usdc.balanceOf(payer), before + 10 * U);
        assertEq(usdc.balanceOf(address(muster)), 0);
        assertEq(muster.totalHeld(), 0);
        assertEq(hold(1).status, muster.CANCELLED());
        assertEq(usdc.balanceOf(bob), 0);
    }

    function test_cancelEmits() public {
        _held();
        vm.expectEmit(true, true, false, true);
        emit MusterPayroll.Cancelled(payer, 1, 10 * U);
        vm.prank(payer);
        muster.cancel(1);
    }

    function test_cancelWorksBeforeCooling() public {
        _held();
        vm.prank(payer);
        muster.cancel(1); // no cooling needed to refuse
        assertEq(hold(1).status, muster.CANCELLED());
    }

    function test_cancelOnlyPayer() public {
        _held();
        vm.prank(alice);
        vm.expectRevert(MusterPayroll.NotPayer.selector);
        muster.cancel(1);
        vm.prank(bob);
        vm.expectRevert(MusterPayroll.NotPayer.selector);
        muster.cancel(1);
    }

    function test_cancelOnlyOnceAndNotAfterRelease() public {
        _held();
        vm.prank(alice);
        muster.countersign(1, "tunde.qie");
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.cancel(1);
    }

    function test_cancelWorksWhilePaused() public {
        _held();
        vm.prank(owner);
        muster.pause();
        vm.prank(payer);
        muster.cancel(1);
        assertEq(hold(1).status, muster.CANCELLED());
    }

    function test_cancelUnknownHoldReverts() public {
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.cancel(999);
    }

    // ---------------------------------------------------------------- cooling

    function test_coolingDefaultAndBounds() public {
        assertEq(muster.cooling(payer), 24 hours);
        vm.startPrank(payer);
        vm.expectRevert(MusterPayroll.CoolingOutOfRange.selector);
        muster.setCooling(4 minutes);
        vm.expectRevert(MusterPayroll.CoolingOutOfRange.selector);
        muster.setCooling(8 days);
        muster.setCooling(5 minutes);
        assertEq(muster.cooling(payer), 5 minutes);
        muster.setCooling(7 days);
        assertEq(muster.cooling(payer), 7 days);
        vm.stopPrank();
    }

    function test_coolingIsPerPayer() public {
        vm.prank(payer);
        muster.setCooling(1 hours);
        assertEq(muster.cooling(bob), 24 hours);
    }
}

contract MusterHoldUnknownTest is Base {
    function test_unknownHoldIsNotOpenForAnyResolver() public {
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.countersign(77, "a.qie");
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.reconfirm(77, "a.qie", alice);
        vm.expectRevert(MusterPayroll.HoldNotOpen.selector);
        muster.cancel(77);
    }
}
