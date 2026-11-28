// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IQieIdRegistry, IQieIdMetadata, IQieIdReverse} from "../../src/interfaces/IQieId.sol";
import {QieIdLens} from "../../src/lib/QieIdLens.sol";
import {QieName} from "../../src/lib/QieName.sol";

/// @title NaivePayroll
/// @notice COUNTERFACTUAL FIXTURE. Do not use. It pays whatever address a name points to at the moment of the call,
///         with no memory of what the payer confirmed. It reads QIE ID with the same lens Muster uses, so the only
///         difference between the two contracts is the seal. Muster's proof runs both on the same scenarios.
contract NaivePayroll {
    using SafeERC20 for IERC20;

    IERC20 public immutable qusdc;
    IQieIdRegistry public immutable regPaid;
    IQieIdRegistry public immutable regFree;
    IQieIdMetadata public immutable storePaid;
    IQieIdMetadata public immutable storeFree;
    IQieIdReverse public immutable reverseResolver;

    event Paid(address indexed payer, bytes32 indexed runRef, string name, address to, uint256 amount);

    error BadName(uint256 index);
    error NoAddress(string name);
    error LengthMismatch();

    constructor(address q, address ra, address rb, address sa, address sb, address rev) {
        qusdc = IERC20(q);
        regPaid = IQieIdRegistry(ra);
        regFree = IQieIdRegistry(rb);
        storePaid = IQieIdMetadata(sa);
        storeFree = IQieIdMetadata(sb);
        reverseResolver = IQieIdReverse(rev);
    }

    /// @notice Pull the total, then pay each name's current address.
    function pay(string[] calldata names, uint128[] calldata amounts, bytes32 runRef) external {
        if (names.length != amounts.length) revert LengthMismatch();
        uint256 total;
        for (uint256 i = 0; i < amounts.length; ++i) {
            total += amounts[i];
        }
        qusdc.safeTransferFrom(msg.sender, address(this), total);
        QieIdLens.Stores memory st =
            QieIdLens.Stores({regPaid: regPaid, regFree: regFree, storePaid: storePaid, storeFree: storeFree});
        for (uint256 i = 0; i < names.length; ++i) {
            (bool ok, string memory norm) = QieName.normalize(names[i]);
            if (!ok) revert BadName(i);
            QieIdLens.NameState memory s = QieIdLens.read(st, norm);
            if (s.payTo == address(0)) revert NoAddress(norm);
            qusdc.safeTransfer(s.payTo, amounts[i]);
            emit Paid(msg.sender, runRef, norm, s.payTo, amounts[i]);
        }
    }

    /// @notice A reverse-trusting check: "this address says its name is X, so it is X". Fooled by a claimed default name.
    function trustsReverse(address who, string calldata name) external view returns (bool) {
        string memory claimed = reverseResolver.resolve(who);
        return keccak256(bytes(claimed)) == keccak256(bytes(name));
    }
}
