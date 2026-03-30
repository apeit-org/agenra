(() => {
  const { ethers } = window;

  if (!ethers) {
    return;
  }

  const CONFIG = {
    chainId: 8453,
    chainHex: "0x2105",
    chainName: "Base",
    rpcUrl: "https://mainnet.base.org",
    explorerUrl: "https://basescan.org",
    tokenAddress: "",
    ...(window.AGENRA_WEB3_CONFIG ?? {}),
  };
  window.AGENRA_WEB3_RUNTIME = { config: CONFIG };

  const ABI = [
    "function claimDaily() payable returns (uint256 reward)",
    "function burnForReincarnation() returns (uint256 burnedAmount)",
    "function claimFeeWei() view returns (uint256)",
    "function reincarnationNonce(address account) view returns (uint256)",
    "function previewClaim(address account) view returns (uint256 reward, uint32 streakDay, uint16 multiplier, uint64 claimDay, bool alreadyClaimedToday, bool resetToDayOne)",
    "function balanceOf(address account) view returns (uint256)",
    "event Reincarnated(address indexed account, uint256 burnedAmount, uint256 nonce)",
  ];

  const ui = {
    connect: document.getElementById("wallet-connect"),
    claim: document.getElementById("wallet-claim"),
    reincarnate: document.getElementById("wallet-reincarnate"),
    status: document.getElementById("wallet-status"),
    address: document.getElementById("wallet-address"),
    network: document.getElementById("wallet-network"),
    balance: document.getElementById("wallet-balance"),
    preview: document.getElementById("wallet-preview"),
    fee: document.getElementById("wallet-fee"),
    streak: document.getElementById("wallet-streak"),
  };

  const state = {
    provider: null,
    signer: null,
    contract: null,
    wallet: null,
    busy: false,
  };

  function setStatus(message) {
    ui.status.textContent = message;
  }

  function hasContractAddress() {
    return /^0x[a-fA-F0-9]{40}$/.test(CONFIG.tokenAddress);
  }

  function formatAddress(address) {
    return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "DISCONNECTED";
  }

  function setButtonsEnabled(enabled) {
    ui.claim.disabled = !enabled || state.busy;
    ui.reincarnate.disabled = !enabled || state.busy;
  }

  function setBusy(busy) {
    state.busy = busy;
    ui.connect.disabled = busy;
    setButtonsEnabled(Boolean(state.contract && state.wallet));
  }

  async function ensureBaseChain() {
    const chainId = await window.ethereum.request({ method: "eth_chainId" });

    if (chainId === CONFIG.chainHex) {
      return;
    }

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: CONFIG.chainHex }],
      });
    } catch (error) {
      if (error.code !== 4902) {
        throw error;
      }

      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: CONFIG.chainHex,
          chainName: CONFIG.chainName,
          nativeCurrency: {
            name: "Ether",
            symbol: "ETH",
            decimals: 18,
          },
          rpcUrls: [CONFIG.rpcUrl],
          blockExplorerUrls: [CONFIG.explorerUrl],
        }],
      });
    }
  }

  async function refreshWalletView() {
    ui.address.textContent = formatAddress(state.wallet);
    ui.network.textContent = state.wallet ? CONFIG.chainName : "BASE REQUIRED";

    if (!state.contract || !state.wallet) {
      ui.balance.textContent = "0";
      ui.preview.textContent = "0 AGE";
      ui.fee.textContent = "0 ETH";
      ui.streak.textContent = "DAY 1 X1";
      setButtonsEnabled(false);
      return;
    }

    const [balance, fee, preview] = await Promise.all([
      state.contract.balanceOf(state.wallet),
      state.contract.claimFeeWei(),
      state.contract.previewClaim(state.wallet),
    ]);

    ui.balance.textContent = ethers.formatUnits(balance, 18);
    ui.fee.textContent = `${ethers.formatEther(fee)} ETH`;

    const reward = preview.reward ?? preview[0];
    const streakDay = Number(preview.streakDay ?? preview[1]);
    const multiplier = Number(preview.multiplier ?? preview[2]);
    const alreadyClaimedToday = Boolean(preview.alreadyClaimedToday ?? preview[4]);

    ui.preview.textContent = alreadyClaimedToday
      ? "ALREADY CLAIMED"
      : `${ethers.formatUnits(reward, 18)} AGE`;
    ui.streak.textContent = `DAY ${streakDay} X${multiplier}`;
    setButtonsEnabled(true);
  }

  async function connectWallet() {
    if (!window.ethereum) {
      setStatus("No wallet found. Install Coinbase Wallet or MetaMask.");
      return;
    }

    if (!hasContractAddress()) {
      setStatus("Set the deployed token address in src/web3.js before connecting.");
      return;
    }

    await ensureBaseChain();
    state.provider = new ethers.BrowserProvider(window.ethereum, "any");
    await state.provider.send("eth_requestAccounts", []);
    state.signer = await state.provider.getSigner();
    state.wallet = await state.signer.getAddress();
    const code = await state.provider.getCode(CONFIG.tokenAddress);

    if (!code || code === "0x") {
      state.contract = null;
      setStatus("Configured token address has no contract bytecode.");
      setButtonsEnabled(false);
      return;
    }

    state.contract = new ethers.Contract(CONFIG.tokenAddress, ABI, state.signer);
    setStatus("Wallet connected. Claim AGE or burn 1 AGE to reset prices.");
    await refreshWalletView();
  }

  async function claimAge() {
    if (!state.contract) {
      return;
    }

    try {
      setBusy(true);
      const fee = await state.contract.claimFeeWei();
      setStatus("Claim transaction sent. Confirm in your wallet.");
      const tx = await state.contract.claimDaily({ value: fee });
      await tx.wait();
      setStatus("AGE claimed.");
      await refreshWalletView();
    } catch (error) {
      setStatus(error.reason || error.shortMessage || "Claim failed.");
    } finally {
      setBusy(false);
    }
  }

  async function burnAndReincarnate() {
    if (!state.contract) {
      return;
    }

    try {
      setBusy(true);
      setStatus("Burn transaction sent. Confirm in your wallet.");
      const tx = await state.contract.burnForReincarnation();
      const receipt = await tx.wait();
      const iface = new ethers.Interface(ABI);
      const eventTopic = iface.getEvent("Reincarnated").topicHash;
      const burnLog = receipt.logs.find((log) =>
        log.address.toLowerCase() === CONFIG.tokenAddress.toLowerCase() && log.topics[0] === eventTopic
      );

      if (!burnLog) {
        throw new Error("Burn event missing from receipt.");
      }

      const decoded = iface.decodeEventLog("Reincarnated", burnLog.data, burnLog.topics);
      window.dispatchEvent(new CustomEvent("agenra:web3-reincarnate", {
        detail: {
          wallet: state.wallet,
          txHash: tx.hash,
          contractAddress: CONFIG.tokenAddress,
          nonce: decoded.nonce.toString(),
        },
      }));
      setStatus("1 AGE burned. Prices reset in game.");
      await refreshWalletView();
    } catch (error) {
      setStatus(error.reason || error.shortMessage || "Burn failed.");
    } finally {
      setBusy(false);
    }
  }

  ui.connect?.addEventListener("click", connectWallet);
  ui.claim?.addEventListener("click", claimAge);
  ui.reincarnate?.addEventListener("click", burnAndReincarnate);

  if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => {
      state.wallet = null;
      state.contract = null;
      setButtonsEnabled(false);
      ui.address.textContent = "DISCONNECTED";
      ui.network.textContent = "BASE REQUIRED";
      setStatus("Wallet changed. Reconnect to continue.");
    });

    window.ethereum.on("chainChanged", () => {
      window.location.reload();
    });
  }

  setStatus(hasContractAddress()
    ? "Connect a Base wallet to claim AGE."
    : "SET TOKEN ADDRESS IN src/web3.js.");
})();
