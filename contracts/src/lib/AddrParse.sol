// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title AddrParse
/// @notice Strict parser from the text form of an address to an address. It never reverts.
/// @dev QIE ID stores payout addresses as strings. Only `0x` followed by exactly 40 hex digits is accepted.
///      Upper, lower and mixed case digits are accepted. The zero address is treated as "no address".
library AddrParse {
    /// @return ok true when `s` is a well formed, non zero address string
    /// @return a the parsed address, zero when `ok` is false
    function parse(string memory s) internal pure returns (bool ok, address a) {
        bytes memory b = bytes(s);
        if (b.length != 42 || b[0] != "0" || (b[1] != "x" && b[1] != "X")) return (false, address(0));
        uint160 v;
        for (uint256 i = 2; i < 42; ++i) {
            uint8 c = uint8(b[i]);
            uint8 d;
            if (c >= 48 && c <= 57) d = c - 48;
            else if (c >= 97 && c <= 102) d = c - 87;
            else if (c >= 65 && c <= 70) d = c - 55;
            else return (false, address(0));
            v = (v << 4) | d;
        }
        a = address(v);
        ok = a != address(0);
    }

    /// @notice True when `s` is `0x` followed by 40 zero digits (the text form of the zero address).
    function isZeroString(string memory s) internal pure returns (bool) {
        bytes memory b = bytes(s);
        if (b.length != 42 || b[0] != "0" || (b[1] != "x" && b[1] != "X")) return false;
        for (uint256 i = 2; i < 42; ++i) {
            if (b[i] != "0") return false;
        }
        return true;
    }
}
