// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";

contract MusterAdminTest is Base {
    function test_constructorSetsEverything() public view {
        assertEq(address(muster.qusdc()), address(usdc));
        assertEq(address(muster.regPaid()), address(regA));
        assertEq(address(muster.regFree()), address(regB));
        assertEq(address(muster.storePaid()), address(storeA));
        assertEq(address(muster.storeFree()), address(storeB));
        assertEq(address(muster.oracle()), address(oracle));
        assertEq(muster.maxOracleAge(), 12 hours);
        assertEq(muster.oracleSlackBps(), 300);
        assertEq(muster.owner(), owner);
        assertEq(muster.feeBps(), 0, "fee is zero by default");
    }

    function test_constructorRejectsZeroAddress() public {
        vm.expectRevert(MusterPayroll.ZeroAddress.selector);
        new MusterPayroll(
            MusterPayroll.Deps({
                qusdc: address(0),
                regPaid: address(regA),
                regFree: address(regB),
                storePaid: address(storeA),
                storeFree: address(storeB),
                reverseResolver: address(reverse),
                router: address(router),
                wqie: wqie,
                oracle: address(oracle),
                maxOracleAge: 1,
                oracleSlackBps: 1
            }),
            owner
        );
    }

    function test_ownershipIsTwoStep() public {
        vm.prank(owner);
        muster.transferOwnership(bob);
        assertEq(muster.owner(), owner, "not yet");
        vm.prank(bob);
        muster.acceptOwnership();
        assertEq(muster.owner(), bob);
    }

    function test_onlyOwnerCanPauseAndSetFee() public {
        vm.startPrank(attacker);
        vm.expectRevert();
        muster.pause();
        vm.expectRevert();
        muster.setFee(10, attacker);
        vm.expectRevert();
        muster.unpause();
        vm.stopPrank();
    }

    function test_feeHardCap() public {
        vm.startPrank(owner);
        muster.setFee(50, makeAddr("t"));
        assertEq(muster.feeBps(), 50);
        vm.expectRevert(MusterPayroll.FeeAboveCap.selector);
        muster.setFee(51, makeAddr("t"));
        vm.stopPrank();
    }

    function test_feeNeedsTreasury() public {
        vm.prank(owner);
        vm.expectRevert(MusterPayroll.NoTreasury.selector);
        muster.setFee(10, address(0));
        vm.prank(owner);
        muster.setFee(0, address(0)); // zero fee needs none
    }

    function test_withdrawFeesNeedsTreasury() public {
        vm.expectRevert(MusterPayroll.NoTreasury.selector);
        muster.withdrawFees();
    }

    function test_unpauseRestoresRuns() public {
        mintFree("a.qie", alice);
        seal("a.qie");
        vm.prank(owner);
        muster.pause();
        vm.prank(owner);
        muster.unpause();
        runOne("a.qie", uint128(U));
        assertEq(usdc.balanceOf(alice), U);
    }

    function test_ownerCannotTouchHeldFundsOrSeals() public {
        // there is no function for it. Check the observable: a hold stays intact whatever the owner does.
        mintFree("a.qie", alice);
        seal("a.qie");
        repointFree("a.qie", bob);
        runOne("a.qie", uint128(5 * U));
        vm.startPrank(owner);
        muster.pause();
        muster.setFee(50, owner);
        muster.unpause();
        vm.stopPrank();
        assertEq(muster.totalHeld(), 5 * U);
        assertEq(usdc.balanceOf(address(muster)), 5 * U);
        assertEq(muster.sealOf(payer, "a.qie").payTo, alice);
        vm.prank(payer);
        muster.cancel(1);
        assertEq(usdc.balanceOf(payer), 1_000_000 * U);
    }

    function test_reverseClaimIsOnlyAClaim() public {
        reverse.setName(attacker, "tunde.qie");
        assertEq(muster.reverseClaim(attacker), "tunde.qie");
        // the claim does nothing for a payout: tunde.qie still pays whoever the forward record says
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        runOne("tunde.qie", uint128(U));
        assertEq(usdc.balanceOf(attacker), 0);
        assertEq(usdc.balanceOf(alice), U);
    }
}
