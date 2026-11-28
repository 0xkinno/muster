// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title QieName
/// @notice Normalises a `.qie` name the way QIE's own tools do: lower case, `a-z0-9-` label, `.qie` suffix.
/// @dev QIE contract lookups are case sensitive, so a name is lower cased before it is used as a key.
library QieName {
    uint256 internal constant MAX_LABEL = 63;
    uint256 internal constant SUFFIX_LEN = 4; // ".qie"

    /// @return ok true when `s` is a valid name
    /// @return out the lower case form, empty when `ok` is false
    function normalize(string memory s) internal pure returns (bool ok, string memory out) {
        bytes memory b = bytes(s);
        uint256 n = b.length;
        // at least one label character plus the suffix, at most MAX_LABEL plus the suffix
        if (n < SUFFIX_LEN + 1 || n > MAX_LABEL + SUFFIX_LEN) return (false, "");
        bytes memory r = new bytes(n);
        uint256 labelLen = n - SUFFIX_LEN;
        for (uint256 i = 0; i < labelLen; ++i) {
            uint8 c = uint8(b[i]);
            if (c >= 65 && c <= 90) c += 32; // A-Z to a-z
            bool alnum = (c >= 97 && c <= 122) || (c >= 48 && c <= 57);
            if (!alnum && c != 45) return (false, ""); // 45 is "-"
            r[i] = bytes1(c);
        }
        // suffix must be ".qie" (any case)
        if (b[labelLen] != ".") return (false, "");
        uint8 q = uint8(b[labelLen + 1]);
        uint8 i2 = uint8(b[labelLen + 2]);
        uint8 e = uint8(b[labelLen + 3]);
        if (q >= 65 && q <= 90) q += 32;
        if (i2 >= 65 && i2 <= 90) i2 += 32;
        if (e >= 65 && e <= 90) e += 32;
        if (q != 113 || i2 != 105 || e != 101) return (false, ""); // q i e
        r[labelLen] = ".";
        r[labelLen + 1] = "q";
        r[labelLen + 2] = "i";
        r[labelLen + 3] = "e";
        return (true, string(r));
    }

    /// @notice The key used to index seals and holds by name.
    function key(string memory normalized) internal pure returns (bytes32) {
        return keccak256(bytes(normalized));
    }
}
