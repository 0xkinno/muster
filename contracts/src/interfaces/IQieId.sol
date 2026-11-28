// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice QIE ID registry. Mainnet: registry A (paid names) 0x26cCB3fABd6db18834987134d715Ba2346CE7223,
///         registry B (free names) 0x1D69d75AD7b77b91C3760F84faC52E651710f62e. Verified by eth_call, see PLATFORM_PROBE.md.
///         Returns (0, 0) for a name the registry does not hold.
interface IQieIdRegistry {
    function resolver(string calldata name) external view returns (bytes32 node, address owner);
    function metadataAddress() external view returns (address);
}

/// @notice QIE ID record store. Mainnet: paid store (Hovr) 0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED,
///         free store (wallet) 0x8777d01d509D0eA71FB38F88F79867da558d5018.
///         Reverts with "Metadata:domain expired" for an expired free name or a name the store does not hold.
interface IQieIdMetadata {
    function resolveMetadata(string calldata domain, string calldata key) external view returns (string memory);
    function resolveCurrency(string calldata domain, string calldata currency) external view returns (address);
}

/// @notice QIE ID default (reverse) resolver 0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E. A reverse result is a claim.
interface IQieIdReverse {
    function resolve(address owner) external view returns (string memory);
}
