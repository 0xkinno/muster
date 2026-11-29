// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IQieIdRegistry, IQieIdMetadata, IQieIdReverse} from "../../src/interfaces/IQieId.sol";
import {IAggregatorV3} from "../../src/interfaces/IQieMarket.sol";

/// @dev 6 decimal stand-in for QUSDC.
contract MockQusdc is ERC20 {
    constructor() ERC20("QUSDC", "QUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev A token that keeps 1% of every transfer. Muster must refuse it.
contract FeeToken is ERC20 {
    constructor() ERC20("FEE", "FEE") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 cut = value / 100;
            super._update(from, address(0xdead), cut);
            super._update(from, to, value - cut);
        } else {
            super._update(from, to, value);
        }
    }
}

/// @dev Settable QIE ID registry. Unknown names return (0, 0) like the real one.
contract MockRegistry is IQieIdRegistry {
    mapping(bytes32 => address) public ownerOfKey;
    mapping(bytes32 => bytes32) public nodeOverride; // lets a test keep a real token id after etching
    address public override metadataAddress;
    bool public revertMode;
    bool public shortReturn;

    function setOwner(string calldata name, address owner) external {
        ownerOfKey[keccak256(bytes(name))] = owner;
    }

    function setNode(string calldata name, bytes32 node) external {
        nodeOverride[keccak256(bytes(name))] = node;
    }

    function setMetadataAddress(address a) external {
        metadataAddress = a;
    }

    function setRevert(bool on) external {
        revertMode = on;
    }

    function setShortReturn(bool on) external {
        shortReturn = on;
    }

    function resolver(string calldata name) external view override returns (bytes32 node, address owner) {
        if (revertMode) revert("registry down");
        if (shortReturn) {
            assembly {
                mstore(0, 1)
                return(0, 32)
            }
        }
        bytes32 k = keccak256(bytes(name));
        owner = ownerOfKey[k];
        node = owner == address(0) ? bytes32(0) : (nodeOverride[k] != bytes32(0) ? nodeOverride[k] : k);
    }
}

    /// @dev Settable QIE ID record store with the failure modes seen on mainnet and the ones we want to survive.
    contract MockMetadata is IQieIdMetadata {
        mapping(bytes32 => mapping(string => string)) private _meta;
        mapping(bytes32 => mapping(string => address)) private _cur;
        mapping(bytes32 => bool) public expired;
        bool public revertAll; // like "Metadata:domain expired" for every name
        bytes public rawMeta; // when non empty, resolveMetadata returns exactly these bytes
        bytes public rawCur; // when non empty, resolveCurrency returns exactly these bytes

        function setMeta(string calldata name, string calldata key, string calldata value) external {
            _meta[keccak256(bytes(name))][key] = value;
        }

        function setCurrency(string calldata name, string calldata cur, address a) external {
            _cur[keccak256(bytes(name))][cur] = a;
        }

        function setExpired(string calldata name, bool on) external {
            expired[keccak256(bytes(name))] = on;
        }

        function setRevertAll(bool on) external {
            revertAll = on;
        }

        function setRawMeta(bytes calldata b) external {
            rawMeta = b;
        }

        function setRawCur(bytes calldata b) external {
            rawCur = b;
        }

        function resolveMetadata(string calldata domain, string calldata key)
            external
            view
            override
            returns (string memory)
        {
            bytes32 k = keccak256(bytes(domain));
            if (revertAll || expired[k]) revert("Metadata:domain expired");
            if (rawMeta.length > 0) {
                bytes memory r = rawMeta;
                assembly {
                    return(add(r, 0x20), mload(r))
                }
            }
            return _meta[k][key];
        }

        function resolveCurrency(string calldata domain, string calldata currency)
            external
            view
            override
            returns (address)
        {
            bytes32 k = keccak256(bytes(domain));
            if (revertAll || expired[k]) revert("Metadata:domain expired");
            if (rawCur.length > 0) {
                bytes memory r = rawCur;
                assembly {
                    return(add(r, 0x20), mload(r))
                }
            }
            return _cur[k][currency];
        }
    }

    contract MockReverse is IQieIdReverse {
        mapping(address => string) public names;

        function setName(address a, string calldata n) external {
            names[a] = n;
        }

        function resolve(address owner) external view override returns (string memory) {
            return names[owner];
        }
    }

    contract MockOracle is IAggregatorV3 {
        int256 public answer = 16_000_000; // $0.16, 8 decimals
        uint256 public updatedAt;

        constructor() {
            updatedAt = block.timestamp;
        }

        function set(int256 a, uint256 at) external {
            answer = a;
            updatedAt = at;
        }

        function decimals() external pure override returns (uint8) {
            return 8;
        }

        function latestRoundData() external view override returns (uint80, int256, uint256, uint256, uint80) {
            return (1, answer, updatedAt, updatedAt, 1);
        }
    }

    /// @dev Constant price router: `rate` is QIE (wei) per 1 QUSDC (1e6 units). Holds QUSDC to pay out.
    contract MockRouter {
        address public immutable WETH;
        MockQusdc public immutable usdc;
        uint256 public rate = 6.3 ether; // 6.3 QIE per QUSDC, about $0.159 per QIE

        constructor(address weth, MockQusdc u) {
            WETH = weth;
            usdc = u;
        }

        function setRate(uint256 r) external {
            rate = r;
        }

        function getAmountsIn(uint256 amountOut, address[] calldata) external view returns (uint256[] memory a) {
            a = new uint256[](2);
            a[0] = (amountOut * rate) / 1e6;
            a[1] = amountOut;
        }

        address public lastPath0;
        address public lastPath1;

        function swapETHForExactTokens(uint256 amountOut, address[] calldata path, address to, uint256)
            external
            payable
            returns (uint256[] memory a)
        {
            lastPath0 = path[0];
            lastPath1 = path[1];
            uint256 need = (amountOut * rate) / 1e6;
            require(msg.value >= need, "INSUFFICIENT_INPUT");
            usdc.mint(to, amountOut);
            if (msg.value > need) {
                (bool ok,) = msg.sender.call{value: msg.value - need}("");
                require(ok, "refund");
            }
            a = new uint256[](2);
            a[0] = need;
            a[1] = amountOut;
        }
    }
