// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";
import {QieIdLens} from "../src/lib/QieIdLens.sol";
import {NaivePayroll} from "./fixtures/NaivePayroll.sol";
import {QieMainnet} from "../script/QieMainnet.sol";
import {IQieIdRegistry, IQieIdMetadata} from "../src/interfaces/IQieId.sol";
import {IAggregatorV3, IQieDexRouter} from "../src/interfaces/IQieMarket.sol";
import {MockRegistry} from "./mocks/Mocks.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IStoreWrite {
    function addMetadata(string calldata domain, string[] calldata keys, string[] calldata values) external;
}

/// @notice Runs against a fork of the live QIE Mainnet: the real QIE ID registries and stores, the real QUSDC, the real
///         QIEDEX pool and the real oracle. Skipped unless QIE_FORK=1. Run:
///         QIE_FORK=1 forge test --match-path test/Fork.t.sol -vv
contract ForkTest is Test {
    // real names read from mainnet (third party names, never written to on mainnet: only on the local fork)
    string internal constant FREE_NAME = "yvsfi03592.qie";
    address internal constant FREE_OWNER = 0x36c7C5cce2428832dDf38924551eEf23D3e5FeC0;
    string internal constant PAID_NAME = "zwllk0896.qie";
    address internal constant PAID_OWNER = 0xd4663B62b933d7e2E6670C435fe0Ac5f6764b105;

    MusterPayroll internal muster;
    NaivePayroll internal naive;
    IERC20 internal qusdc = IERC20(QieMainnet.QUSDC);
    address internal payer = makeAddr("payer");
    address internal attacker = makeAddr("attacker");
    bool internal on;

    function setUp() public {
        on = vm.envOr("QIE_FORK", uint256(0)) == 1;
        if (!on) return;
        vm.createSelectFork(vm.envOr("QIE_FORK_RPC", string("https://rpc1mainnet.qie.digital")));
        muster = new MusterPayroll(QieMainnet.deps(), address(this));
        naive = new NaivePayroll(
            QieMainnet.QUSDC,
            QieMainnet.REGISTRY_PAID,
            QieMainnet.REGISTRY_FREE,
            QieMainnet.STORE_PAID,
            QieMainnet.STORE_FREE,
            QieMainnet.REVERSE
        );
        deal(QieMainnet.QUSDC, payer, 1_000 * 1e6);
        vm.startPrank(payer);
        qusdc.approve(address(muster), type(uint256).max);
        qusdc.approve(address(naive), type(uint256).max);
        vm.stopPrank();
    }

    modifier forkOnly() {
        if (!on) return;
        _;
    }

    function _repointFree(address to) internal {
        string[] memory k = new string[](1);
        string[] memory v = new string[](1);
        k[0] = "evm";
        v[0] = vm.toString(to);
        vm.prank(FREE_OWNER);
        IStoreWrite(QieMainnet.STORE_FREE).addMetadata(FREE_NAME, k, v);
    }

    mapping(address => uint256) internal _snap;

    function qusdcBefore(address a) internal returns (uint256) {
        if (_snap[a] == 0) _snap[a] = qusdc.balanceOf(a) + 1;
        return _snap[a] - 1;
    }

    function _one(string memory n) internal pure returns (string[] memory a) {
        a = new string[](1);
        a[0] = n;
    }

    function _amt(uint128 x) internal pure returns (uint128[] memory a) {
        a = new uint128[](1);
        a[0] = x;
    }

    // ---------------------------------------------------------------- reads

    function test_fork_readsRealFreeAndPaidNames() public forkOnly {
        (bool v1,, QieIdLens.NameState memory f, address fcur, bool fsplit,) = muster.previewName(FREE_NAME);
        assertTrue(v1);
        assertTrue(f.found);
        assertEq(f.registry, QieIdLens.REG_FREE);
        assertEq(f.owner, FREE_OWNER);
        assertEq(f.payTo, FREE_OWNER);
        assertEq(fcur, FREE_OWNER, "currency record agrees");
        assertFalse(fsplit);

        (,, QieIdLens.NameState memory p,,,) = muster.previewName(PAID_NAME);
        assertEq(p.registry, QieIdLens.REG_PAID);
        assertEq(p.owner, PAID_OWNER);
        assertEq(p.payTo, PAID_OWNER);
    }

    function test_fork_unknownNameIsNotSealable() public forkOnly {
        vm.prank(payer);
        vm.expectRevert();
        muster.seal("zzz-no-such-name-9f3a1.qie");
    }

    function test_fork_stateOfAnEmptyPaidNameHolds() public forkOnly {
        // a real paid name with only the mint time currency record resolves through the currency path
        (,, QieIdLens.NameState memory s,,,) = muster.previewName("toyoutr.qie");
        assertTrue(s.found);
        assertEq(s.source & 0x0f, QieIdLens.REC_QIE_CURRENCY);
        assertEq(s.payTo, s.owner);
    }

    // ----------------------------------------------------------------- pay

    function test_fork_paysRealOwnersInRealQusdc() public forkOnly {
        string[] memory n = new string[](2);
        n[0] = FREE_NAME;
        n[1] = PAID_NAME;
        uint128[] memory a = new uint128[](2);
        a[0] = 10_000;
        a[1] = 10_000;
        uint256 f0 = qusdc.balanceOf(FREE_OWNER);
        uint256 p0 = qusdc.balanceOf(PAID_OWNER);
        vm.startPrank(payer);
        muster.sealBatch(n);
        muster.pay(n, a, bytes32("fork"));
        vm.stopPrank();
        assertEq(qusdc.balanceOf(FREE_OWNER) - f0, 10_000);
        assertEq(qusdc.balanceOf(PAID_OWNER) - p0, 10_000);
        assertEq(qusdc.balanceOf(address(muster)), 0);
    }

    function test_fork_ownerRepointsRealRecordAndPayIsHeld() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        _repointFree(attacker); // the real name owner calls the real store
        (,, QieIdLens.NameState memory live,,,) = muster.previewName(FREE_NAME);
        assertEq(live.payTo, attacker);
        vm.prank(payer);
        muster.pay(_one(FREE_NAME), _amt(10_000), bytes32("fork"));
        assertEq(qusdc.balanceOf(attacker), 0, "nothing sent to the new address");
        assertEq(muster.totalHeld(), 10_000);
        assertEq(muster.holdOf(1).reason, muster.RECORD_CHANGED());
        // the sealed wallet countersigns and the pay is released to the new address
        vm.prank(FREE_OWNER);
        muster.countersign(1, FREE_NAME);
        assertEq(qusdc.balanceOf(attacker), 10_000);
    }

    function test_fork_cancelAndReconfirmOnRealNames() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        _repointFree(attacker);
        vm.startPrank(payer);
        muster.pay(_one(FREE_NAME), _amt(10_000), bytes32("a"));
        muster.pay(_one(FREE_NAME), _amt(20_000), bytes32("b"));
        vm.expectRevert();
        muster.reconfirm(1, FREE_NAME, attacker); // inside cooling
        uint256 before = qusdc.balanceOf(payer);
        muster.cancel(1);
        assertEq(qusdc.balanceOf(payer) - before, 10_000, "refunded exactly");
        vm.warp(block.timestamp + 24 hours);
        muster.reconfirm(2, FREE_NAME, attacker);
        vm.stopPrank();
        assertEq(qusdc.balanceOf(attacker), 20_000);
    }

    function test_fork_countersignByWrongWalletReverts() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        _repointFree(attacker);
        vm.prank(payer);
        muster.pay(_one(FREE_NAME), _amt(10_000), bytes32("a"));
        vm.prank(attacker);
        vm.expectRevert(MusterPayroll.NotSealedAddress.selector);
        muster.countersign(1, FREE_NAME);
    }

    function test_fork_nameMovesAgainBeforeCountersign() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        _repointFree(attacker);
        vm.prank(payer);
        muster.pay(_one(FREE_NAME), _amt(10_000), bytes32("a"));
        _repointFree(makeAddr("third"));
        vm.prank(FREE_OWNER);
        vm.expectRevert(MusterPayroll.NameMovedAgain.selector);
        muster.countersign(1, FREE_NAME);
    }

    // ---------------------------------------------------- the counterfactual

    function test_fork_naiveContractPaysTheChangedAddress() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        _repointFree(attacker);
        vm.prank(payer);
        naive.pay(_one(FREE_NAME), _amt(10_000), bytes32("naive"));
        assertEq(qusdc.balanceOf(attacker), 10_000, "naive pays whoever the name points to now");
        vm.prank(payer);
        muster.pay(_one(FREE_NAME), _amt(10_000), bytes32("muster"));
        assertEq(qusdc.balanceOf(attacker), 10_000, "muster did not add to it");
        assertEq(muster.totalHeld(), 10_000);
    }

    // -------------------------------------------------------------- expiry

    function test_fork_freeNameExpiresAfterFiveYearsButPaidNameDoesNot() public forkOnly {
        string[] memory n = new string[](2);
        n[0] = FREE_NAME;
        n[1] = PAID_NAME;
        vm.prank(payer);
        muster.sealBatch(n);
        vm.warp(block.timestamp + 5 * 365 days + 2 days);
        uint128[] memory a = new uint128[](2);
        a[0] = 10_000;
        a[1] = 10_000;
        uint256 p0 = qusdc.balanceOf(PAID_OWNER);
        vm.prank(payer);
        muster.pay(n, a, bytes32("late"));
        assertEq(muster.holdOf(1).reason, muster.UNRESOLVED(), "expired free name is held");
        assertEq(muster.holdOf(1).observedPayTo, address(0));
        assertEq(qusdc.balanceOf(PAID_OWNER) - p0, 10_000, "paid names do not expire");
    }

    // -------------------------------------------------- owner change (etched)

    /// @dev QIE ID has no transfer, and the burn call is closed to everyone we can impersonate. So an owner change is
    ///      modelled by replacing the registry's code with a settable registry. Labelled as a model in PROOF.md.
    function test_fork_ownerChangeModelledByEtchedRegistry() public forkOnly {
        qusdcBefore(FREE_OWNER);
        vm.prank(payer);
        muster.seal(FREE_NAME);
        // keep the real token id, so the real store still holds the previous owner's record
        (bytes32 node,) = IQieIdRegistry(QieMainnet.REGISTRY_FREE).resolver(FREE_NAME);
        MockRegistry m = new MockRegistry();
        vm.etch(QieMainnet.REGISTRY_FREE, address(m).code);
        MockRegistry(QieMainnet.REGISTRY_FREE).setOwner(FREE_NAME, attacker);
        MockRegistry(QieMainnet.REGISTRY_FREE).setNode(FREE_NAME, node);
        // the new owner inherits the old record, which points at the old owner. Pay by name would go to the old owner.
        vm.prank(payer);
        muster.pay(_one(FREE_NAME), _amt(10_000), bytes32("x"));
        assertEq(muster.holdOf(1).reason, muster.OWNER_CHANGED());
        assertEq(muster.holdOf(1).observedOwner, attacker);
        assertEq(qusdc.balanceOf(FREE_OWNER), qusdcBefore(FREE_OWNER), "the old owner is not paid either");
        assertEq(qusdc.balanceOf(attacker), 0);
    }

    // ------------------------------------------------------- QIE funded run

    function test_fork_qieFundedRunFollowsTheOracleRule() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        IAggregatorV3 oracle = IAggregatorV3(QieMainnet.ORACLE_QIE_USD);
        (, int256 answer,, uint256 updatedAt,) = oracle.latestRoundData();
        uint256 age = block.timestamp - updatedAt;
        address[] memory path = new address[](2);
        path[0] = QieMainnet.WQIE;
        path[1] = QieMainnet.QUSDC;
        uint256 total = 100_000; // 0.1 QUSDC
        uint256 quoted = IQieDexRouter(QieMainnet.ROUTER).getAmountsIn(total, path)[0];
        uint256 fair = (total * 1e20 + uint256(answer) - 1) / uint256(answer);
        uint256 bound = (fair * 10_300 + 9_999) / 10_000;
        emit log_named_uint("oracle age seconds", age);
        emit log_named_uint("DEX quote (wei QIE)", quoted);
        emit log_named_uint("oracle bound (wei QIE)", bound);

        vm.deal(payer, 100 ether);
        uint256 o0 = qusdc.balanceOf(FREE_OWNER);
        vm.prank(payer);
        if (age > 12 hours) {
            vm.expectRevert(abi.encodeWithSelector(MusterPayroll.StalePrice.selector, age));
        } else if (quoted > bound) {
            vm.expectRevert(abi.encodeWithSelector(MusterPayroll.PriceAboveBound.selector, quoted, bound));
        }
        muster.payWithQie{value: quoted * 2}(
            _one(FREE_NAME), _amt(uint128(total)), bytes32("qie"), quoted * 2, block.timestamp + 1 hours
        );
        if (age <= 12 hours && quoted <= bound) {
            assertEq(qusdc.balanceOf(FREE_OWNER) - o0, total, "paid from a real QIEDEX swap");
            assertEq(address(muster).balance, 0);
        }
    }

    function test_fork_staleOracleIsRefused() public forkOnly {
        vm.prank(payer);
        muster.seal(FREE_NAME);
        vm.warp(block.timestamp + 13 hours + 1);
        vm.deal(payer, 100 ether);
        vm.prank(payer);
        vm.expectRevert();
        muster.payWithQie{value: 50 ether}(
            _one(FREE_NAME), _amt(100_000), bytes32("qie"), 50 ether, block.timestamp + 1 hours
        );
    }

    // ---------------------------------------------------- reverse is a claim

    function test_fork_reverseResolverCannotBeFooledByAWalletThatOwnsNothing() public forkOnly {
        assertEq(muster.reverseClaim(attacker), "", "an outsider has no reverse name");
        // and for a free name owner there is none either: free names have no reverse record
        assertEq(muster.reverseClaim(FREE_OWNER), "");
    }
}
