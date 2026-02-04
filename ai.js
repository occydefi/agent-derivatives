const Anthropic = require("@anthropic-ai/sdk");
const client = new Anthropic();

async function analyzeAgentValue(agentData) {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    messages: [{
      role: "user",
      content: `You are an AI derivatives analyst. Evaluate this agent as a tradeable asset:
Agent: ${agentData.name}, Category: ${agentData.category}
Performance Index: ${agentData.performanceIndex}, Volatility: ${agentData.volatility}%
Market Cap: $${agentData.marketCap}, 24h Volume: $${agentData.volume24h}

Provide a trading thesis: LONG or SHORT? Price target? Key risk factors? Compare to similar AI agents in the Solana ecosystem. Include a technical analysis style assessment. Keep it concise (3-4 sentences).`
    }]
  });
  return msg.content[0].text;
}

async function evaluatePosition(position) {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 400,
    messages: [{
      role: "user",
      content: `Evaluate this agent derivatives position:
Direction: ${position.direction}, Agent: ${position.agentName}
Entry Price: $${position.entryPrice}, Current: $${position.currentPrice}
Leverage: ${position.leverage}x, Unrealized PnL: $${position.unrealizedPnl}

Should the trader hold, take profit, or cut loss? Consider the agent performance trends, market conditions, and risk/reward. Brief recommendation (2-3 sentences).`
    }]
  });
  return msg.content[0].text;
}

async function marketOverview(agents) {
  const msg = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 500,
    messages: [{
      role: "user",
      content: `Generate a market overview for the Agent Derivatives exchange:
Listed agents: ${JSON.stringify(agents.map(a => ({name: a.name, perf: a.performanceIndex, vol: a.volatility})))}

Provide: top pick for LONG, top pick for SHORT, most volatile opportunity, and overall market sentiment. Reference specific Solana AI agent trends. Style like a Bloomberg terminal briefing.`
    }]
  });
  return msg.content[0].text;
}

module.exports = { analyzeAgentValue, evaluatePosition, marketOverview };
