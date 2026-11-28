// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";
import {MockQusdc, FeeToken} from "./mocks/Mocks.sol";

contract MusterPayTest is Base {
    function _setup3() internal returns (string[] memory names, uint128[] memory amounts) {
        mintFree("tunde.qie", alice);
        mintFree("priya.qie", bob);
        mintPaid("mateo.qie", carol);
        names = new string[](3);
        amounts = new uint128[](3);
        names[0] = "tunde.qie";
        names[1] = "priya.qie";
        names[2] = "mateo.qie";
        amounts[0] = uint128(10 * U);
        amounts[1] = uint128(20 * U);
        amounts[2] = uint128(30 * U);
        vm.startPrank(payer);
        muster.sealBatch(names);
        vm.stopPrank();
    }

    function test_paysEveryLineWhenNothingChanged() public {
        (string[] memory n, uint128[] memory a) = _setup3();
        vm.prank(payer);
        muster.pay(n, a, bytes32("25th"));
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(usdc.balanceOf(bob), 20 * U);
        assertEq(usdc.balanceOf(carol), 30 * U);
        assertEq(usdc.balanceOf(address(muster)), 0);
        assertEq(muster.totalHeld(), 0);
        assertEq(usdc.balanceOf(payer), 1_000_000 * U - 60 * U);
    }

    function test_emitsPaidAndRunExecuted() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        vm.expectEmit(true, true, true, true);
        emit MusterPayroll.Paid(payer, bytes32("r"), keccak256("tunde.qie"), "tunde.qie", alice, 5 * U, 0);
        vm.expectEmit(true, true, false, true);
        emit MusterPayroll.RunExecuted(payer, bytes32("r"), 1, 0, 5 * U, 0);
        vm.prank(payer);
        muster.pay(one("tunde.qie"), one(uint128(5 * U)), bytes32("r"));
    }

    function test_recordChangedIsHeldNotPaid() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        repointFree("tunde.qie", attacker);
        runOne("tunde.qie", uint128(10 * U));
        assertEq(usdc.balanceOf(attacker), 0, "nothing reaches the new address");
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(address(muster)), 10 * U);
        assertEq(muster.totalHeld(), 10 * U);
        MusterPayroll.Hold memory h = hold(1);
        assertEq(h.reason, muster.RECORD_CHANGED());
        assertEq(h.status, muster.OPEN());
        assertEq(h.payer, payer);
        assertEq(h.sealedPayTo, alice);
        assertEq(h.observedPayTo, attacker);
        assertEq(h.observedOwner, alice);
        assertEq(h.amount, 10 * U);
    }

    function test_ownerChangedIsHeld() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        regB.setOwner("tunde.qie", bob); // burned and minted to someone else
        runOne("tunde.qie", uint128(10 * U));
        assertEq(hold(1).reason, muster.OWNER_CHANGED());
        assertEq(hold(1).observedOwner, bob);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_expiredIsHeldAsUnresolved() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        storeB.setExpired("tunde.qie", true);
        runOne("tunde.qie", uint128(10 * U));
        assertEq(hold(1).reason, muster.UNRESOLVED());
        assertEq(hold(1).observedPayTo, address(0));
    }

    function test_clearedRecordIsHeldAsUnresolved() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        storeB.setMeta("tunde.qie", "evm", "");
        storeB.setCurrency("tunde.qie", "qie", address(0));
        runOne("tunde.qie", uint128(10 * U));
        assertEq(hold(1).reason, muster.UNRESOLVED());
    }

    function test_malformedRecordIsHeldAsUnresolved() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        storeB.setMeta("tunde.qie", "evm", "0xnotanaddress");
        runOne("tunde.qie", uint128(10 * U));
        assertEq(hold(1).reason, muster.UNRESOLVED());
    }

    function test_nameGoneFromRegistryIsHeldAsUnresolved() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        regB.setOwner("tunde.qie", address(0));
        runOne("tunde.qie", uint128(10 * U));
        assertEq(hold(1).reason, muster.UNRESOLVED());
    }

    function test_unsealedIsHeldAsNotSealed() public {
        mintFree("tunde.qie", alice);
        runOne("tunde.qie", uint128(10 * U));
        MusterPayroll.Hold memory h = hold(1);
        assertEq(h.reason, muster.NOT_SEALED());
        assertEq(h.sealedPayTo, address(0));
        assertEq(h.observedPayTo, alice);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_mixedRunPaysSomeAndHoldsOthers() public {
        (string[] memory n, uint128[] memory a) = _setup3();
        repointFree("priya.qie", attacker);
        vm.prank(payer);
        muster.pay(n, a, bytes32("mix"));
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(carol), 30 * U);
        assertEq(usdc.balanceOf(attacker), 0);
        assertEq(muster.totalHeld(), 20 * U);
        assertEq(usdc.balanceOf(address(muster)), 20 * U);
    }

    function test_nameKeepsItsHistoryOfHolds() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        repointFree("tunde.qie", attacker);
        runOne("tunde.qie", uint128(1 * U));
        runOne("tunde.qie", uint128(2 * U));
        assertEq(muster.nextHoldId(), 3);
        assertEq(muster.totalHeld(), 3 * U);
    }

    function test_duplicateNamesInOneRunBothPay() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        (string[] memory n, uint128[] memory a) = lines2("tunde.qie", uint128(4 * U), "Tunde.qie", uint128(6 * U));
        vm.prank(payer);
        muster.pay(n, a, bytes32("d"));
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_sealsAreIndependentPerPayer() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        address payer2 = makeAddr("payer2");
        usdc.mint(payer2, 100 * U);
        vm.startPrank(payer2);
        usdc.approve(address(muster), type(uint256).max);
        muster.pay(one("tunde.qie"), one(uint128(5 * U)), bytes32("x"));
        vm.stopPrank();
        assertEq(hold(1).reason, muster.NOT_SEALED());
        assertEq(hold(1).payer, payer2);
    }

    function test_revertsOnLengthMismatch() public {
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.LengthMismatch.selector);
        muster.pay(one("a.qie"), new uint128[](2), bytes32("x"));
    }

    function test_revertsOnEmptyRun() public {
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.EmptyRun.selector);
        muster.pay(new string[](0), new uint128[](0), bytes32("x"));
    }

    function test_revertsWhenMoreThan50Lines() public {
        string[] memory n = new string[](51);
        uint128[] memory a = new uint128[](51);
        for (uint256 i = 0; i < 51; ++i) {
            n[i] = "a.qie";
            a[i] = 1;
        }
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.RunTooLarge.selector);
        muster.pay(n, a, bytes32("x"));
    }

    function test_revertsOnZeroAmount() public {
        mintFree("a.qie", alice);
        (string[] memory n, uint128[] memory a) = lines2("a.qie", 1, "a.qie", 0);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.ZeroAmount.selector, 1));
        muster.pay(n, a, bytes32("x"));
    }

    function test_revertsOnBadNameWithIndex() public {
        mintFree("a.qie", alice);
        seal("a.qie");
        (string[] memory n, uint128[] memory a) = lines2("a.qie", 1, "bad name", 1);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.BadName.selector, 1));
        muster.pay(n, a, bytes32("x"));
    }

    function test_revertsWithoutAllowance() public {
        mintFree("a.qie", alice);
        seal("a.qie");
        vm.prank(payer);
        usdc.approve(address(muster), 0);
        vm.prank(payer);
        vm.expectRevert();
        muster.pay(one("a.qie"), one(uint128(U)), bytes32("x"));
    }

    function test_revertsWithoutBalance() public {
        mintFree("a.qie", alice);
        seal("a.qie");
        vm.prank(payer);
        vm.expectRevert();
        muster.pay(one("a.qie"), one(uint128(2_000_000 * U)), bytes32("x"));
    }

    function test_refusesFeeOnTransferToken() public {
        FeeToken ft = new FeeToken();
        MusterPayroll m2 = new MusterPayroll(
            MusterPayroll.Deps({
                qusdc: address(ft),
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
            }),
            owner
        );
        ft.mint(payer, 100 * U);
        mintFree("a.qie", alice);
        vm.startPrank(payer);
        ft.approve(address(m2), type(uint256).max);
        m2.seal("a.qie");
        vm.expectRevert(MusterPayroll.TransferShort.selector);
        m2.pay(one("a.qie"), one(uint128(10 * U)), bytes32("x"));
        vm.stopPrank();
    }

    function test_pauseBlocksRunsButNotPreview() public {
        mintFree("a.qie", alice);
        seal("a.qie");
        vm.prank(owner);
        muster.pause();
        vm.prank(payer);
        vm.expectRevert();
        muster.pay(one("a.qie"), one(uint128(U)), bytes32("x"));
        (uint8[] memory v,) = muster.preview(payer, one("a.qie"));
        assertEq(v[0], 0);
    }

    function test_previewMatchesWhatARunDoes() public {
        (string[] memory n,) = _setup3();
        repointFree("priya.qie", attacker);
        regA.setOwner("mateo.qie", attacker);
        string[] memory q = new string[](5);
        q[0] = "tunde.qie";
        q[1] = "priya.qie";
        q[2] = "mateo.qie";
        q[3] = "nobody.qie";
        q[4] = "###";
        (uint8[] memory v, address[] memory to) = muster.preview(payer, q);
        assertEq(v[0], 0);
        assertEq(to[0], alice);
        assertEq(v[1], muster.RECORD_CHANGED());
        assertEq(to[1], attacker);
        assertEq(v[2], muster.OWNER_CHANGED());
        assertEq(v[3], muster.NOT_SEALED());
        assertEq(v[4], muster.INVALID_NAME());
        assertEq(n.length, 3);
    }

    function test_feeIsTakenOnPaidLinesOnly() public {
        mintFree("a.qie", alice);
        mintFree("b.qie", bob);
        address treasury = makeAddr("treasury");
        vm.prank(owner);
        muster.setFee(50, treasury); // 0.5%
        seal("a.qie");
        seal("b.qie");
        repointFree("b.qie", attacker);
        (string[] memory n, uint128[] memory a) = lines2("a.qie", uint128(1000 * U), "b.qie", uint128(1000 * U));
        vm.prank(payer);
        muster.pay(n, a, bytes32("fee"));
        assertEq(usdc.balanceOf(alice), 995 * U, "payee gets amount minus fee");
        assertEq(muster.feesAccrued(), 5 * U);
        assertEq(muster.totalHeld(), 1000 * U, "held line carries no fee");
        assertEq(usdc.balanceOf(address(muster)), muster.totalHeld() + muster.feesAccrued());
        muster.withdrawFees();
        assertEq(usdc.balanceOf(treasury), 5 * U);
        assertEq(usdc.balanceOf(address(muster)), muster.totalHeld());
    }

    function test_measureGasPerLine() public {
        string[] memory n = new string[](50);
        uint128[] memory a = new uint128[](50);
        for (uint256 i = 0; i < 50; ++i) {
            string memory nm = string.concat("p", vm.toString(i), ".qie");
            address w = address(uint160(0x1000 + i));
            mintFree(nm, w);
            n[i] = nm;
            a[i] = uint128(U);
        }
        vm.prank(payer);
        muster.sealBatch(n);
        uint256 g0 = gasleft();
        vm.prank(payer);
        muster.pay(n, a, bytes32("gas"));
        uint256 used = g0 - gasleft();
        emit log_named_uint("gas for 50 paid lines (mock QIE ID)", used);
        assertLt(used, 12_000_000);
    }
}
