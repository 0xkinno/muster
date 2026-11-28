// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Base} from "./Base.t.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";
import {QieIdLens} from "../src/lib/QieIdLens.sol";

contract MusterSealTest is Base {
    function test_sealStoresWhatQieIdSays() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        MusterPayroll.Seal memory s = muster.sealOf(payer, "tunde.qie");
        assertEq(s.owner, alice);
        assertEq(s.payTo, alice);
        assertEq(s.sealedAt, block.timestamp);
        assertEq(s.source, (QieIdLens.REG_FREE << 4) | QieIdLens.REC_EVM);
    }

    function test_sealEmitsSealed() public {
        mintFree("tunde.qie", alice);
        vm.expectEmit(true, true, false, false);
        emit MusterPayroll.Sealed(payer, keccak256("tunde.qie"), "tunde.qie", alice, alice, 0, bytes32(0));
        seal("tunde.qie");
    }

    function test_sealNormalisesCase() public {
        mintFree("tunde.qie", alice);
        seal("TUNDE.Qie");
        assertEq(muster.sealOf(payer, "tunde.qie").payTo, alice);
    }

    function test_sealPaidName() public {
        mintPaid("priya.qie", bob);
        seal("priya.qie");
        MusterPayroll.Seal memory s = muster.sealOf(payer, "priya.qie");
        assertEq(s.payTo, bob);
        assertEq(s.source >> 4, QieIdLens.REG_PAID);
    }

    function test_sealRevertsOnBadName() public {
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.BadName.selector, 0));
        muster.seal("not a name");
    }

    function test_sealRevertsWhenNameUnknown() public {
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.NameNotResolvable.selector, "ghost.qie"));
        muster.seal("ghost.qie");
    }

    function test_sealRevertsWhenNameHasNoRecord() public {
        regB.setOwner("empty.qie", alice);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.NameNotResolvable.selector, "empty.qie"));
        muster.seal("empty.qie");
    }

    function test_sealRevertsWhenExpired() public {
        mintFree("old.qie", alice);
        storeB.setExpired("old.qie", true);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.NameNotResolvable.selector, "old.qie"));
        muster.seal("old.qie");
    }

    function test_sealRevertsWhenRecordMalformed() public {
        mintFree("bad.qie", alice);
        storeB.setMeta("bad.qie", "evm", "0x1234");
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.NameNotResolvable.selector, "bad.qie"));
        muster.seal("bad.qie");
    }

    function test_sealBatch() public {
        mintFree("a.qie", alice);
        mintFree("b.qie", bob);
        mintPaid("c.qie", carol);
        string[] memory n = new string[](3);
        n[0] = "a.qie";
        n[1] = "b.qie";
        n[2] = "c.qie";
        vm.prank(payer);
        muster.sealBatch(n);
        assertEq(muster.sealOf(payer, "a.qie").payTo, alice);
        assertEq(muster.sealOf(payer, "b.qie").payTo, bob);
        assertEq(muster.sealOf(payer, "c.qie").payTo, carol);
    }

    function test_sealBatchRevertsAtomically() public {
        mintFree("a.qie", alice);
        string[] memory n = new string[](2);
        n[0] = "a.qie";
        n[1] = "ghost.qie";
        vm.prank(payer);
        vm.expectRevert();
        muster.sealBatch(n);
        assertEq(muster.sealOf(payer, "a.qie").sealedAt, 0);
    }

    function test_sealBatchEmptyAndTooLarge() public {
        string[] memory none = new string[](0);
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.EmptyRun.selector);
        muster.sealBatch(none);
        string[] memory big = new string[](51);
        vm.prank(payer);
        vm.expectRevert(MusterPayroll.RunTooLarge.selector);
        muster.sealBatch(big);
    }

    function test_sealIsPerPayer() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        assertEq(muster.sealOf(bob, "tunde.qie").sealedAt, 0);
    }

    function test_resealOverwritesAfterRepoint() public {
        mintFree("tunde.qie", alice);
        seal("tunde.qie");
        repointFree("tunde.qie", bob);
        seal("tunde.qie");
        assertEq(muster.sealOf(payer, "tunde.qie").payTo, bob);
    }

    function test_sealBlockedWhenPaused() public {
        mintFree("tunde.qie", alice);
        vm.prank(owner);
        muster.pause();
        vm.prank(payer);
        vm.expectRevert();
        muster.seal("tunde.qie");
    }

    function test_sealOfBadNameReverts() public {
        vm.expectRevert(abi.encodeWithSelector(MusterPayroll.BadName.selector, 0));
        muster.sealOf(payer, "nope");
    }

    function test_previewNameReportsStateAndSplit() public {
        mintFree("tunde.qie", alice);
        storeB.setCurrency("tunde.qie", "qie", bob); // QIE's readers would disagree
        (bool valid, string memory norm, QieIdLens.NameState memory s, address cur, bool split,) =
            muster.previewName("Tunde.QIE");
        assertTrue(valid);
        assertEq(norm, "tunde.qie");
        assertEq(s.payTo, alice);
        assertEq(cur, bob);
        assertTrue(split);
    }

    function test_previewNameInvalid() public view {
        (bool valid,,,,,) = muster.previewName("???");
        assertFalse(valid);
    }

    function test_sealRecordsOtherChainHash() public {
        mintFree("tunde.qie", alice);
        storeB.setMeta("tunde.qie", "solana", "So11111111111111111111111111111111111111112");
        seal("tunde.qie");
        assertTrue(muster.sealOf(payer, "tunde.qie").recordsHash != bytes32(0));
    }
}
