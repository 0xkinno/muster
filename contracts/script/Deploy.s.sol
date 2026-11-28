// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {MusterPayroll} from "../src/MusterPayroll.sol";
import {NaivePayroll} from "../test/fixtures/NaivePayroll.sol";
import {QieMainnet} from "./QieMainnet.sol";

/// @notice Deploys MusterPayroll and the NaivePayroll counterfactual fixture.
///         Fork:    forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
///         Mainnet: forge script script/Deploy.s.sol --rpc-url https://rpc1mainnet.qie.digital --broadcast
///         The key is read from PAYER_KEY and is never printed. The deployer becomes the owner.
contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("PAYER_KEY");
        address deployer = vm.addr(pk);
        vm.startBroadcast(pk);
        MusterPayroll muster = new MusterPayroll(QieMainnet.deps(), deployer);
        NaivePayroll naive = new NaivePayroll(
            QieMainnet.QUSDC,
            QieMainnet.REGISTRY_PAID,
            QieMainnet.REGISTRY_FREE,
            QieMainnet.STORE_PAID,
            QieMainnet.STORE_FREE,
            QieMainnet.REVERSE
        );
        vm.stopBroadcast();
        console.log("MusterPayroll", address(muster));
        console.log("NaivePayroll ", address(naive));
        console.log("owner        ", deployer);
        console.log("block        ", block.number);
    }
}
