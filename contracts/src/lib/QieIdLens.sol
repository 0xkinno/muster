// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IQieIdRegistry, IQieIdMetadata} from "../interfaces/IQieId.sol";
import {AddrParse} from "./AddrParse.sol";

/// @title QieIdLens
/// @notice Reads QIE ID from inside a transaction: who owns a name, and which address it pays.
/// @dev Facts this library is built on (all observed on QIE Mainnet, see PLATFORM_PROBE.md):
///      - A registry returns (0, 0) for a name it does not hold. It does not revert.
///      - Each registry points to its own record store. Registry A (paid names) uses the Hovr store, registry B
///        (free names) uses the wallet store. The registry that holds the name decides which store is read.
///      - A store reverts for an expired free name and, in the Hovr store, for a name it does not hold.
///      - Payout record priority, matching QIE's tools: metadata `evm`, metadata `qie`, then currency `qie`.
///        The first record that is not empty and not the zero address wins. A winner that is not a well formed
///        address string means "malformed", which is never paid.
///      No QIE ID failure reverts. A failure reads as "no record", which the caller turns into a hold.
library QieIdLens {
    /// registry codes
    uint8 internal constant REG_NONE = 0;
    uint8 internal constant REG_PAID = 1; // registry A
    uint8 internal constant REG_FREE = 2; // registry B

    /// record kinds (low nibble of `source`)
    uint8 internal constant REC_NONE = 0;
    uint8 internal constant REC_EVM = 1; // metadata "evm"
    uint8 internal constant REC_QIE_META = 2; // metadata "qie"
    uint8 internal constant REC_QIE_CURRENCY = 3; // currency "qie"

    /// @dev longest record string we will copy. A real address string is 42 bytes.
    uint256 private constant MAX_RECORD_LEN = 128;

    struct Stores {
        IQieIdRegistry regPaid; // registry A
        IQieIdRegistry regFree; // registry B
        IQieIdMetadata storePaid; // Hovr store, belongs to registry A
        IQieIdMetadata storeFree; // wallet store, belongs to registry B
    }

    struct NameState {
        bool found; // a registry holds the name
        bool malformed; // the winning record was not a well formed address string
        uint8 registry; // REG_PAID, REG_FREE or REG_NONE
        uint8 source; // (registry << 4) | record kind of the winning record, 0 when none
        address owner; // registry owner, zero when not found
        address payTo; // payout address, zero when none or malformed
    }

    // ------------------------------------------------------------------ reads

    /// @notice Owner and payout address of a normalised name. Cheap form used inside the payout loop.
    function read(Stores memory st, string memory name) internal view returns (NameState memory s) {
        (s.registry, s.owner) = _owner(st, name);
        if (s.registry == REG_NONE) return s;
        s.found = true;
        (s.payTo, s.malformed, s.source) = _payout(_storeOf(st, s.registry), name, s.registry);
    }

    /// @notice As `read`, plus the `qie` currency record on its own, so a split between QIE's readers is visible.
    /// @return s the same state `read` returns
    /// @return currencyQie the `qie` currency record, zero when empty
    /// @return split true when the winning record and the `qie` currency record are both set and differ
    function readFull(Stores memory st, string memory name)
        internal
        view
        returns (NameState memory s, address currencyQie, bool split)
    {
        s = read(st, name);
        if (!s.found) return (s, address(0), false);
        currencyQie = _currency(_storeOf(st, s.registry), name, "qie");
        split = s.payTo != address(0) && currencyQie != address(0) && s.payTo != currencyQie;
    }

    /// @notice Hash of a name's other-chain records (bitcoin, solana, tron, xrp, ton). Seal time only.
    /// @dev Muster enforces on QIE. A change on another chain's record is surfaced as a warning by the app.
    function recordsHash(Stores memory st, string memory name, uint8 reg) internal view returns (bytes32 h) {
        if (reg == REG_NONE) return bytes32(0);
        IQieIdMetadata store = _storeOf(st, reg);
        string[5] memory keys = ["bitcoin", "solana", "tron", "xrp", "ton"];
        for (uint256 i = 0; i < 5; ++i) {
            (uint8 status, string memory v) =
                _string(address(store), abi.encodeCall(IQieIdMetadata.resolveMetadata, (name, keys[i])));
            h = keccak256(abi.encodePacked(h, status == 1 ? keccak256(bytes(v)) : bytes32(0)));
        }
    }

    // ---------------------------------------------------------------- private

    function _storeOf(Stores memory st, uint8 reg) private pure returns (IQieIdMetadata) {
        return reg == REG_PAID ? st.storePaid : st.storeFree;
    }

    function _owner(Stores memory st, string memory name) private view returns (uint8 reg, address owner) {
        owner = _ownerIn(address(st.regPaid), name);
        if (owner != address(0)) return (REG_PAID, owner);
        owner = _ownerIn(address(st.regFree), name);
        if (owner != address(0)) return (REG_FREE, owner);
        return (REG_NONE, address(0));
    }

    function _ownerIn(address registry, string memory name) private view returns (address) {
        (bool ok, bytes memory ret) = registry.staticcall(abi.encodeCall(IQieIdRegistry.resolver, (name)));
        if (!ok || ret.length < 64) return address(0);
        uint256 w;
        assembly {
            w := mload(add(ret, 0x40)) // second word: owner
        }
        if (w > type(uint160).max) return address(0);
        return address(uint160(w));
    }

    function _payout(IQieIdMetadata store, string memory name, uint8 reg)
        private
        view
        returns (address payTo, bool malformed, uint8 source)
    {
        // 1 and 2: metadata "evm", then metadata "qie"
        for (uint8 k = 0; k < 2; ++k) {
            string memory key = k == 0 ? "evm" : "qie";
            (uint8 status, string memory v) =
                _string(address(store), abi.encodeCall(IQieIdMetadata.resolveMetadata, (name, key)));
            if (status == 0) continue; // empty or failed: try the next record
            if (status == 1 && AddrParse.isZeroString(v)) continue; // a zero address record counts as empty
            uint8 kind = k == 0 ? REC_EVM : REC_QIE_META;
            if (status == 2) return (address(0), true, (reg << 4) | kind);
            (bool ok, address a) = AddrParse.parse(v);
            if (!ok) return (address(0), true, (reg << 4) | kind);
            return (a, false, (reg << 4) | kind);
        }
        // 3: currency "qie", written by the registry at mint
        address c = _currency(store, name, "qie");
        if (c != address(0)) return (c, false, (reg << 4) | REC_QIE_CURRENCY);
        return (address(0), false, 0);
    }

    function _currency(IQieIdMetadata store, string memory name, string memory cur) private view returns (address) {
        (bool ok, bytes memory ret) =
            address(store).staticcall(abi.encodeCall(IQieIdMetadata.resolveCurrency, (name, cur)));
        if (!ok || ret.length < 32) return address(0);
        uint256 w;
        assembly {
            w := mload(add(ret, 0x20))
        }
        if (w > type(uint160).max) return address(0);
        return address(uint160(w));
    }

    /// @dev Calls a function returning `string` without ever reverting.
    /// @return status 0 call failed or string empty, 1 a non empty string (copied), 2 non empty but malformed or too long
    function _string(address target, bytes memory data) private view returns (uint8 status, string memory out) {
        (bool ok, bytes memory ret) = target.staticcall(data);
        if (!ok || ret.length < 64) return (0, "");
        uint256 off;
        assembly {
            off := mload(add(ret, 0x20))
        }
        // the length word must sit inside the returned data
        if (off > ret.length || ret.length - off < 32) return (2, "");
        uint256 len;
        assembly {
            len := mload(add(add(ret, 0x20), off))
        }
        if (len == 0) return (0, "");
        if (len > MAX_RECORD_LEN || ret.length - off - 32 < len) return (2, "");
        out = new string(len);
        assembly {
            let src := add(add(add(ret, 0x20), off), 0x20)
            let dst := add(out, 0x20)
            for { let i := 0 } lt(i, len) { i := add(i, 0x20) } { mstore(add(dst, i), mload(add(src, i))) }
        }
        return (1, out);
    }
}
