// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";

contract MusterQieTest is Base {
    function _lines() internal returns (string[] memory n, uint128[] memory a) {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        n = one("tunde.qie");
        a = one(uint128(10 * U));
    }

    // MockRouter: 6.3 QIE per QUSDC. Oracle $0.16 means fair 6.25 QIE per QUSDC. 3% bound is 6.4375.

    function test_fundsARunFromQieAndRefundsChange() public {
        (string[] memory n, uint128[] memory a) = _lines();
        uint256 before = payer.balance;
        vm.prank(payer);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
        assertEq(usdc.balanceOf(alice), 10 * U);
        assertEq(before - payer.balance, 63 ether, "only the quote is spent");
        assertEq(address(muster).balance, 0);
        assertEq(usdc.balanceOf(address(muster)), 0);
    }

    function test_swapAboveOracleBoundRefused() public {
        (string[] memory n, uint128[] memory a) = _lines();
        router.setRate(6.5 ether); // above 6.4375
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.PriceAboveBound.selector, 65 ether, 64.375 ether));
        muster.payWithQie{value: 100 ether}(n, a, bytes32("q"), 100 ether, block.timestamp + 1 hours);
    }

    function test_swapExactlyAtBoundIsAllowed() public {
        (string[] memory n, uint128[] memory a) = _lines();
        router.setRate(6.4375 ether);
        vm.prank(payer);
        muster.payWithQie{value: 100 ether}(n, a, bytes32("q"), 100 ether, block.timestamp + 1 hours);
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_stalePriceRefused() public {
        (string[] memory n, uint128[] memory a) = _lines();
        oracle.set(16_000_000, block.timestamp - 13 hours);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.StalePrice.selector, 13 hours));
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
    }

    function test_priceJustInsideAgeLimitAllowed() public {
        (string[] memory n, uint128[] memory a) = _lines();
        oracle.set(16_000_000, block.timestamp - 12 hours);
        vm.prank(payer);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
        assertEq(usdc.balanceOf(alice), 10 * U);
    }

    function test_nonPositivePriceRefused() public {
        (string[] memory n, uint128[] memory a) = _lines();
        oracle.set(0, block.timestamp);
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.BadPrice.selector);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
        oracle.set(-5, block.timestamp);
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.BadPrice.selector);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
    }

    function test_userCapRefused() public {
        (string[] memory n, uint128[] memory a) = _lines();
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.QieInTooHigh.selector, 63 ether, 60 ether));
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 60 ether, block.timestamp + 1 hours);
    }

    function test_valueTooLowRefused() public {
        (string[] memory n, uint128[] memory a) = _lines();
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.ValueTooLow.selector, 63 ether, 50 ether));
        muster.payWithQie{value: 50 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
    }

    function test_heldLinesFromAQieRunAreEscrowedInQusdc() public {
        (string[] memory n, uint128[] memory a) = _lines();
        repointFree("tunde.qie", attacker);
        vm.prank(payer);
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
        assertEq(muster.totalHeld(), 10 * U);
        assertEq(usdc.balanceOf(address(muster)), 10 * U);
        assertEq(usdc.balanceOf(attacker), 0);
    }

    function test_payoutsNeverReadTheOracle() public {
        (string[] memory n, uint128[] memory a) = _lines();
        oracle.set(0, 0); // broken feed
        vm.prank(payer);
        muster.pay(n, a, bytes32("q")); // still pays
        assertEq(usdc.balanceOf(alice), 10 * U);
        repointFree("tunde.qie", bob);
        runOne("tunde.qie", uint128(5 * U));
        vm.prank(alice);
        muster.countersign(1, "tunde.qie"); // release and refund also work
        assertEq(usdc.balanceOf(bob), 5 * U);
    }

    function test_plainQieTransferRejected() public {
        vm.prank(payer);
        (bool ok,) = address(muster).call{value: 1 ether}("");
        assertFalse(ok);
    }

    function test_pausedBlocksQieRuns() public {
        (string[] memory n, uint128[] memory a) = _lines();
        vm.prank(owner);
        muster.pause();
        vm.prank(payer);
        vm.expectRevert();
        muster.payWithQie{value: 70 ether}(n, a, bytes32("q"), 70 ether, block.timestamp + 1 hours);
    }
}
