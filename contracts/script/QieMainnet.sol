// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {MusterPayroll} from "../src/MusterPayroll.sol";

/// @notice QIE Mainnet (chain 1990) addresses and the deploy parameters chosen from measurements.
///         Every address was read on 2026-11-27, see PLATFORM_PROBE.md.
library QieMainnet {
    address internal constant QUSDC = 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5;
    address internal constant WQIE = 0x0087904D95BEe9E5F24dc8852804b547981A9139;
    address internal constant ROUTER = 0x08cd2e72e156D8563B4351eb4065C262A9f553Ef;
    address internal constant ORACLE_QIE_USD = 0x3Bc617cF3A4Bb77003e4c556B87b13D556903D17;
    address internal constant REGISTRY_PAID = 0x26cCB3fABd6db18834987134d715Ba2346CE7223; // registry A
    address internal constant REGISTRY_FREE = 0x1D69d75AD7b77b91C3760F84faC52E651710f62e; // registry B
    address internal constant STORE_PAID = 0xCFBcBCA93c607590b211c81C7DBcdbd7eD6CC6ED; // Hovr store, registry A
    address internal constant STORE_FREE = 0x8777d01d509D0eA71FB38F88F79867da558d5018; // wallet store, registry B
    address internal constant REVERSE = 0x76ec8ed377cC0d36D1B48027ac7892Ec6799171E;

    /// @dev Measured oracle gap: p90 10.9 hours. The limit is 12 hours.
    uint32 internal constant MAX_ORACLE_AGE = 12 hours;
    /// @dev A QIE funded swap may cost up to 3% more than the oracle value.
    uint16 internal constant ORACLE_SLACK_BPS = 300;

    function deps() internal pure returns (MusterPayroll.Deps memory d) {
        d = MusterPayroll.Deps({
            qusdc: QUSDC,
            regPaid: REGISTRY_PAID,
            regFree: REGISTRY_FREE,
            storePaid: STORE_PAID,
            storeFree: STORE_FREE,
            reverseResolver: REVERSE,
            router: ROUTER,
            wqie: WQIE,
            oracle: ORACLE_QIE_USD,
            maxOracleAge: MAX_ORACLE_AGE,
            oracleSlackBps: ORACLE_SLACK_BPS
        });
    }
}
