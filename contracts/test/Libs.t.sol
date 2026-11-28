// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {AddrParse} from "../src/lib/AddrParse.sol";
import {QieName} from "../src/lib/QieName.sol";
import {QieIdLens} from "../src/lib/QieIdLens.sol";
import {IQieIdRegistry, IQieIdMetadata} from "../src/interfaces/IQieId.sol";
import {MockRegistry, MockMetadata} from "./mocks/Mocks.sol";

contract Harness {
    function parse(string memory s) external pure returns (bool, address) {
        return AddrParse.parse(s);
    }

    function isZero(string memory s) external pure returns (bool) {
        return AddrParse.isZeroString(s);
    }

    function norm(string memory s) external pure returns (bool, string memory) {
        return QieName.normalize(s);
    }

    function read(QieIdLens.Stores memory st, string memory n) external view returns (QieIdLens.NameState memory) {
        return QieIdLens.read(st, n);
    }

    function readFull(QieIdLens.Stores memory st, string memory n)
        external
        view
        returns (QieIdLens.NameState memory, address, bool)
    {
        return QieIdLens.readFull(st, n);
    }

    function rhash(QieIdLens.Stores memory st, string memory n, uint8 reg) external view returns (bytes32) {
        return QieIdLens.recordsHash(st, n, reg);
    }
}

contract AddrParseTest is Test {
    Harness h = new Harness();
    address constant A = 0xd4663B62b933d7e2E6670C435fe0Ac5f6764b105;

    function test_parsesChecksummed() public view {
        (bool ok, address a) = h.parse("0xd4663B62b933d7e2E6670C435fe0Ac5f6764b105");
        assertTrue(ok);
        assertEq(a, A);
    }

    function test_parsesLowerAndUpper() public view {
        (bool ok1, address a1) = h.parse("0xd4663b62b933d7e2e6670c435fe0ac5f6764b105");
        (bool ok2, address a2) = h.parse("0XD4663B62B933D7E2E6670C435FE0AC5F6764B105");
        assertTrue(ok1 && ok2);
        assertEq(a1, A);
        assertEq(a2, A);
    }

    function test_rejectsWrongLength() public view {
        (bool ok,) = h.parse("0xd4663b62b933d7e2e6670c435fe0ac5f6764b10");
        assertFalse(ok);
        (ok,) = h.parse("0xd4663b62b933d7e2e6670c435fe0ac5f6764b1055");
        assertFalse(ok);
        (ok,) = h.parse("");
        assertFalse(ok);
    }

    function test_rejectsMissingPrefix() public view {
        (bool ok,) = h.parse("d4663b62b933d7e2e6670c435fe0ac5f6764b105ab");
        assertFalse(ok);
        (ok,) = h.parse("1xd4663b62b933d7e2e6670c435fe0ac5f6764b105");
        assertFalse(ok);
    }

    function test_rejectsNonHex() public view {
        (bool ok,) = h.parse("0xg4663b62b933d7e2e6670c435fe0ac5f6764b105");
        assertFalse(ok);
        (ok,) = h.parse("0xd4663b62b933d7e2e6670c435fe0ac5f6764b10 ");
        assertFalse(ok);
    }

    function test_zeroAddressIsNotOk() public view {
        (bool ok, address a) = h.parse("0x0000000000000000000000000000000000000000");
        assertFalse(ok);
        assertEq(a, address(0));
        assertTrue(h.isZero("0x0000000000000000000000000000000000000000"));
        assertFalse(h.isZero("0x0000000000000000000000000000000000000001"));
        assertFalse(h.isZero("0x00"));
    }

    function testFuzz_roundTrip(address a) public view {
        vm.assume(a != address(0));
        (bool ok, address b) = h.parse(vm.toString(a));
        assertTrue(ok);
        assertEq(a, b);
    }

    function testFuzz_neverRevertsOnRandomText(string memory s) public view {
        h.parse(s); // must not revert for any input
        h.isZero(s);
    }

    function testFuzz_rejectsAnyOtherLength(bytes memory raw) public view {
        vm.assume(raw.length != 42);
        (bool ok,) = h.parse(string(raw));
        assertFalse(ok);
    }
}

