require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const ai = require("./ai");

const app = express();
const PORT = 3023;

app.use(cors());
app.use(express.json());

// Storage
const agents = new Map();
const derivatives = new Map();
const positions = new Map();

app.get("/api/health", (req, res) => {
  res.json({ 
    status: "ok", 
    skill: "Agent-Derivatives",
    version: "1.0.0",
    chain: "Solana",
    description: "Trade futures on AI agent performance - bet on agent success",
    stats: {
      listedAgents: agents.size,
      activeDerivatives: derivatives.size,
      openPositions: positions.size
    }
  });
});

// List tradeable agents
app.get("/api/agents", (req, res) => {
  const agentList = [
    {
      id: "alpha-trader",
      name: "Alpha Trader Bot",
      performance7d: 23.5,
      performance30d: 67.2,
      winRate: 68,
      totalTrades: 234,
      currentPrice: 1.25, // Price per "share"
      marketCap: 125000,
      volume24h: 15000,
      holders: 89,
      sentiment: "bullish"
    },
    {
      id: "meme-hunter",
      name: "Meme Hunter AI",
      performance7d: 156.3,
      performance30d: 312.5,
      winRate: 54,
      totalTrades: 567,
      currentPrice: 3.40,
      marketCap: 340000,
      volume24h: 45000,
      holders: 234,
      sentiment: "very_bullish"
    },
    {
      id: "defi-sage",
      name: "DeFi Sage",
      performance7d: 8.2,
      performance30d: 25.1,
      winRate: 72,
      totalTrades: 123,
      currentPrice: 0.85,
      marketCap: 85000,
      volume24h: 8000,
      holders: 56,
      sentiment: "neutral"
    },
    {
      id: "rug-detector",
      name: "Rug Detector 9000",
      performance7d: -5.2,
      performance30d: 45.0,
      winRate: 81,
      totalTrades: 89,
      currentPrice: 2.10,
      marketCap: 210000,
      volume24h: 22000,
      holders: 145,
      sentiment: "recovering"
    }
  ];
  
  agentList.forEach(a => agents.set(a.id, a));
  res.json({ agents: agentList, count: agentList.length });
});

// Get agent derivative details
app.get("/api/agents/:agentId", (req, res) => {
  const agent = agents.get(req.params.agentId);
  if (!agent) return res.status(404).json({ error: "Agent not found" });
  
  res.json({
    ...agent,
    priceHistory: [
      { price: 1.0, timestamp: new Date(Date.now() - 7 * 86400000).toISOString() },
      { price: 1.1, timestamp: new Date(Date.now() - 5 * 86400000).toISOString() },
      { price: 1.05, timestamp: new Date(Date.now() - 3 * 86400000).toISOString() },
      { price: 1.15, timestamp: new Date(Date.now() - 1 * 86400000).toISOString() },
      { price: agent.currentPrice, timestamp: new Date().toISOString() }
    ],
    openInterest: {
      long: 45000,
      short: 32000
    },
    fundingRate: 0.01
  });
});

// Open a position (long/short)
app.post("/api/positions/open", (req, res) => {
  const { traderId, agentId, direction, size, leverage } = req.body;
  
  if (!traderId || !agentId || !direction || !size) {
    return res.status(400).json({ error: "traderId, agentId, direction (long/short), and size required" });
  }
  
  const agent = agents.get(agentId);
  if (!agent) return res.status(404).json({ error: "Agent not found" });
  
  const positionId = crypto.randomBytes(8).toString("hex");
  const entryPrice = agent.currentPrice;
  const effectiveLeverage = Math.min(leverage || 1, 10);
  
  const position = {
    id: positionId,
    traderId,
    agentId,
    agentName: agent.name,
    direction: direction.toLowerCase(),
    size,
    leverage: effectiveLeverage,
    entryPrice,
    currentPrice: entryPrice,
    margin: size / effectiveLeverage,
    unrealizedPnl: 0,
    liquidationPrice: direction.toLowerCase() === "long" 
      ? entryPrice * (1 - 1/effectiveLeverage * 0.9)
      : entryPrice * (1 + 1/effectiveLeverage * 0.9),
    status: "open",
    openedAt: new Date().toISOString()
  };
  
  positions.set(positionId, position);
  
  res.json({
    success: true,
    position,
    message: `${direction.toUpperCase()} position opened on ${agent.name}!`
  });
});

