// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";
import {QieIdLens} from "../src/lib/QieIdLens.sol";
import {MockQusdc, MockRegistry, MockMetadata, MockReverse, MockOracle, MockRouter} from "./mocks/Mocks.sol";

/// @dev Shared set-up: mocks of QIE ID, QUSDC, QIEDEX and the oracle, and a deployed MusterPayroll.
abstract contract Base is Test {
    uint256 internal constant U = 1e6; // 1 QUSDC

    MockQusdc internal usdc;
    MockRegistry internal regA; // paid names
    MockRegistry internal regB; // free names
    MockMetadata internal storeA; // paid store
    MockMetadata internal storeB; // free store
    MockReverse internal reverse;
    MockOracle internal oracle;
    MockRouter internal router;
    MusterPayroll internal muster;

    address internal owner = makeAddr("owner");
    address internal payer = makeAddr("payer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal attacker = makeAddr("attacker");
    address internal wqie = makeAddr("wqie");

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        usdc = new MockQusdc();
        regA = new MockRegistry();
        regB = new MockRegistry();
        storeA = new MockMetadata();
        storeB = new MockMetadata();
        regA.setMetadataAddress(address(storeA));
        regB.setMetadataAddress(address(storeB));
        reverse = new MockReverse();
        oracle = new MockOracle();
        router = new MockRouter(wqie, usdc);
        muster = new MusterPayroll(
            MusterPayroll.Deps({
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
            }),
            owner
        );
        usdc.mint(payer, 1_000_000 * U);
        vm.prank(payer);
        usdc.approve(address(muster), type(uint256).max);
        vm.deal(payer, 1_000 ether);
    }

    // ------------------------------------------------------------- helpers

    /// @dev A free name: held by registry B, record in store B, like a name minted for a person.
    function mintFree(string memory name, address who) internal {
        regB.setOwner(name, who);
        storeB.setMeta(name, "evm", _hex(who));
        storeB.setCurrency(name, "qie", who);
    }

    /// @dev A paid name: held by registry A, record in store A.
    function mintPaid(string memory name, address who) internal {
        regA.setOwner(name, who);
        storeA.setMeta(name, "evm", _hex(who));
        storeA.setCurrency(name, "qie", who);
    }

    /// @dev The name owner repoints the evm record (free name).
    function repointFree(string memory name, address to) internal {
        storeB.setMeta(name, "evm", _hex(to));
    }

    function repointPaid(string memory name, address to) internal {
        storeA.setMeta(name, "evm", _hex(to));
    }

    function _hex(address a) internal pure returns (string memory) {
        return vm.toString(a); // checksummed lower/upper mix, 0x + 40 hex
    }

    /// @dev Test hook for the invariant handler: set what QIE ID says about a free name.
    function setChain(string memory n, address o, address p) external virtual {
        regB.setOwner(n, o);
        storeB.setMeta(n, "evm", p == address(0) ? "" : vm.toString(p));
    }

    function seal(string memory name) internal {
        vm.prank(payer);
        muster.seal(name);
    }

    function one(string memory name) internal pure returns (string[] memory a) {
        a = new string[](1);
        a[0] = name;
    }

    function one(uint128 amount) internal pure returns (uint128[] memory a) {
        a = new uint128[](1);
        a[0] = amount;
    }

    function lines2(string memory n1, uint128 a1, string memory n2, uint128 a2)
        internal
        pure
        returns (string[] memory names, uint128[] memory amounts)
    {
        names = new string[](2);
        amounts = new uint128[](2);
        names[0] = n1;
        names[1] = n2;
        amounts[0] = a1;
        amounts[1] = a2;
    }

    function runOne(string memory name, uint128 amount) internal {
        vm.prank(payer);
        muster.pay(one(name), one(amount), bytes32("run"));
    }

    function hold(uint256 id) internal view returns (MusterPayroll.Hold memory) {
        return muster.holdOf(id);
    }
}