contract QieNameTest is Test {
    Harness h = new Harness();

    function test_acceptsPlain() public view {
        (bool ok, string memory n) = h.norm("tunde.qie");
        assertTrue(ok);
        assertEq(n, "tunde.qie");
    }

    function test_lowerCases() public view {
        (bool ok, string memory n) = h.norm("TuNdE.QiE");
        assertTrue(ok);
        assertEq(n, "tunde.qie");
    }

    function test_digitsAndHyphen() public view {
        (bool ok, string memory n) = h.norm("a-b-9.qie");
        assertTrue(ok);
        assertEq(n, "a-b-9.qie");
    }

    function test_rejectsMissingSuffix() public view {
        (bool ok,) = h.norm("tunde");
        assertFalse(ok);
        (ok,) = h.norm("tunde.eth");
        assertFalse(ok);
        (ok,) = h.norm("tunde.qie.eth");
        assertFalse(ok);
    }

    function test_rejectsEmptyLabel() public view {
        (bool ok,) = h.norm(".qie");
        assertFalse(ok);
        (ok,) = h.norm("");
        assertFalse(ok);
    }

    function test_rejectsBadCharacters() public view {
        (bool ok,) = h.norm("tun de.qie");
        assertFalse(ok);
        (ok,) = h.norm("tun_de.qie");
        assertFalse(ok);
        (ok,) = h.norm("tun.de.qie");
        assertFalse(ok);
        (ok,) = h.norm(unicode"tünde.qie");
        assertFalse(ok);
    }

    function test_labelLengthLimit() public view {
        string memory s63 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        assertEq(bytes(s63).length, 63);
        (bool ok,) = h.norm(string.concat(s63, ".qie"));
        assertTrue(ok);
        (ok,) = h.norm(string.concat(s63, "a.qie"));
        assertFalse(ok);
    }

    function test_keyIsHashOfNormalised() public pure {
        assertEq(QieName.key("tunde.qie"), keccak256("tunde.qie"));
    }

    function testFuzz_neverReverts(string memory s) public view {
        h.norm(s);
    }

    function testFuzz_outputIsLowerCaseAndStable(string memory s) public view {
        (bool ok, string memory n) = h.norm(s);
        if (!ok) return;
        (bool ok2, string memory n2) = h.norm(n);
        assertTrue(ok2);
        assertEq(n, n2);
        bytes memory b = bytes(n);
        for (uint256 i = 0; i < b.length; ++i) {
            assertFalse(uint8(b[i]) >= 65 && uint8(b[i]) <= 90);
        }
    }
}