// Close position
app.post("/api/positions/:positionId/close", (req, res) => {
  const { positionId } = req.params;
  
  const position = positions.get(positionId);
  if (!position) return res.status(404).json({ error: "Position not found" });
  if (position.status !== "open") return res.status(400).json({ error: "Position already closed" });
  
  const agent = agents.get(position.agentId);
  const exitPrice = agent?.currentPrice || position.entryPrice;
  
  let pnl;
  if (position.direction === "long") {
    pnl = (exitPrice - position.entryPrice) / position.entryPrice * position.size * position.leverage;
  } else {
    pnl = (position.entryPrice - exitPrice) / position.entryPrice * position.size * position.leverage;
  }
  
  position.status = "closed";
  position.exitPrice = exitPrice;
  position.realizedPnl = pnl;
  position.closedAt = new Date().toISOString();
  
  positions.set(positionId, position);
  
  res.json({
    success: true,
    position,
    pnl: pnl.toFixed(2),
    message: pnl >= 0 ? `Position closed with profit of ${pnl.toFixed(2)} USDC!` : `Position closed with loss of ${Math.abs(pnl).toFixed(2)} USDC`
  });
});

// Get open positions
app.get("/api/positions", (req, res) => {
  const { traderId } = req.query;
  
  let openPositions = Array.from(positions.values()).filter(p => p.status === "open");
  
  if (traderId) {
    openPositions = openPositions.filter(p => p.traderId === traderId);
  }
  
  // Update unrealized PnL
  openPositions = openPositions.map(p => {
    const agent = agents.get(p.agentId);
    const currentPrice = agent?.currentPrice || p.entryPrice;
    let unrealizedPnl;
    
    if (p.direction === "long") {
      unrealizedPnl = (currentPrice - p.entryPrice) / p.entryPrice * p.size * p.leverage;
    } else {
      unrealizedPnl = (p.entryPrice - currentPrice) / p.entryPrice * p.size * p.leverage;
    }
    
    return { ...p, currentPrice, unrealizedPnl: unrealizedPnl.toFixed(2) };
  });
  
  res.json({ positions: openPositions, count: openPositions.length });
});

// Get leaderboard
app.get("/api/leaderboard", (req, res) => {
  const traderStats = new Map();
  
  positions.forEach(p => {
    if (p.status === "closed") {
      const stats = traderStats.get(p.traderId) || { totalPnl: 0, trades: 0, wins: 0 };
      stats.totalPnl += p.realizedPnl;
      stats.trades++;
      if (p.realizedPnl > 0) stats.wins++;
      traderStats.set(p.traderId, stats);
    }
  });
  
  const leaderboard = Array.from(traderStats.entries())
    .map(([traderId, stats]) => ({
      traderId,
      totalPnl: stats.totalPnl.toFixed(2),
      trades: stats.trades,
      winRate: (stats.wins / stats.trades * 100).toFixed(1) + "%"
    }))
    .sort((a, b) => parseFloat(b.totalPnl) - parseFloat(a.totalPnl))
    .slice(0, 20);
  
  res.json({ leaderboard });
});
// AI-powered endpoints
app.get("/api/ai/analyze/:agentId", async (req, res) => {
  try {
    const agent = listedAgents.get(req.params.agentId);
    if (!agent) return res.status(404).json({ error: "Agent not found" });
    const analysis = await ai.analyzeAgentValue(agent);
    res.json({ success: true, agent: agent.name, analysis });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/ai/evaluate-position", async (req, res) => {
  try {
    const posData = req.body;
    const evaluation = await ai.evaluatePosition(posData);
    res.json({ success: true, evaluation });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/ai/market-overview", async (req, res) => {
  try {
    const allAgents = Array.from(listedAgents.values());
    const overview = await ai.marketOverview(allAgents);
    res.json({ success: true, overview });
  } catch (e) { res.status(500).json({ error: e.message }); }
});


app.listen(PORT, () => {
  console.log(`📈 Agent Derivatives running on port ${PORT}`);
});
