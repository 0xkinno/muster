// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {JudgePayday} from "../src/JudgePayday.sol";
import {MockQusdc, MockRegistry, MockMetadata} from "./mocks/Mocks.sol";

contract JudgePaydayTest is Test {
    MockQusdc usdc;
    MockRegistry regA;
    MockRegistry regB;
    MockMetadata storeA;
    MockMetadata storeB;
    JudgePayday pd;
    address owner = makeAddr("owner");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    function setUp() public {
        usdc = new MockQusdc();
        regA = new MockRegistry();
        regB = new MockRegistry();
        storeA = new MockMetadata();
        storeB = new MockMetadata();
        pd = new JudgePayday(address(usdc), address(regA), address(regB), address(storeA), address(storeB), owner);
        usdc.mint(address(pd), 1_000_000);
        regB.setOwner("alice.qie", alice);
        storeB.setMeta("alice.qie", "evm", vm.toString(alice));
        regA.setOwner("bob.qie", bob);
        storeA.setCurrency("bob.qie", "qie", bob);
    }

    function test_paysTheAddressTheNameShows() public {
        pd.claim("alice.qie");
        assertEq(usdc.balanceOf(alice), 10_000);
        assertEq(pd.claims(), 1);
        assertEq(pd.claimsLeft(), 24);
    }

    function test_worksForPaidNamesThroughTheCurrencyRecord() public {
        pd.claim("bob.qie");
        assertEq(usdc.balanceOf(bob), 10_000);
    }

    function test_anyoneCanSubmitButTheOwnerOfTheNameReceives() public {
        vm.prank(makeAddr("relayer"));
        pd.claim("Alice.QIE");
        assertEq(usdc.balanceOf(alice), 10_000);
        assertEq(usdc.balanceOf(makeAddr("relayer")), 0);
    }

    function test_oneClaimPerNameAnyCase() public {
        pd.claim("alice.qie");
        vm.expectRevert(JudgePayday.AlreadyClaimed.selector);
        pd.claim("ALICE.qie");
    }

    function test_followsTheNameWhenItMoves() public {
        storeB.setMeta("alice.qie", "evm", vm.toString(bob));
        pd.claim("alice.qie");
        assertEq(usdc.balanceOf(bob), 10_000);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_refusesUnknownAndBadNames() public {
        vm.expectRevert(abi.encodeWithSelector(JudgePayday.NameNotResolvable.selector, "ghost.qie"));
        pd.claim("ghost.qie");
        vm.expectRevert(JudgePayday.BadName.selector);
        pd.claim("not a name");
    }

    function test_refusesAnExpiredNameWithoutPaying() public {
        storeB.setExpired("alice.qie", true);
        vm.expectRevert(abi.encodeWithSelector(JudgePayday.NameNotResolvable.selector, "alice.qie"));
        pd.claim("alice.qie");
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_hardCapOf25Claims() public {
        for (uint256 i = 0; i < 25; ++i) {
            string memory n = string.concat("p", vm.toString(i), ".qie");
            address w = address(uint160(0x5000 + i));
            regB.setOwner(n, w);
            storeB.setMeta(n, "evm", vm.toString(w));
            pd.claim(n);
        }
        regB.setOwner("late.qie", alice);
        storeB.setMeta("late.qie", "evm", vm.toString(alice));
        vm.expectRevert(JudgePayday.NoClaimsLeft.selector);
        pd.claim("late.qie");
        assertEq(usdc.balanceOf(address(pd)), 1_000_000 - 250_000, "at most 0.25 QUSDC ever leaves");
    }

    function test_onlyTheOwnerSweeps() public {
        vm.expectRevert(JudgePayday.NotOwner.selector);
        pd.sweep();
        vm.prank(owner);
        pd.sweep();
        assertEq(usdc.balanceOf(owner), 1_000_000);
        assertEq(usdc.balanceOf(address(pd)), 0);
    }

    function test_emptyFloatReverts() public {
        vm.prank(owner);
        pd.sweep();
        vm.expectRevert();
        pd.claim("alice.qie");
    }
}
