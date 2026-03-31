// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface AggregatorV3Interface {
    function decimals() external view returns (uint8);

    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

contract AgenraToken {
    uint8 public constant decimals = 18;
    uint256 public constant MAX_SUPPLY = 1_000_000_000_000 ether;
    uint256 public constant OWNER_ALLOCATION = MAX_SUPPLY / 100;
    uint256 public constant REINCARNATION_BURN_AMOUNT = 1 ether;
    uint256 public constant CLAIM_FEE_USD_1E8 = 1_000_000;
    uint256 public constant MAX_PRICE_AGE = 2 hours;
    uint32 public constant MAX_STREAK_DAYS = 1000;
    uint16 public constant MAX_MULTIPLIER = 12;

    string public name = "Agenra";
    string public symbol = "AGE";
    uint256 public totalSupply;
    address public owner;
    address public treasury;
    uint256 public accruedFees;
    AggregatorV3Interface public immutable ethUsdPriceFeed;
    uint8 public immutable priceFeedDecimals;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => uint256) public reincarnationNonce;

    struct ClaimState {
        uint32 streakDay;
        uint16 multiplier;
        uint64 lastClaimDay;
    }

    mapping(address => ClaimState) public claimStates;

    error AlreadyClaimedToday();
    error ClaimFeeMismatch(uint256 requiredFee, uint256 providedFee);
    error MaxSupplyReached();
    error TransferFailed();
    error NotOwner();
    error ZeroAddress();
    error InsufficientBalance();
    error InsufficientAllowance();
    error AllowanceUnderflow();
    error InvalidOraclePrice();
    error StaleOraclePrice();
    error IncompleteOracleRound();

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event DailyClaimed(
        address indexed account,
        uint256 reward,
        uint32 streakDay,
        uint16 multiplier,
        uint64 claimDay,
        uint256 feePaid
    );
    event Reincarnated(address indexed account, uint256 burnedAmount, uint256 nonce);
    event TreasuryUpdated(address indexed newTreasury);
    event FeesWithdrawn(address indexed treasury, uint256 amount);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address initialOwner, address initialTreasury, address initialEthUsdPriceFeed) {
        if (initialOwner == address(0) || initialEthUsdPriceFeed == address(0)) revert ZeroAddress();
        owner = initialOwner;
        treasury = initialTreasury == address(0) ? initialOwner : initialTreasury;
        ethUsdPriceFeed = AggregatorV3Interface(initialEthUsdPriceFeed);
        priceFeedDecimals = ethUsdPriceFeed.decimals();
        emit OwnershipTransferred(address(0), initialOwner);
        _mint(initialOwner, OWNER_ALLOCATION);
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function increaseAllowance(address spender, uint256 addedValue) external returns (bool) {
        uint256 nextAllowance = allowance[msg.sender][spender] + addedValue;
        allowance[msg.sender][spender] = nextAllowance;
        emit Approval(msg.sender, spender, nextAllowance);
        return true;
    }

    function decreaseAllowance(address spender, uint256 subtractedValue) external returns (bool) {
        uint256 currentAllowance = allowance[msg.sender][spender];
        if (subtractedValue > currentAllowance) revert AllowanceUnderflow();
        uint256 nextAllowance = currentAllowance - subtractedValue;
        allowance[msg.sender][spender] = nextAllowance;
        emit Approval(msg.sender, spender, nextAllowance);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed < value) revert InsufficientAllowance();
        allowance[from][msg.sender] = allowed - value;
        emit Approval(from, msg.sender, allowance[from][msg.sender]);
        _transfer(from, to, value);
        return true;
    }

    function burn(uint256 value) external {
        _burn(msg.sender, value);
    }

    function claimFeeWei() public view returns (uint256) {
        (uint80 roundId, int256 answer,, uint256 updatedAt, uint80 answeredInRound) = ethUsdPriceFeed.latestRoundData();

        if (answer <= 0) revert InvalidOraclePrice();
        if (updatedAt == 0 || block.timestamp - updatedAt > MAX_PRICE_AGE) revert StaleOraclePrice();
        if (answeredInRound < roundId) revert IncompleteOracleRound();

        uint256 usdAmountAtFeedDecimals = CLAIM_FEE_USD_1E8;
        if (priceFeedDecimals > 8) {
            usdAmountAtFeedDecimals *= 10 ** (priceFeedDecimals - 8);
        } else if (priceFeedDecimals < 8) {
            usdAmountAtFeedDecimals /= 10 ** (8 - priceFeedDecimals);
        }

        return (usdAmountAtFeedDecimals * 1 ether) / uint256(answer);
    }

    function claimDaily() external payable returns (uint256 reward) {
        uint256 requiredFee = claimFeeWei();

        if (msg.value != requiredFee) {
            revert ClaimFeeMismatch(requiredFee, msg.value);
        }

        uint32 streakDay;
        uint16 multiplier;
        uint64 claimDay;
        bool alreadyClaimedToday;

        (reward, streakDay, multiplier, claimDay, alreadyClaimedToday,) = previewClaim(msg.sender);

        if (alreadyClaimedToday) {
            revert AlreadyClaimedToday();
        }

        if (totalSupply + reward > MAX_SUPPLY) {
            revert MaxSupplyReached();
        }

        claimStates[msg.sender] = ClaimState({
            streakDay: streakDay,
            multiplier: multiplier,
            lastClaimDay: claimDay
        });

        _mint(msg.sender, reward);
        accruedFees += msg.value;

        emit DailyClaimed(msg.sender, reward, streakDay, multiplier, claimDay, msg.value);
    }

    function burnForReincarnation() external returns (uint256 burnedAmount) {
        burnedAmount = REINCARNATION_BURN_AMOUNT;
        _burn(msg.sender, burnedAmount);
        uint256 nextNonce = reincarnationNonce[msg.sender] + 1;
        reincarnationNonce[msg.sender] = nextNonce;
        emit Reincarnated(msg.sender, burnedAmount, nextNonce);
    }

    function withdrawFees(uint256 amount) external onlyOwner {
        if (amount > accruedFees) revert InsufficientBalance();
        accruedFees -= amount;
        (bool success,) = payable(treasury).call{value: amount}("");
        if (!success) revert TransferFailed();
        emit FeesWithdrawn(treasury, amount);
    }

    function previewClaim(address account)
        public
        view
        returns (
            uint256 reward,
            uint32 streakDay,
            uint16 multiplier,
            uint64 claimDay,
            bool alreadyClaimedToday,
            bool resetToDayOne
        )
    {
        claimDay = uint64(block.timestamp / 1 days);

        ClaimState memory current = claimStates[account];

        if (current.lastClaimDay == claimDay) {
            return (0, current.streakDay, current.multiplier, claimDay, true, false);
        }

        if (current.lastClaimDay + 1 == claimDay) {
            streakDay = current.streakDay + 1;
            if (streakDay > MAX_STREAK_DAYS) {
                streakDay = MAX_STREAK_DAYS;
            }
        } else {
            streakDay = 1;
            resetToDayOne = current.lastClaimDay != 0;
        }

        multiplier = _multiplierForDay(streakDay);
        reward = uint256(streakDay) * uint256(multiplier) * 1 ether;
    }

    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();
        treasury = newTreasury;
        emit TreasuryUpdated(newTreasury);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    receive() external payable {
        revert TransferFailed();
    }

    function _multiplierForDay(uint32 streakDay) internal pure returns (uint16) {
        uint16 multiplier = uint16(((streakDay - 1) / 7) + 1);
        return multiplier > MAX_MULTIPLIER ? MAX_MULTIPLIER : multiplier;
    }

    function _transfer(address from, address to, uint256 value) internal {
        if (to == address(0)) revert ZeroAddress();
        if (balanceOf[from] < value) revert InsufficientBalance();
        unchecked {
            balanceOf[from] -= value;
            balanceOf[to] += value;
        }
        emit Transfer(from, to, value);
    }

    function _mint(address to, uint256 value) internal {
        if (to == address(0)) revert ZeroAddress();
        totalSupply += value;
        balanceOf[to] += value;
        emit Transfer(address(0), to, value);
    }

    function _burn(address from, uint256 value) internal {
        if (balanceOf[from] < value) revert InsufficientBalance();
        unchecked {
            balanceOf[from] -= value;
            totalSupply -= value;
        }
        emit Transfer(from, address(0), value);
    }
}
