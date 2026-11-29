// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IQieIdRegistry, IQieIdMetadata} from "./interfaces/IQieId.sol";
import {QieIdLens} from "./lib/QieIdLens.sol";
import {QieName} from "./lib/QieName.sol";

/// @title JudgePayday
/// @notice A small, capped demo float. Anyone can ask it to pay 0.01 QUSDC to a `.qie` name, once per name. It pays the
///         address QIE ID shows for that name right now, so the person who owns the name is the one who receives it.
/// @dev Hard caps: 0.01 QUSDC per claim, 25 claims in total, so at most 0.25 QUSDC ever leaves. Permissionless, so a
///      relayer that holds only gas can submit claims for people who have no QIE yet. The owner can take back what is
///      left. This is a demo float, labelled as such in the app. It is not part of payroll.
contract JudgePayday is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant AMOUNT = 10_000; // 0.01 QUSDC
    uint16 public constant MAX_CLAIMS = 25;

    IERC20 public immutable qusdc;
    IQieIdRegistry public immutable regPaid;
    IQieIdRegistry public immutable regFree;
    IQieIdMetadata public immutable storePaid;
    IQieIdMetadata public immutable storeFree;
    address public immutable owner;

    uint16 public claims;
    mapping(bytes32 nameKey => bool) public claimed;

    event Claimed(bytes32 indexed nameKey, string name, address indexed to, uint256 amount);
    event Swept(address indexed to, uint256 amount);

    error BadName();
    error AlreadyClaimed();
    error NoClaimsLeft();
    error NameNotResolvable(string name);
    error NotOwner();

    constructor(address q, address ra, address rb, address sa, address sb, address owner_) {
        qusdc = IERC20(q);
        regPaid = IQieIdRegistry(ra);
        regFree = IQieIdRegistry(rb);
        storePaid = IQieIdMetadata(sa);
        storeFree = IQieIdMetadata(sb);
        owner = owner_;
    }

    /// @notice Pay 0.01 QUSDC to the address a name shows now. One claim per name, 25 in total.
    function claim(string calldata name) external nonReentrant {
        (bool ok, string memory norm) = QieName.normalize(name);
        if (!ok) revert BadName();
        bytes32 key = QieName.key(norm);
        if (claimed[key]) revert AlreadyClaimed();
        if (claims >= MAX_CLAIMS) revert NoClaimsLeft();
        QieIdLens.NameState memory s = QieIdLens.read(
            QieIdLens.Stores({regPaid: regPaid, regFree: regFree, storePaid: storePaid, storeFree: storeFree}), norm
        );
        if (!s.found || s.payTo == address(0)) revert NameNotResolvable(norm);
        claimed[key] = true;
        ++claims;
        qusdc.safeTransfer(s.payTo, AMOUNT);
        emit Claimed(key, norm, s.payTo, AMOUNT);
    }

    function claimsLeft() external view returns (uint256) {
        return MAX_CLAIMS - claims;
    }

    /// @notice The owner takes back whatever float is left.
    function sweep() external {
        if (msg.sender != owner) revert NotOwner();
        uint256 bal = qusdc.balanceOf(address(this));
        qusdc.safeTransfer(owner, bal);
        emit Swept(owner, bal);
    }
}