contract LensTest is Test {
    Harness h = new Harness();
    MockRegistry regA = new MockRegistry();
    MockRegistry regB = new MockRegistry();
    MockMetadata storeA = new MockMetadata();
    MockMetadata storeB = new MockMetadata();
    address owner1 = makeAddr("owner1");
    address other = makeAddr("other");

    function st() internal view returns (QieIdLens.Stores memory) {
        return QieIdLens.Stores({
            regPaid: IQieIdRegistry(address(regA)),
            regFree: IQieIdRegistry(address(regB)),
            storePaid: IQieIdMetadata(address(storeA)),
            storeFree: IQieIdMetadata(address(storeB))
        });
    }

    function test_unknownNameIsNotFound() public view {
        QieIdLens.NameState memory s = h.read(st(), "nobody.qie");
        assertFalse(s.found);
        assertEq(s.owner, address(0));
        assertEq(s.payTo, address(0));
        assertEq(s.registry, 0);
    }

    function test_freeNameReadsStoreB() public {
        regB.setOwner("f.qie", owner1);
        storeB.setMeta("f.qie", "evm", vm.toString(owner1));
        QieIdLens.NameState memory s = h.read(st(), "f.qie");
        assertTrue(s.found);
        assertEq(s.registry, QieIdLens.REG_FREE);
        assertEq(s.owner, owner1);
        assertEq(s.payTo, owner1);
        assertEq(s.source, (QieIdLens.REG_FREE << 4) | QieIdLens.REC_EVM);
    }

    function test_paidNameReadsStoreA() public {
        regA.setOwner("p.qie", owner1);
        storeA.setMeta("p.qie", "evm", vm.toString(owner1));
        QieIdLens.NameState memory s = h.read(st(), "p.qie");
        assertEq(s.registry, QieIdLens.REG_PAID);
        assertEq(s.payTo, owner1);
    }

    function test_registryDecidesStore() public {
        // the name is in registry A, but a record for it also sits in store B. Store B must be ignored.
        regA.setOwner("x.qie", owner1);
        storeB.setMeta("x.qie", "evm", vm.toString(other));
        storeA.setMeta("x.qie", "evm", vm.toString(owner1));
        assertEq(h.read(st(), "x.qie").payTo, owner1);
    }

    function test_priorityEvmThenQieMetaThenCurrency() public {
        regB.setOwner("n.qie", owner1);
        storeB.setCurrency("n.qie", "qie", address(0xC0FFEE));
        assertEq(h.read(st(), "n.qie").payTo, address(0xC0FFEE));
        assertEq(h.read(st(), "n.qie").source & 0x0f, QieIdLens.REC_QIE_CURRENCY);

        storeB.setMeta("n.qie", "qie", vm.toString(address(0xBEEF)));
        assertEq(h.read(st(), "n.qie").payTo, address(0xBEEF));
        assertEq(h.read(st(), "n.qie").source & 0x0f, QieIdLens.REC_QIE_META);

        storeB.setMeta("n.qie", "evm", vm.toString(address(0xE111)));
        assertEq(h.read(st(), "n.qie").payTo, address(0xE111));
        assertEq(h.read(st(), "n.qie").source & 0x0f, QieIdLens.REC_EVM);
    }

    function test_zeroAddressStringFallsThrough() public {
        regB.setOwner("z.qie", owner1);
        storeB.setMeta("z.qie", "evm", "0x0000000000000000000000000000000000000000");
        storeB.setCurrency("z.qie", "qie", owner1);
        assertEq(h.read(st(), "z.qie").payTo, owner1);
    }

    function test_malformedWinnerIsNotPaidAndDoesNotFallThrough() public {
        regB.setOwner("m.qie", owner1);
        storeB.setMeta("m.qie", "evm", "not-an-address");
        storeB.setCurrency("m.qie", "qie", owner1); // must NOT be used
        QieIdLens.NameState memory s = h.read(st(), "m.qie");
        assertTrue(s.found);
        assertTrue(s.malformed);
        assertEq(s.payTo, address(0));
    }

    function test_expiredStoreReadsAsNoRecord() public {
        regB.setOwner("e.qie", owner1);
        storeB.setMeta("e.qie", "evm", vm.toString(owner1));
        storeB.setExpired("e.qie", true);
        QieIdLens.NameState memory s = h.read(st(), "e.qie");
        assertTrue(s.found);
        assertEq(s.payTo, address(0));
        assertEq(s.owner, owner1);
    }

    function test_storeThatAlwaysRevertsNeverBubbles() public {
        regB.setOwner("r.qie", owner1);
        storeB.setRevertAll(true);
        QieIdLens.NameState memory s = h.read(st(), "r.qie");
        assertTrue(s.found);
        assertEq(s.payTo, address(0));
    }

    function test_registryThatRevertsReadsAsNotFound() public {
        regA.setRevert(true);
        regB.setRevert(true);
        assertFalse(h.read(st(), "any.qie").found);
    }

    function test_registryShortReturnIsNotFound() public {
        regA.setShortReturn(true);
        regB.setShortReturn(true);
        assertFalse(h.read(st(), "any.qie").found);
    }

    function test_oversizedRecordIsMalformed() public {
        regB.setOwner("big.qie", owner1);
        bytes memory raw = abi.encode(uint256(32), uint256(500), new bytes(512));
        storeB.setRawMeta(raw);
        QieIdLens.NameState memory s = h.read(st(), "big.qie");
        assertTrue(s.malformed);
        assertEq(s.payTo, address(0));
    }

    function test_badOffsetIsMalformedNotRevert() public {
        regB.setOwner("off.qie", owner1);
        storeB.setRawMeta(abi.encode(uint256(9999), uint256(1)));
        QieIdLens.NameState memory s = h.read(st(), "off.qie");
        assertTrue(s.malformed);
    }

    function test_lengthBeyondDataIsMalformed() public {
        regB.setOwner("len.qie", owner1);
        storeB.setRawMeta(abi.encode(uint256(32), uint256(100)));
        assertTrue(h.read(st(), "len.qie").malformed);
    }

    function test_currencyReturnDirtyHighBitsIsIgnored() public {
        regB.setOwner("d.qie", owner1);
        storeB.setRawCur(abi.encode(uint256(type(uint256).max)));
        QieIdLens.NameState memory s = h.read(st(), "d.qie");
        assertEq(s.payTo, address(0));
    }

    function test_splitIsReported() public {
        regB.setOwner("s.qie", owner1);
        storeB.setMeta("s.qie", "evm", vm.toString(address(0xAAAA)));
        storeB.setCurrency("s.qie", "qie", address(0xBBBB));
        (QieIdLens.NameState memory s, address cur, bool split) = h.readFull(st(), "s.qie");
        assertEq(s.payTo, address(0xAAAA));
        assertEq(cur, address(0xBBBB));
        assertTrue(split);
    }

    function test_noSplitWhenEqual() public {
        regB.setOwner("q.qie", owner1);
        storeB.setMeta("q.qie", "evm", vm.toString(owner1));
        storeB.setCurrency("q.qie", "qie", owner1);
        (,, bool split) = h.readFull(st(), "q.qie");
        assertFalse(split);
    }

    function test_recordsHashChangesWithOtherChainRecords() public {
        regB.setOwner("h.qie", owner1);
        bytes32 h0 = h.rhash(st(), "h.qie", QieIdLens.REG_FREE);
        storeB.setMeta("h.qie", "solana", "So11111111111111111111111111111111111111112");
        bytes32 h1 = h.rhash(st(), "h.qie", QieIdLens.REG_FREE);
        assertTrue(h0 != h1);
        storeB.setMeta("h.qie", "solana", "So11111111111111111111111111111111111111113");
        assertTrue(h1 != h.rhash(st(), "h.qie", QieIdLens.REG_FREE));
        assertEq(h.rhash(st(), "h.qie", QieIdLens.REG_NONE), bytes32(0));
    }

    function testFuzz_lensNeverRevertsOnRawRecords(bytes memory raw, bytes memory rawCur) public {
        regB.setOwner("fz.qie", owner1);
        storeB.setRawMeta(raw);
        storeB.setRawCur(rawCur);
        h.read(st(), "fz.qie");
        h.readFull(st(), "fz.qie");
    }
}
