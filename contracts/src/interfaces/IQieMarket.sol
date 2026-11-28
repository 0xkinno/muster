// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Chainlink style price feed. Mainnet QIE/USDT: 0x3Bc617cF3A4Bb77003e4c556B87b13D556903D17, 8 decimals.
interface IAggregatorV3 {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

/// @notice QIEDEX router, UniswapV2 style. Mainnet: 0x08cd2e72e156D8563B4351eb4065C262A9f553Ef.
interface IQieDexRouter {
    function WETH() external view returns (address);
    function getAmountsIn(uint256 amountOut, address[] calldata path) external view returns (uint256[] memory amounts);
    function swapETHForExactTokens(uint256 amountOut, address[] calldata path, address to, uint256 deadline)
        external
        payable
        returns (uint256[] memory amounts);
}
